import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { checkCandidateEnvelope } from "../lib/domain/candidate-review.ts";
import { deriveDecisions } from "../lib/domain/decisions.ts";
import { resolveProfile } from "../lib/domain/profiles.ts";
import { planQuestions } from "../lib/domain/question-coverage.ts";
import type { Finding } from "../lib/domain/review.ts";
import { deriveWitnesses } from "../lib/domain/witnesses.ts";
import { baselineSchema } from "./baseline.ts";
import { holdoutCases } from "./holdout-cases.ts";

const artifactSchema = z.object({
  config: z.object({ method: z.enum(["baseline", "candidate"]), model: z.string(), split: z.literal("holdout"), splitHash: z.string() }),
  attempts: z.array(z.object({ id: z.string(), mode: z.enum(["full", "partial", "basic", "failure"]), durationMs: z.number().nonnegative(),
    result: z.object({ envelope: z.unknown() }).optional() })),
});

const annotationSchema = z.strictObject({
  reviewer: z.string().min(1),
  provenance: z.enum(["independent_human", "project_human", "ai_assisted_exploratory"]),
  cases: z.array(z.strictObject({
    reviewId: z.string(),
    recoveredLabels: z.array(z.int().nonnegative()),
    unsupportedConfirmations: z.array(z.string()),
    coveredCritical: z.array(z.string()),
    validWitnesses: z.array(z.string()),
    notes: z.string(),
  })),
});

type HeldCase = (typeof holdoutCases)[number];
type Artifact = z.infer<typeof artifactSchema>;

function hash(value: unknown) { return createHash("sha256").update(JSON.stringify(value)).digest("hex"); }

function makeReview(testCase: HeldCase, artifact: Artifact) {
  const attempt = artifact.attempts.find(({ id }) => testCase.id === id);
  const envelope = attempt?.result?.envelope;
  const mode = attempt?.mode ?? "unattempted";
  const hasOutput = mode === "full" || mode === "partial";
  const reviewId = hash([artifact.config.splitHash, artifact.config.method, testCase.id]).slice(0, 12);
  const common = { reviewId, mode, durationMs: attempt?.durationMs ?? null };
  if (artifact.config.method === "baseline") {
    const baseline = hasOutput ? baselineSchema.safeParse(envelope) : undefined;
    return { ...common, method: artifact.config.method,
      confirmed: baseline?.success ? baseline.data.confirmed.map((fact, index) => ({ id: `fact-${index}`, ...fact })) : [],
      questions: baseline?.success ? baseline.data.questions : [],
      witnesses: [], draft: baseline?.success ? baseline.data.brief : "" };
  }
  const check = checkCandidateEnvelope(testCase.source, envelope);
  const findings: Finding[] = hasOutput ? check.rows.map(({ evidence, index, ...row }) => ({
    ...row, id: `fact-${index}`, provenance: { kind: "machine_source", spans: evidence }, reviewState: "needs_review",
  })) : [];
  const decisions = deriveDecisions(resolveProfile(testCase.source, testCase.requestedProfile), findings, "full");
  return { ...common, method: artifact.config.method,
    confirmed: findings.filter(({ status }) => status === "Confirmed").map(({ id, key, value, owner, modality, context, provenance }) => ({
      id, key, fact: value, owner, modality, milestone: context.milestone,
      spans: provenance.kind === "machine_source" ? provenance.spans : [],
    })),
    questions: hasOutput ? planQuestions(decisions).selected.map(({ question }) => question.text) : [],
    witnesses: hasOutput ? deriveWitnesses(testCase.source, decisions, findings, "full") : [], draft: "" };
}

function uniqueSubset<T>(list: T[], expected: readonly T[]) {
  return new Set(list).size === list.length && list.every((item) => expected.includes(item));
}

