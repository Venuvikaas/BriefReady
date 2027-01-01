import { explicitCounts, flexibleTiming, rangeOrBound } from "./claim-values.ts";
import type { Evidence } from "./evidence.ts";
import type { Decision, Finding, Review, Witness } from "./review.ts";

function anchor(facts: readonly Finding[]): Evidence | undefined {
  for (const { status, provenance } of facts) {
    if (status === "Confirmed" && (provenance.kind === "machine_source" || provenance.kind === "user_source")) return provenance.spans[0];
  }
}

export function deriveWitnesses(source: string, decisions: readonly Decision[], findings: readonly Finding[], mode: Review["mode"], strict = false): Witness[] {
  if (mode === "basic") return [];
  const purpose = anchor(findings.filter(({ key }) => key === "goal"));
  const requested = anchor(findings.filter(({ key, modality }) => key === "scope.features" && modality === "required"));
  return decisions.flatMap((decision): Witness[] => {
    if (decision.applicability !== "applicable" || decision.status === "Confirmed" || decision.weight !== 3) return [];
    const rows = findings.filter(({ id }) => decision.findingIds.includes(id));
    if (rows.some(({ provenance, status }) => provenance.kind === "client_attested" && status === "Confirmed")) return [];
    const context = requested ?? purpose;
    if (!context) return [];
    const decisionId = decision.id;
    switch (decision.key) {
      case "scope.pages_or_screens":
        if (explicitCounts(source).length || rangeOrBound.test(source)
          || /\b(?:only (?:the |these )?(?:pages?|screens?)\b|separate (?:page|screen)\b|(?:pages?|screens?)\s*:)/i.test(source)
          || (strict && /\b(?:only (?:the |a |an )?[^.!?]{1,45}\b(?:page|screen)|(?:page|screen)\s+is the only)\b/i.test(source))) return [];
        return [{ decisionId, context, possibilityA: "Keep the stated work on one page or screen.",
          possibilityB: "Split the stated work across several pages or screens.", differingChoice: "One view or several views",
          consequence: "Several views add navigation and more layouts to build and review." }];
      case "scope.features":
        if (!requested || /\b(?:nothing else|only (?:include|add|the features)|no (?:extra|other|additional) (?:features|functions))\b/i.test(source)
          || (strict && /\b(?:include|add|build|support)\s+only\b/i.test(source))) return [];
        return [{ decisionId, context: requested, possibilityA: "Estimate the features the request already requires.",
          possibilityB: "Agree any additional features first, then estimate the full list.", differingChoice: "Whether to close the feature list now",
          consequence: "An open feature list can change the build estimate after clarification." }];
      case "client.content":
        if (/\b(?:we|client|you|builder|i)(?:['’]ll| will| must)?\s+(?:provide|supply|prepare|write).{0,35}\b(?:all content|all copy|remaining (?:copy|content|photos))\b/i.test(source)
          || /\b(?:no (?:copy|content)|we have no (?:photos|copy))\b/i.test(source)
          || (strict && /\b(?:we|client|you|builder|i)(?:['’]ll| will| must)?\s+(?:send|provide|supply|prepare|write)\s+(?:all|the remaining)\s+(?:copy|content|photos|images|text)\b/i.test(source))) return [];
        return [{ decisionId, context, possibilityA: "The client supplies any remaining copy and images.",
          possibilityB: "The builder prepares any remaining copy and images, with client approval.",
          differingChoice: "Who owns the remaining materials", consequence: "Builder-owned content adds preparation and approval time." }];
      case "deadline":
        if (flexibleTiming.test(source) || /\b(?:asap|urgent|as soon as possible|rush|quickly|soon|due|by \d|must launch)\b/i.test(source)
          || rows.some(({ status }) => status === "Unclear")) return [];
        return [{ decisionId, context, possibilityA: "Agree a fixed delivery date with the client.",
          possibilityB: "Agree a flexible delivery window with the client.", differingChoice: "Fixed date or flexible window",
          consequence: "A fixed date can constrain what fits in the first delivery." }];
      case "acceptance":
        if (!requested || /\b(?:accept\w* (?:it )?when|definition of done|done when|complete when)\b/i.test(source)
          || (strict && /\b(?:acceptance (?:means|requires|is)|we(?:['’]ll| will) accept the work when)\b/i.test(source))) return [];
        return [{ decisionId, context: requested, possibilityA: "Accept the work after reviewing the requested functionality.",
          possibilityB: "Agree additional acceptance tests with the client before reviewing the work.",
          differingChoice: "Function review or defined acceptance tests", consequence: "Defined tests add work before acceptance and give the client a measurable check." }];
      default:
        return [];
    }
  }).slice(0, 8);
}
