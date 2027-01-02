import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { createBasicReview } from "../lib/domain/basic-review.ts";
import { buildDependencyGraph, dependencyImpact } from "../lib/domain/dependency-graph.ts";
import { planQuestions } from "../lib/domain/question-coverage.ts";
import { reviewResponseSchema, type Finding, type Question } from "../lib/domain/review.ts";
import { BASIC_RULE_VERSION, candidateSchema, HYBRID_RULE_VERSION, reviewRequestSchema } from "../lib/domain/schema.ts";
import { HYBRID_PROMPT_VERSION } from "../lib/server/prompt.ts";
import { extractCandidates, FREE_PREVIEW_MODEL, PREVIEW_COMPLETION_TOKENS, PROVIDER_TIMEOUT_MS, type ProviderResult } from "../lib/server/provider.ts";
import { createReviewHandler } from "../lib/server/review-route.ts";

const factSchema = z.strictObject({
  quote: z.string().min(1),
  occurrence: z.int().nonnegative().optional(),
  key: candidateSchema.shape.key,
  owner: candidateSchema.shape.ownerHint,
  modality: candidateSchema.shape.modalityHint.exclude(["uncertain"]),
  milestone: candidateSchema.shape.contextHint.shape.milestone.optional(),
  subject: z.string().min(1).optional(),
});
const caseSchema = reviewRequestSchema.extend({ id: z.string().min(1), gold: z.array(factSchema) });
const splitSchema = z.array(caseSchema).min(1).superRefine((cases, context) => {
  if (new Set(cases.map(({ id }) => id)).size !== cases.length || !cases.some(({ gold }) => gold.length)) {
    context.addIssue({ code: "custom", message: "The split needs unique case IDs and at least one explicit fact." });
  }
});

type Case = z.infer<typeof caseSchema>;
type Outcome = "full" | "partial" | "basic" | "failure";
type Usage = NonNullable<ProviderResult["usage"]>;

function labelSpans(fixture: Case) {
  return fixture.gold.map((fact) => {
    const at = fixture.request.indexOf(fact.quote);
    let start = at;
    for (let index = 0; index < (fact.occurrence ?? 0) && start !== -1; index++) {
      start = fixture.request.indexOf(fact.quote, start + 1);
    }
    if (start === -1 || (fact.occurrence === undefined && fixture.request.indexOf(fact.quote, at + 1) !== -1)) {
      throw new Error("Missing or ambiguous gold span for " + fixture.id + ": " + fact.quote);
    }
    return { ...fact, start, end: start + fact.quote.length };
  });
}

function score(fixture: Case, labels: ReturnType<typeof labelSpans>, findings: readonly Finding[]) {
  const confirmations = findings.filter(({ status }) => status === "Confirmed").map((finding) => {
    const spans = "spans" in finding.provenance ? finding.provenance.spans : [];
    const exact = spans.length > 0 && spans.every(({ start, end, quote }) => start < end && fixture.request.slice(start, end) === quote);
    const matches = labels.flatMap((label, index) =>
      exact && finding.key === label.key && finding.owner === label.owner && finding.modality === label.modality
      && (!label.milestone || finding.context.milestone === label.milestone)
      && (!label.subject || finding.context.subject === label.subject)
      && spans.some(({ start, end }) => start <= label.start && end >= label.end) ? [index] : []);
    return {
      id: finding.id, key: finding.key, owner: finding.owner, modality: finding.modality, milestone: finding.context.milestone,
      subject: finding.context.subject,
      value: finding.value, spans, exact, matches,
    };
  });
  const recovered = new Set(confirmations.flatMap(({ matches }) => matches));
  return {
    gold: labels.length, recovered: recovered.size, confirmed: confirmations.length,
    exact: confirmations.filter((row) => row.exact).length, unsupported: confirmations.filter(({ matches }) => matches.length === 0).length,
    missed: labels.flatMap((label, index) => recovered.has(index) ? [] : [label]),
    confirmations,
  };
}

function percentiles(data: number[]) {
  if (!data.length) return null;
  const sorted = [...data].sort((a, b) => a - b);
  return { p50: sorted[Math.ceil(sorted.length * 0.50) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1] };
}

function totals(rows: ReturnType<typeof score>[]) {
  return rows.reduce((total, row) => ({
    gold: total.gold + row.gold, recovered: total.recovered + row.recovered,
    confirmed: total.confirmed + row.confirmed, exact: total.exact + row.exact, unsupported: total.unsupported + row.unsupported,
  }), { gold: 0, recovered: 0, confirmed: 0, exact: 0, unsupported: 0 });
}

