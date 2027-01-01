import { createBasicReview } from "../domain/basic-review.ts";
import { reconcileFindings } from "../domain/hybrid-review.ts";
import { deriveDecisions } from "../domain/decisions.ts";
import { segmentSource } from "../domain/evidence.ts";
import { reviewQuestions, reviewWitnesses } from "../domain/impact-review.ts";
import { hasNonLatinPassage, resolveProfile } from "../domain/profiles.ts";
import type { Review, ReviewResponse } from "../domain/review.ts";
import { HYBRID_RULE_VERSION, type RequestedProfile } from "../domain/schema.ts";
import { buildExtractionPrompt } from "./prompt.ts";
import { extractCandidates, ProviderFailure, type GroqModel } from "./provider.ts";

function basic(source: string, requested: RequestedProfile, reasonCode: string, message: string): ReviewResponse {
  const review = createBasicReview(source, requested, message);
  return { ok: true, review, meta: { reasonCode, ruleVersion: review.meta.ruleVersion } };
}

export async function reviewRequest(
  input: { request: string; profile: RequestedProfile },
  options: { credential?: string; signal?: AbortSignal; extract?: typeof extractCandidates; model?: GroqModel },
): Promise<ReviewResponse> {
  const source = input.request;
  if (hasNonLatinPassage(source)) {
    return basic(source, "auto", "UNSUPPORTED_LANGUAGE", "This request appears to need language support beyond English. Use Basic Review to verify it manually.");
  }
  if (!options.credential) return basic(source, input.profile, "MODEL_DISABLED", "Automated review is unavailable in this environment.");
  const extractor = options.extract ?? extractCandidates;
  try {
    const response = await extractor(options.credential, buildExtractionPrompt(source, input.profile), options.signal, undefined, options.model);
    const result = reconcileFindings(source, response.envelope);
    if (!result.usable) {
      return basic(source, input.profile, "MODEL_INVALID", "GroqCloud returned no usable analysis. Source rules were used instead.");
    }

    const profile = resolveProfile(source, input.profile);
    const { findings } = result;
    const decisions = deriveDecisions(profile, findings, "full");
    const warnings = ["Experimental automated review. Verify the source before using these findings to commit to work."];
    if (result.partial) warnings.push("Some findings could not be validated or the extraction reached a limit.");
    if (segmentSource(source).some(({ text }) => hasNonLatinPassage(text))) warnings.push("Verify passages outside English manually.");
    const review: Review = {
      id: crypto.randomUUID(), source, profile, mode: "full", findings, decisions,
      questions: [], witnesses: [], witnessSeeds: [], warnings,
      meta: { analysisStatus: result.partial ? "partial" : "complete", ruleVersion: HYBRID_RULE_VERSION },
    };
    const witnesses = reviewWitnesses(review);
    const plan = reviewQuestions({ ...review, witnesses });
    return {
      ok: true,
      review: { ...review, witnesses, questions: [...plan.selected.map(({ question }) => question), ...plan.remaining] },
      meta: { ruleVersion: HYBRID_RULE_VERSION },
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
