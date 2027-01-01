import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { candidateEnvelopeSchema, reviewRequestSchema } from "../lib/domain/schema.ts";
import { checkCandidateEnvelope, EXTRACTION_RULE_VERSION, type CheckedCandidate } from "../lib/domain/candidate-review.ts";
import { buildExtractionPrompt, EXTRACTION_PROMPT_VERSION } from "../lib/server/prompt.ts";
import { extractCandidates, LONG_REQUEST_COMPLETION_TOKENS, MAX_COMPLETION_TOKENS, PROVIDER_MODEL, PROVIDER_TIMEOUT_MS, ProviderFailure } from "../lib/server/provider.ts";
import { devCases, stressCases } from "./dev-cases.ts";

type SpikeCase = Pick<(typeof devCases)[number], "id" | "source" | "requestedProfile" | "observations">;

const maxLengthCase: SpikeCase = {
  id: "stress-max-length",
  source: stressCases.maxLength,
  requestedProfile: "auto",
  observations: [
    { quote: "Build a website for the neighbourhood seed exchange.", key: "goal", owner: "not_applicable", modality: "stated" },
    { quote: "Include exactly 3 pages.", key: "scope.pages_or_screens", owner: "builder", modality: "required" },
    { quote: "Do not add payments.", key: "scope.features", owner: "not_applicable", modality: "excluded" },
    { quote: "The launch is due 18 May.", key: "deadline", owner: "builder", modality: "required", milestone: "launch" },
  ],
};

const LOCAL_MODEL = "qwen3-4b-instruct-2507-q4-k-m";

const loopbackTransport: typeof fetch = async (_url, init) => {
  const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
  delete body.reasoning_effort;
  const { max_completion_tokens: maxTokens } = body;
  delete body.max_completion_tokens;
  return fetch("http://127.0.0.1:39171/v1/chat/completions", {
    ...init,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, model: LOCAL_MODEL, max_tokens: maxTokens, temperature: 0 }),
  });
};

function goldCitationChecks(testCase: SpikeCase, rows: CheckedCandidate[]) {
  return testCase.observations.flatMap((label, labelIndex) => {
    if (label.unclear) return [];
    let start = testCase.source.indexOf(label.quote);
    for (let occurrence = 0; occurrence < (label.occurrenceIndex ?? 0) && start >= 0; occurrence++) {
      start = testCase.source.indexOf(label.quote, start + 1);
    }
    if (start < 0) throw new Error("Invalid gold citation in " + testCase.id);
    const end = start + label.quote.length;
    const anchored = rows.filter((row) => row.status === "Confirmed"
      && row.evidence.some((span) => span.start <= start && span.end >= end));
    return [{
      labelIndex,
      gold: label,
      rowsWithCoveringCitation: anchored.map((row) => row.index),
      matchedCitationAndFields: anchored.filter((row) => row.key === label.key
        && row.owner === label.owner && row.modality === label.modality
        && (!label.milestone || row.context.milestone === label.milestone)).map((row) => row.index),
    }];
  });
}

async function attempt(testCase: SpikeCase, credential: string, transport: typeof fetch) {
  const prompt = buildExtractionPrompt(testCase.source, testCase.requestedProfile);
  const start = performance.now();
  try {
    const result = await extractCandidates(credential, prompt, undefined, transport);
    const durationMs = Math.round(performance.now() - start);
    const evidenceCheck = checkCandidateEnvelope(testCase.source, result.envelope);
    const schemaValid = candidateEnvelopeSchema.safeParse(result.envelope).success;
    const mode = !evidenceCheck.valid ? "basic" : evidenceCheck.partial || !schemaValid ? "partial" : "full";
    return {
      id: testCase.id,
      mode,
      durationMs,
      schemaValid,
      result,
      evidenceCheck,
      citationChecks: goldCitationChecks(testCase, evidenceCheck.rows),
    };
  } catch (error) {
    if (!(error instanceof ProviderFailure)) throw error;
    return {
      id: testCase.id,
      mode: "failure",
      durationMs: Math.round(performance.now() - start),
      schemaValid: false,
      failure: error.code,
      httpStatus: error.httpStatus,
      diagnostic: error.diagnostic,
      citationChecks: goldCitationChecks(testCase, []),
    };
  }
}