const { values } = parseArgs({ options: { fixtures: { type: "string" }, live: { type: "boolean" }, pace: { type: "string", default: "22000" } } });
if (!values.fixtures) throw new Error("Provide --fixtures PATH for the frozen holdout.");
const pace = Number(values.pace);
if (!Number.isInteger(pace) || pace < 20_000) throw new Error("Use at least 20,000 ms between free-tier requests.");
const cases = splitSchema.parse(JSON.parse(await readFile(values.fixtures, "utf8")));
const gold = cases.map(labelSpans);
const credential = values.live ? process.env.GROQ_API_KEY?.trim() : undefined;
if (values.live && !credential) throw new Error("Set the existing free Groq API key in the ignored local environment.");

const splitHash = createHash("sha256").update(JSON.stringify(cases)).digest("hex");
const codeHash = createHash("sha256");
for (const dir of ["lib/domain", "lib/server"]) {
  for (const file of (await readdir(dir)).filter((name) => name.endsWith(".ts")).sort()) {
    const path = dir + "/" + file;
    codeHash.update(path + "\n" + (await readFile(path, "utf8")).replace(/\r\n/g, "\n") + "\n");
  }
}
const model = FREE_PREVIEW_MODEL;
const started = new Date().toISOString().replace(/[:.]/g, "-");
const prefix = "evaluation/results/hybrid-gate-" + started;
await mkdir("evaluation/results", { recursive: true });

async function liveReview(fixture: Case) {
  let usage: Usage | undefined;
  let hostedModel: string | undefined;
  let remainingTokens: number | undefined;
  let requests = 0;
  const handler = createReviewHandler({
    getCredential: () => credential,
    getModel: () => model,
    extract: async (key, prompt, signal, _, selected) => {
      requests++;
      const result = await extractCandidates(key, prompt, signal, async (url, init) => {
        const response = await fetch(url, init);
        const limit = response.headers.get("x-ratelimit-remaining-tokens");
        remainingTokens = limit === null ? undefined : Number(limit);
        return response;
      }, selected);
      usage = result.usage;
      hostedModel = result.model;
      return result;
    },
  });
  const start = performance.now();
  const response = await handler(new Request("https://briefready.test/api/review", {
    method: "POST", headers: { "content-type": "application/json", origin: "https://briefready.test" },
    body: JSON.stringify({ request: fixture.request, profile: fixture.profile }),
  }));
  const result = reviewResponseSchema.parse(await response.json());
  if (result.ok && result.review.source !== fixture.request) throw new Error("Review changed the source for " + fixture.id);
  if (hostedModel && hostedModel !== model) throw new Error("Unexpected model: " + hostedModel);
  const outcome: Outcome = !result.ok ? "failure" : result.review.mode === "basic" ? "basic"
    : result.review.meta.analysisStatus === "partial" ? "partial" : "full";
  return { outcome, reason: result.ok ? result.meta.reasonCode : result.error.code, requests, usage,
    durationMs: Math.round(performance.now() - start), remainingTokens,
    findings: result.ok && result.review.mode === "full" ? result.review.findings : [],
    questions: result.ok && result.review.mode === "full" ? result.review.questions : [] };
}

function proposalEvidence(findings: readonly Finding[]) {
  return findings.flatMap(({ id, key, context, status, provenance }) => provenance.kind === "machine_source"
    ? [{ id, key, milestone: context.milestone, status, spans: provenance.spans }] : []);
}

function compareRanking(review: ReturnType<typeof createBasicReview>) {
  const specific = new Map(review.witnesses.flatMap((witness) => witness.impact ? [[witness.decisionId, witness.impact.question] as const] : []));
  const impact = dependencyImpact(buildDependencyGraph(review));
  const measure = (ranked: ReturnType<typeof planQuestions>) => {
    const ids = new Set(ranked.selected.flatMap(({ newCoverage }) => newCoverage));
    return { questionIds: ranked.selected.map(({ question }) => question.id),
      weight: ranked.selected.reduce((total, { gain }) => total + gain, 0),
      uncovered: ranked.uncoveredCritical.length,
      planningConcerns: new Set([...ids].flatMap((id) => impact.get(id) ?? [])).size };
  };
  return { previous: measure(planQuestions(review.decisions, "greedy", {}, specific)),
    graphAware: measure(planQuestions(review.decisions, "greedy", {}, specific, impact)) };
}

