import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { checkCandidateEnvelope } from "../lib/domain/candidate-review.ts";
import { deriveDecisions } from "../lib/domain/decisions.ts";
import { reconcileFindings } from "../lib/domain/hybrid-review.ts";
import { reviewQuestions, reviewWitnesses } from "../lib/domain/impact-review.ts";
import { resolveProfile } from "../lib/domain/profiles.ts";
import { planQuestions } from "../lib/domain/question-coverage.ts";
import type { Finding, Review } from "../lib/domain/review.ts";
import { BASIC_RULE_VERSION, HYBRID_RULE_VERSION, RELEASE_RULE_VERSION } from "../lib/domain/schema.ts";
import { extractSourceFindings } from "../lib/domain/source-claims.ts";
import { buildExtractionPrompt, EXTRACTION_PROMPT_VERSION } from "../lib/server/prompt.ts";
import { extractCandidates, MAX_COMPLETION_TOKENS, PROVIDER_MODEL, PROVIDER_TIMEOUT_MS, ProviderFailure, type ProviderResult } from "../lib/server/provider.ts";
import { hackathonHoldout } from "./hackathon-holdout.ts";

type Fixture = typeof hackathonHoldout[number];
type Rules = typeof BASIC_RULE_VERSION | typeof HYBRID_RULE_VERSION | typeof RELEASE_RULE_VERSION;
type Mode = "full" | "partial" | "basic" | "failure";

function measure(fixture: Fixture, findings: Finding[], ruleVersion: Rules, outcome: Mode, projectionStart: number) {
  const { source, explicit, critical, witnessEligible } = fixture;
  const mode = outcome === "basic" || outcome === "failure" ? "basic" : "full";
  const decisions = deriveDecisions(resolveProfile(source, fixture.profile), findings, mode);
  const projection = { source, findings, decisions, mode, meta: { ruleVersion, analysisStatus: "complete" } } satisfies Pick<Review, "source" | "mode" | "meta" | "findings" | "decisions">;
  const witnesses = outcome === "failure" ? [] : reviewWitnesses(projection);
  const specific = ruleVersion === RELEASE_RULE_VERSION ? undefined
    : new Map(witnesses.flatMap((witness) => witness.impact ? [[witness.decisionId, witness.impact.question] as const] : []));
  const questionPlan = reviewQuestions({ ...projection, witnesses });
  const spans = (finding: Finding) => "spans" in finding.provenance ? finding.provenance.spans : [];
  const exact = ({ start, end, quote }: { start: number; end: number; quote: string }) => source.slice(start, end) === quote && end > start;
  const confirmed = findings.filter(({ status }) => status === "Confirmed");
  const rubric = confirmed.map((finding) => {
    const citations = spans(finding);
    const labels = explicit.flatMap((fact, index) => {
      const match = fact.key === finding.key && fact.owner === finding.owner && fact.modality === finding.modality
        && (!fact.milestone || fact.milestone === finding.context.milestone)
        && citations.some((citation) => exact(citation) && citation.quote.includes(fact.quote));
      return match ? [index] : [];
    });
    return { citation: finding.value, key: finding.key, owner: finding.owner, modality: finding.modality,
      labels, exact: citations.length > 0 && citations.every(exact) };
  });
  const covered = (plan: typeof questionPlan) => new Set(plan.selected.flatMap(({ question }) => question.covers));
  const selected = outcome === "failure" ? new Set<string>() : covered(questionPlan);
  const rankings = (["singleton", "static", "greedy"] as const).map((method) => ({
    method, weight: outcome === "failure" ? 0 : planQuestions(decisions, method, {}, specific).selected.reduce((sum, { gain }) => sum + gain, 0),
  }));
  return {
    outcome, projectionMs: Math.round(performance.now() - projectionStart),
    explicit: explicit.length, recovered: new Set(rubric.flatMap(({ labels }) => labels)).size,
    confirmed: rubric.length, unsupported: rubric.filter(({ labels }) => !labels.length).length, exact: rubric.filter((row) => row.exact).length,
    rubric, critical: critical.length, covered: critical.filter((id) => selected.has(id)).length, rankings,
    witnessEligible: witnessEligible.length, witnessCount: witnesses.length,
    witnessValid: witnesses.filter(({ decisionId, context }) => witnessEligible.includes(decisionId) && exact(context)).length,
    witnesses: witnesses.map(({ decisionId, context, differingChoice }) => ({ decisionId, quote: context.quote, choice: differingChoice,
      eligible: witnessEligible.includes(decisionId), exact: exact(context) })),
  };
}

function replay(fixture: Fixture, envelope: unknown, failed: boolean) {
  const localStart = performance.now();
  const local = measure(fixture, extractSourceFindings(fixture.source).findings, BASIC_RULE_VERSION, "basic", localStart);
  const priorStart = performance.now();
  const check = checkCandidateEnvelope(fixture.source, envelope, "release");
  const usable = check.valid && (check.rows.length > 0 || check.issueCount === 0);
  const before = check.rows.map(({ evidence, index, ...row }): Finding => ({
    ...row, id: "source-" + String(index + 1), provenance: { kind: "machine_source", spans: evidence }, reviewState: "needs_review",
  }));
  const previous = measure(fixture, before, RELEASE_RULE_VERSION, failed ? "failure" : !usable ? "basic" : check.partial ? "partial" : "full", priorStart);
  const hybridStart = performance.now();
  const reconciled = reconcileFindings(fixture.source, envelope);
  const outcome = failed ? "failure" : !reconciled.usable ? "basic" : reconciled.partial ? "partial" : "full";
  // Provider failures are misses for both methods. Local recovery is reported independently.
  const hybrid = measure(fixture, failed ? [] : reconciled.findings, HYBRID_RULE_VERSION, outcome, hybridStart);
  return { previous, hybrid, local };
}

