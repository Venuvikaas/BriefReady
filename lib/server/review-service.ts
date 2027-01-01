import { createBasicReview } from "../domain/basic-review";
import { checkCandidateEnvelope } from "../domain/candidate-review";
import { deriveDecisions } from "../domain/decisions";
import { segmentSource } from "../domain/evidence";
import { hasNonLatinPassage, resolveProfile } from "../domain/profiles";
import { planQuestions } from "../domain/question-coverage";
import type { Finding, ReviewResponse } from "../domain/review";
import { RELEASE_RULE_VERSION, type RequestedProfile } from "../domain/schema";
import { deriveWitnesses } from "../domain/witnesses";
import { buildExtractionPrompt } from "./prompt";
import { extractCandidates, ProviderFailure } from "./provider";

function basic(source: string, requested: RequestedProfile, reasonCode: string, message: string): ReviewResponse {
  const review = createBasicReview(source, requested, message);
  return { ok: true, review, meta: { reasonCode, ruleVersion: review.meta.ruleVersion } };
}

export async function reviewRequest(
  input: { request: string; profile: RequestedProfile },
  options: { credential?: string; signal?: AbortSignal; extract?: typeof extractCandidates },
): Promise<ReviewResponse> {
  const source = input.request;
  if (hasNonLatinPassage(source)) {
    return basic(source, "auto", "UNSUPPORTED_LANGUAGE", "This request appears to need language support beyond English. Use Basic Review to verify it manually.");
  }
  if (!options.credential) return basic(source, input.profile, "MODEL_DISABLED", "Automated review is unavailable in this environment.");
  const extractor = options.extract ?? extractCandidates;
  try {
    const response = await extractor(options.credential, buildExtractionPrompt(source, input.profile), options.signal);
    const result = checkCandidateEnvelope(source, response.envelope, "release");
    if (!result.valid || (result.rows.length === 0 && result.issueCount > 0)) {
      return basic(source, input.profile, "MODEL_INVALID", "GroqCloud returned no usable source-backed analysis.");
    }

    const profile = resolveProfile(source, input.profile);
    const findings: Finding[] = result.rows.map(({ index, evidence, ...row }) => ({
      ...row, id: "source-" + String(index + 1),
      provenance: { kind: "machine_source", spans: evidence }, reviewState: "needs_review",
    }));
    const decisions = deriveDecisions(profile, findings, "full");
    const plan = planQuestions(decisions);
    const questions = [...plan.selected.map(({ question }) => question), ...plan.remaining];
    const warnings = result.partial ? ["Some findings could not be validated or the extraction reached a limit."] : [];
    if (segmentSource(source).some(({ text }) => hasNonLatinPassage(text))) warnings.push("Verify passages outside English manually.");
    return {
      ok: true,
      review: {
        id: crypto.randomUUID(), source, profile, mode: "full", findings, decisions,
        questions, witnesses: deriveWitnesses(source, decisions, findings, "full", true), witnessSeeds: [],
        warnings,
        meta: { analysisStatus: result.partial ? "partial" : "complete", ruleVersion: RELEASE_RULE_VERSION },
      },
      meta: { ruleVersion: RELEASE_RULE_VERSION },
    };
  } catch (error) {
    const code = error instanceof ProviderFailure ? error.code : "PROVIDER_UNAVAILABLE";
    const message = code === "PROVIDER_TIMEOUT" ? "GroqCloud did not finish within 20 seconds."
      : code === "MODEL_REFUSAL" ? "GroqCloud declined to analyze this request."
        : code === "PROVIDER_RATE_LIMIT" ? "GroqCloud is rate limiting reviews. Try again shortly."
          : code === "OUTPUT_CAP" ? "GroqCloud reached the output limit before returning a usable review."
            : "Automated review is temporarily unavailable. Your source is still available.";
    return basic(source, input.profile, code, message);
  }
}