type HybridScore = ReturnType<typeof score> & {
  outcome: Outcome;
  reason?: string;
  requests: number;
  durationMs?: number;
  usage?: Usage;
  proposals: ReturnType<typeof proposalEvidence>;
  addedQuestions: Question[];
};
const rows: { id: string; local: ReturnType<typeof score>; hybrid?: HybridScore; ranking: ReturnType<typeof compareRanking> }[] = [];
let stopped = false;
let nextPace = pace;
for (const [index, fixture] of cases.entries()) {
  const basic = createBasicReview(fixture.request, fixture.profile, "Local evaluation.");
  const local = score(fixture, gold[index], basic.findings);
  const load = !values.live || stopped ? undefined : await liveReview(fixture);
  const checked = values.live ? score(fixture, gold[index], load?.findings ?? []) : undefined;
  const hybrid = checked && { ...checked, outcome: load?.outcome ?? "failure", reason: load?.reason ?? (stopped ? "NOT_ATTEMPTED" : undefined),
    requests: load?.requests ?? 0, durationMs: load?.durationMs, usage: load?.usage,
    proposals: proposalEvidence(load?.findings ?? []),
    addedQuestions: (load?.questions ?? []).filter((question) => !basic.questions.some((local) => local.id === question.id && local.text === question.text)) };
  const row = { id: fixture.id, local, hybrid, ranking: compareRanking(basic) };
  rows.push(row);
  if (load) {
    console.log(fixture.id, load.outcome, load.reason ?? "", String(load.durationMs) + " ms");
    await appendFile(prefix + ".jsonl", JSON.stringify(row) + "\n");
    stopped = ["PROVIDER_AUTH", "PROVIDER_RATE_LIMIT", "PROVIDER_CREDIT"].includes(load.reason ?? "");
    // Leave a full token window when there is insufficient budget for the next request.
    nextPace = (load.remainingTokens ?? Infinity) < 4_400 ? 60_000 : pace;
    if (!stopped && index + 1 < cases.length) await delay(nextPace);
  }
}

const hybridRows = rows.flatMap(({ hybrid }) => hybrid ? [hybrid] : []);
const hybrid = values.live ? totals(hybridRows) : null;
const local = totals(rows.map((row) => row.local));
const outcomes = Object.fromEntries((["full", "partial", "basic", "failure"] as const).map((mode) =>
  [mode, hybridRows.filter(({ outcome }) => outcome === mode).length]));
const attemptMs = hybridRows.flatMap(({ durationMs }) => durationMs === undefined ? [] : [durationMs]);
const fullMs = hybridRows.flatMap(({ outcome, durationMs }) => outcome === "full" && durationMs !== undefined ? [durationMs] : []);
const modelCalls = hybridRows.reduce((sum, row) => sum + row.requests, 0);
const tokens = hybridRows.reduce((sum, row) => ({
  input: sum.input + (row.usage?.inputTokens ?? 0), output: sum.output + (row.usage?.outputTokens ?? 0),
}), { input: 0, output: 0 });
const strictGate = hybrid === null ? null : modelCalls === cases.length && !stopped
  && hybrid.recovered * 10 >= hybrid.gold * 9 && hybrid.unsupported === 0 && hybrid.exact === hybrid.confirmed;
const summary = {
  splitHash, candidateHash: codeHash.digest("hex"), cases: cases.length,
  model, prompt: HYBRID_PROMPT_VERSION, localRules: BASIC_RULE_VERSION, hybridRules: HYBRID_RULE_VERSION,
  deadlineMs: PROVIDER_TIMEOUT_MS, completionCap: PREVIEW_COMPLETION_TOKENS, reasoningEffort: "medium",
  provenance: "AI-authored synthetic fixtures and exact-label scoring",
  strictGate, modelCalls, local, hybrid, outcomes, tokens, allAttemptMs: percentiles(attemptMs), fullMs: percentiles(fullMs),
  proposalCandidates: hybridRows.reduce((sum, row) => sum + row.proposals.length, 0),
  additionalQuestionCandidates: hybridRows.reduce((sum, row) => sum + row.addedQuestions.length, 0),
  ranking: Object.fromEntries((["previous", "graphAware"] as const).map((method) => [method, {
    coveredWeight: rows.reduce((sum, row) => sum + row.ranking[method].weight, 0),
    uncoveredCritical: rows.reduce((sum, row) => sum + row.ranking[method].uncovered, 0),
    planningConcerns: rows.reduce((sum, row) => sum + row.ranking[method].planningConcerns, 0),
  }])),
};
await writeFile(prefix + ".json", JSON.stringify({ summary, cases: rows }, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
console.log(prefix + ".json");
if (values.live && !strictGate) process.exitCode = 1;