function percentiles(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}

const completedRunSchema = z.object({
  config: z.object({ splitHash: z.string(), promptVersion: z.string(), ruleVersion: z.string() }),
  attempts: z.array(z.object({
    id: z.string(),
    result: z.object({ envelope: z.unknown() }).optional(),
  })),
});

async function replay(path: string, testCases: SpikeCase[], splitHash: string) {
  const artifact = completedRunSchema.parse(JSON.parse(await readFile(path, "utf8")));
  if (artifact.config.splitHash !== splitHash) throw new Error("The saved run used a different case or label version.");

  const cases = testCases.map((testCase) => {
    const recorded = artifact.attempts.find(({ id }) => id === testCase.id);
    if (!recorded) return null;
    const check = checkCandidateEnvelope(testCase.source, recorded.result?.envelope);
    const confirmed = check.rows.filter(({ status }) => status === "Confirmed");
    const exactConfirmed = confirmed.filter(({ evidence }) => evidence.length > 0
      && evidence.every(({ start, end, quote }) => start >= 0 && end <= testCase.source.length
        && end > start && testCase.source.slice(start, end) === quote));
    const citations = goldCitationChecks(testCase, check.rows);
    return {
      id: testCase.id,
      confirmed: confirmed.length,
      exactConfirmed: exactConfirmed.length,
      matchingCitationAndFields: citations.filter((entry) => entry.matchedCitationAndFields.length > 0).length,
      explicitGoldLabels: citations.length,
      rows: check.rows,
    };
  }).filter((result) => result !== null);
  const dev = cases.filter((result) => result.id !== maxLengthCase.id);
  const result = {
    original: artifact.config,
    replayRuleVersion: EXTRACTION_RULE_VERSION,
    providerCalls: 0,
    semanticReview: "pending",
    dev: {
      confirmed: dev.reduce((total, item) => total + item.confirmed, 0),
      exactConfirmed: dev.reduce((total, item) => total + item.exactConfirmed, 0),
      matchingCitationAndFields: dev.reduce((total, item) => total + item.matchingCitationAndFields, 0),
      explicitGoldLabels: dev.reduce((total, item) => total + item.explicitGoldLabels, 0),
    },
    stress: cases.find((result) => result.id === maxLengthCase.id),
    cases,
  };
  const directory = join("evaluation", "results");
  await mkdir(directory, { recursive: true });
  const output = join(directory, "replay-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
  await writeFile(output, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({
    original: result.original,
    replayRuleVersion: result.replayRuleVersion,
    providerCalls: result.providerCalls,
    semanticReview: result.semanticReview,
    dev: result.dev,
    stressMatches: result.stress?.matchingCitationAndFields,
  }, null, 2));
  console.log("Synthetic replay artifacts saved to " + output);
}

async function main() {
  const { values } = parseArgs({
    options: {
      split: { type: "string", default: "dev" },
      method: { type: "string", default: "candidate" },
      case: { type: "string" },
      provider: { type: "string", default: "groq" },
      artifact: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      "exclude-stress": { type: "boolean", default: false },
    },
  });
  if (values.split !== "dev" || (values.method !== "candidate" && values.method !== "replay")) {
    throw new Error("M0 supports the development split with candidate extraction or replay.");
  }

  if (values.provider !== "groq" && values.provider !== "local") throw new Error("Choose groq or local.");
  const local = values.provider === "local";
  const cases = [...devCases, maxLengthCase];
  const selected = cases.filter(({ id }) => (!values.case || id === values.case)
    && (!values["exclude-stress"] || id !== maxLengthCase.id));
  if (selected.length === 0) throw new Error("Unknown development or stress case ID.");
  for (const testCase of selected) {
    reviewRequestSchema.parse({ request: testCase.source, profile: testCase.requestedProfile });
    goldCitationChecks(testCase, []);
  }

  const splitHash = createHash("sha256").update(JSON.stringify(cases)).digest("hex");
  if (values.method === "replay") {
    if (!values.artifact) throw new Error("Supply a saved M0 run with --artifact.");
    await replay(values.artifact, selected, splitHash);
    return;
  }
  const config = {
    provider: local ? "llama.cpp" : "GroqCloud",
    model: local ? LOCAL_MODEL : PROVIDER_MODEL,
    promptVersion: EXTRACTION_PROMPT_VERSION,
    ruleVersion: EXTRACTION_RULE_VERSION,
    split: values.split,
    splitHash,
    maxCompletionTokens: MAX_COMPLETION_TOKENS,
    longRequestCompletionTokens: LONG_REQUEST_COMPLETION_TOKENS,
    timeoutMs: PROVIDER_TIMEOUT_MS,
  };
  if (values["dry-run"]) {
    console.log(JSON.stringify({
      ...config, callsMade: 0,
      cases: selected.map((testCase) => ({
        id: testCase.id,
        inputCodeUnits: testCase.source.length,
        explicitLabels: testCase.observations.filter((label) => !label.unclear).length,
      })),
    }, null, 2));
    return;
  }

  const credential = process.env.GROQ_API_KEY?.trim() ?? "";
  if (!local && !credential) throw new Error("GROQ_API_KEY is missing. No requests were sent.");

  const startedAt = new Date().toISOString();
  const attempts: Awaited<ReturnType<typeof attempt>>[] = [];
  for (const [index, testCase] of selected.entries()) {
    // Pace calls for the free-tier token quota. Keep this wait out of request timings.
    if (!local && index > 0) await delay(testCase.id === maxLengthCase.id ? 60_000 : 20_000);
    const result = await attempt(testCase, credential, local ? loopbackTransport : fetch);
    attempts.push(result);
    console.log(result.id, result.mode, result.durationMs + "ms", result.failure ?? "");
    if (result.failure === "PROVIDER_AUTH" || result.failure === "PROVIDER_CREDIT" || result.failure === "PROVIDER_RATE_LIMIT") break;
  }

  const normal = attempts.filter((result) => result.id !== maxLengthCase.id);
  const modeCounts = Object.fromEntries(["full", "partial", "basic", "failure"].map((mode) => [
    mode, normal.filter((result) => result.mode === mode).length,
  ]));
  const citationChecks = normal.flatMap((result) => result.citationChecks);
  const summary = {
    devCasesAttempted: normal.length,
    validDevEnvelopes: normal.filter((result) => result.schemaValid).length,
    modeCounts,
    fullLatencyMs: percentiles(normal.filter((result) => result.mode === "full").map((result) => result.durationMs)),
    allDevLatencyMs: percentiles(normal.map((result) => result.durationMs)),
    diagnosticCitationsWithMatchingFields: citationChecks.filter((check) => check.matchedCitationAndFields.length > 0).length,
    diagnosticExplicitLabels: citationChecks.length,
    semanticReview: "pending",
    notAttempted: selected.slice(attempts.length).map(({ id }) => id),
  };

  const directory = join("evaluation", "results");
  await mkdir(directory, { recursive: true });
  const path = join(directory, "m0-" + startedAt.replace(/[:.]/g, "-") + ".json");
  await writeFile(path, JSON.stringify({ config, startedAt, summary, attempts }, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify(summary, null, 2));
  console.log("Synthetic spike artifacts saved to " + path);
  if (attempts.some((result) => result.failure || result.mode === "basic")) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The spike could not start.");
  process.exitCode = 1;
});
