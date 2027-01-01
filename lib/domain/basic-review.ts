import { deriveDecisions, deriveQuestions } from "./decisions";
import { segmentSource } from "./evidence";
import { resolveProfile } from "./profiles";
import type { Finding, Review } from "./review";
import type { RequestedProfile } from "./schema";

export const BASIC_RULE_VERSION = "basic-1";

export function createBasicReview(source: string, requested: RequestedProfile, reason: string): Review {
  const profile = resolveProfile(source, requested);
  const findings: Finding[] = segmentSource(source)
    .filter(({ text }) => /\b(?:asap|soon|next (?:monday|tuesday|wednesday|thursday|friday|week|month)|tbd|quickly)\b/i.test(text))
    .slice(0, 8)
    .map(({ id, start, end, text }) => ({
      id: "basic-" + id,
      key: "deadline", category: "deadline", context: { milestone: "unspecified" },
      value: text, status: "Unclear", modality: "uncertain", owner: "unspecified",
      provenance: { kind: "machine_source", spans: [{ source: "original", start, end, quote: text }] },
      reason: "This wording may indicate unresolved timing.",
      reviewState: "needs_review",
    }));
  const decisions = deriveDecisions(profile, findings, "basic");
  return {
    id: crypto.randomUUID(),
    source, profile, mode: "basic", findings, decisions, questions: deriveQuestions(decisions),
    witnesses: [], witnessSeeds: [], warnings: [reason],
    meta: { analysisStatus: "degraded", ruleVersion: BASIC_RULE_VERSION },
  };
}

export function formatDraft(review: Review) {
  const confirmed = review.findings.filter(({ status }) => status === "Confirmed");
  const included = confirmed.filter(({ modality }) => modality !== "optional" && modality !== "excluded");
  const qualified = confirmed.filter(({ modality }) => modality === "optional" || modality === "excluded");
  const unresolved = review.decisions.filter(({ status, applicability }) => status !== "Confirmed" && applicability !== "not_applicable");
  const quote = (finding: Finding) => "- [" + finding.modality + "] " + finding.value + " (original request)";
  return [
    "Draft project brief",
    review.mode === "basic" ? "Basic Review. Please verify all decisions using the original request." : "Review this draft against the original request.",
    ...review.warnings,
    "",
    "Confirmed in the request",
    ...(included.length ? included.map(quote) : ["No confirmed findings from this review."]),
    "",
    "Options and exclusions",
    ...(qualified.length ? qualified.map(quote) : ["None established in this review."]),
    "",
    "To be confirmed",
    ...(unresolved.length ? unresolved.map(({ label }) => "- " + label + " — To be confirmed") : ["No open decisions are shown for this draft."]),
  ].join("\n");
}
