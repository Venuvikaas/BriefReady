import { deriveDecisions } from "./decisions.ts";
import { reviewQuestions, reviewWitnesses } from "./impact-review.ts";
import { resolveProfile } from "./profiles.ts";
import type { Review } from "./review.ts";
import { extractSourceFindings } from "./source-claims.ts";
import { BASIC_RULE_VERSION, type RequestedProfile } from "./schema.ts";

export function createBasicReview(source: string, requested: RequestedProfile, reason: string): Review {
  const profile = resolveProfile(source, requested);
  const { findings, capped } = extractSourceFindings(source);
  const decisions = deriveDecisions(profile, findings, "basic");
  const review: Review = {
    id: crypto.randomUUID(), source, profile, mode: "basic", findings, decisions,
    questions: [], witnesses: [], witnessSeeds: [],
    warnings: capped ? [reason, "Some wording exceeded an extraction limit. Review the remaining original wording manually."] : [reason],
    meta: { analysisStatus: "degraded", ruleVersion: BASIC_RULE_VERSION },
  };
  const witnesses = reviewWitnesses(review);
  const plan = reviewQuestions({ ...review, witnesses });
  return { ...review, witnesses, questions: [...plan.selected.map(({ question }) => question), ...plan.remaining] };
}