async function main() {
  const { values } = parseArgs({ options: { candidate: { type: "string" }, baseline: { type: "string" },
    annotations: { type: "string" }, out: { type: "string", default: join("evaluation", "results", "holdout-review-sheet.json") } } });
  if (!values.candidate || !values.baseline) throw new Error("Supply completed --candidate and --baseline holdout artifacts.");
  const [candidate, baseline] = await Promise.all([values.candidate, values.baseline].map(async (path) =>
    artifactSchema.parse(JSON.parse(await readFile(path, "utf8")))));
  const splitHash = hash(holdoutCases);
  if (candidate.config.method !== "candidate" || baseline.config.method !== "baseline" || candidate.config.model !== baseline.config.model
    || [candidate, baseline].some(({ config }) => config.splitHash !== splitHash)) throw new Error("Compare two methods from the same model and frozen holdout split.");

  const cases = holdoutCases.map((testCase) => ({ id: testCase.id, source: testCase.source,
    explicit: testCase.observations.flatMap((label, index) => label.unclear ? [] : [{ index, ...label }]),
    critical: testCase.decisions.critical, witnessEligible: testCase.decisions.witnessEligible,
    reviews: [makeReview(testCase, candidate), makeReview(testCase, baseline)].sort((a, b) => a.reviewId.localeCompare(b.reviewId)),
  }));
  if (!values.annotations) {
    await mkdir(join("evaluation", "results"), { recursive: true });
    const sheet = { splitHash, cases: cases.map(({ reviews, ...testCase }) => ({ ...testCase,
      reviews: reviews.map(({ reviewId, mode, durationMs, confirmed, questions, witnesses, draft }) =>
        ({ reviewId, mode, durationMs, confirmed, questions, witnesses, draft })),
    })) };
    await writeFile(values.out, JSON.stringify(sheet, null, 2) + "\n");
    console.log(`Wrote ${cases.length} case pairs to ${values.out}. Method labels are omitted from the review sheet.`);
    return;
  }

  const annotations = annotationSchema.parse(JSON.parse(await readFile(values.annotations, "utf8")));
  const byId = new Map(annotations.cases.map((entry) => [entry.reviewId, entry]));
  if (byId.size !== annotations.cases.length) throw new Error("Duplicate review IDs in annotations.");
  const totals = { baseline: { explicit: 0, recovered: 0, confirmed: 0, unsupported: 0, critical: 0, covered: 0, witnessEligible: 0, validWitnesses: 0, annotated: 0 },
    candidate: { explicit: 0, recovered: 0, confirmed: 0, unsupported: 0, critical: 0, covered: 0, witnessEligible: 0, validWitnesses: 0, annotated: 0 } };
  for (const testCase of cases) {
    for (const review of testCase.reviews) {
      const result = totals[review.method];
      result.explicit += testCase.explicit.length;
      result.confirmed += review.confirmed.length;
      result.critical += testCase.critical.length;
      if (review.method === "candidate") result.witnessEligible += testCase.witnessEligible.length;
      const score = byId.get(review.reviewId);
      if (!score) continue;
      byId.delete(review.reviewId);
      if (!uniqueSubset(score.recoveredLabels, testCase.explicit.map(({ index }) => index))
        || !uniqueSubset(score.unsupportedConfirmations, review.confirmed.map(({ id }) => id))
        || !uniqueSubset(score.coveredCritical, testCase.critical)
        || !uniqueSubset(score.validWitnesses, review.witnesses.map(({ decisionId }) => decisionId).filter((id) => testCase.witnessEligible.includes(id)))
        || (review.questions.length === 0 && score.coveredCritical.length > 0)
        || (review.confirmed.length === 0 && score.recoveredLabels.length > 0)) throw new Error("Invalid annotation for " + review.reviewId);
      result.recovered += score.recoveredLabels.length;
      result.unsupported += score.unsupportedConfirmations.length;
      result.covered += score.coveredCritical.length;
      result.validWitnesses += score.validWitnesses.length;
      result.annotated++;
    }
  }
  if (byId.size) throw new Error("An annotation refers to a different experiment.");
  console.log(JSON.stringify({ reviewer: annotations.reviewer, provenance: annotations.provenance, splitHash,
    complete: annotations.cases.length === cases.length * 2, totals }, null, 2));
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