function percentiles(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return { p50: sorted[Math.ceil(sorted.length * 0.5) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1] };
}

const { values } = parseArgs({ options: { paired: { type: "boolean" }, artifact: { type: "string" }, pace: { type: "string", default: "22000" } } });
const splitHash = createHash("sha256").update(JSON.stringify(hackathonHoldout)).digest("hex");
const started = new Date().toISOString().replace(/[:.]/g, "-");
const path = "evaluation/results/hackathon-" + started;
const credential = process.env.GROQ_API_KEY;
if (values.paired && !credential) throw new Error("Set GROQ_API_KEY in the local environment to run the paired comparison.");
if (values.paired && values.artifact) throw new Error("Choose a new hosted run or a saved artifact.");
const pace = Number(values.pace);
if (!Number.isInteger(pace) || pace < 15_000) throw new Error("Use at least 15,000 ms between free-tier calls.");
for (const fixture of hackathonHoldout) {
  if (fixture.explicit.some(({ quote }) => !fixture.source.includes(quote))) throw new Error("Invalid reference quote in fixture " + fixture.id);
}
type Attempt = { id: string; durationMs: number; result?: ProviderResult; failure?: string };
const attempts = new Map<string, Attempt>();
await mkdir("evaluation/results", { recursive: true });
if (values.artifact) {
  const replayData = JSON.parse(await readFile(values.artifact, "utf8")) as { splitHash: string; attempts: Attempt[] };
  if (replayData.splitHash !== splitHash) throw new Error("This artifact was created for a different fixture revision.");
  for (const row of replayData.attempts) attempts.set(row.id, row);
}
if (values.paired && credential) {
  for (const [index, fixture] of hackathonHoldout.entries()) {
    if (index > 0) await delay(pace);
    const start = performance.now();
    let attempt: Attempt;
    try {
      const result = await extractCandidates(credential, buildExtractionPrompt(fixture.source, fixture.profile));
      attempt = { id: fixture.id, durationMs: Math.round(performance.now() - start), result };
    } catch (error) {
      if (!(error instanceof ProviderFailure)) throw error;
      attempt = { id: fixture.id, durationMs: Math.round(performance.now() - start), failure: error.code };
    }
    attempts.set(fixture.id, attempt);
    await appendFile(path + ".jsonl", JSON.stringify(attempt) + "\n");
    console.log(fixture.id, attempt.failure ?? "recorded", attempt.durationMs + " ms");
    if (["PROVIDER_AUTH", "PROVIDER_RATE_LIMIT", "PROVIDER_CREDIT"].includes(attempt.failure ?? "")) break;
  }
}

const cases = hackathonHoldout.map((fixture) => {
  const attempt = attempts.get(fixture.id);
  const { local, previous, hybrid } = replay(fixture, attempt?.result?.envelope, Boolean(attempt?.failure));
  return { id: fixture.id, local, paired: attempt ? { previous, hybrid, providerMs: attempt.durationMs, failure: attempt.failure, tokens: attempt.result?.usage } : undefined };
});
function aggregate(rows: ReturnType<typeof measure>[], attemptMs: number[] = []) {
  return {
    cases: rows.length, outcomes: Object.fromEntries((["full", "partial", "basic", "failure"] as const).map((mode) => [mode, rows.filter(({ outcome }) => outcome === mode).length])),
    totals: Object.fromEntries((["explicit", "recovered", "confirmed", "unsupported", "exact", "critical", "covered", "witnessEligible", "witnessCount", "witnessValid"] as const)
      .map((key) => [key, rows.reduce((sum, row) => sum + row[key], 0)])),
    rankingWeight: Object.fromEntries(["singleton", "static", "greedy"].map((method) => [method, rows.reduce((sum, row) =>
      sum + (row.rankings.find((ranking) => ranking.method === method)?.weight ?? 0), 0)])),
    totalMs: percentiles(rows.map((row, index) => row.projectionMs + (attemptMs[index] ?? 0))),
    fullMs: percentiles(rows.flatMap((row, index) => row.outcome === "full" ? [row.projectionMs + (attemptMs[index] ?? 0)] : [])),
  };
}
const paired = cases.flatMap((row) => row.paired ? [row.paired] : []);
const metadata = {
  splitHash, provenance: "AI-authored synthetic fixtures and AI-assisted label checks", model: PROVIDER_MODEL,
  prompt: EXTRACTION_PROMPT_VERSION, completionLimit: MAX_COMPLETION_TOKENS, timeoutMs: PROVIDER_TIMEOUT_MS,
  localRules: BASIC_RULE_VERSION, hybridRules: HYBRID_RULE_VERSION, previousRules: RELEASE_RULE_VERSION,
};
const summary = { metadata, local: aggregate(cases.map(({ local }) => local)), providerCalls: attempts.size,
  providerMs: percentiles(paired.map(({ providerMs }) => providerMs)),
  tokens: paired.reduce((sum, { tokens }) => ({ input: sum.input + (tokens?.inputTokens ?? 0), output: sum.output + (tokens?.outputTokens ?? 0) }), { input: 0, output: 0 }),
  previous: paired.length ? aggregate(paired.map(({ previous }) => previous), paired.map(({ providerMs }) => providerMs)) : null,
  hybrid: paired.length ? aggregate(paired.map(({ hybrid }) => hybrid), paired.map(({ providerMs }) => providerMs)) : null,
};
await writeFile(path + ".json", JSON.stringify({ splitHash, attempts: [...attempts.values()], summary, cases }, null, 2));
console.log(JSON.stringify(summary, null, 2));
console.log(path + ".json");
