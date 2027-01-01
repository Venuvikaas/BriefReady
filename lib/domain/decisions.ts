import type { Decision, Finding, Question } from "./review";
import type { DecisionKey, Profile } from "./schema";

const registry = {
  goal: { label: "Project goal", weight: 2, question: "What should this project achieve, and for whom?" },
  "scope.pages_or_screens": { label: "Pages or screens", weight: 3, question: "Which pages or screens are required, and is this the complete list?" },
  "scope.features": { label: "Feature scope", weight: 3, question: "Which features are required, and what should be out of scope?" },
  deadline: { label: "Project timing", weight: 3, question: "What is the required date, or is timing flexible?" },
  acceptance: { label: "Acceptance criteria", weight: 3, question: "What must be true for you to accept the completed work?" },
  "client.content": { label: "Client content", weight: 3, question: "Who will provide the remaining copy and images, and when?" },
  "design.direction": { label: "Design direction", weight: 1, question: "What design references or constraints should guide the work?" },
  "feature.form_destination": { label: "Form destination", weight: 2, question: "Where should contact form submissions be sent?" },
  "feature.auth_roles": { label: "Access roles", weight: 2, question: "Who needs access, and what can each role do?" },
  "constraints.platform": { label: "Platform and hosting", weight: 2, question: "Which platform or hosting constraints apply?" },
  "constraints.budget": { label: "Budget constraints", weight: 2, question: "Is there a budget or spending limit for the work?" },
} satisfies Record<DecisionKey, { label: string; weight: 1 | 2 | 3; question: string }>;

const universalKeys: DecisionKey[] = ["goal", "scope.features", "deadline", "acceptance"];

function applicableKeys(profile: Profile, findings: readonly Finding[]): DecisionKey[] {
  const keys = new Set<DecisionKey>(universalKeys);
  if (profile !== "general") {
    keys.add("scope.pages_or_screens");
    keys.add("design.direction");
  }
  if (profile === "website") keys.add("client.content");
  for (const row of findings) {
    if (row.modality !== "excluded") keys.add(row.key);
    if (row.modality === "required" || row.modality === "optional") {
      if (row.status === "Confirmed" && /\bcontact form\b/i.test(row.value)) keys.add("feature.form_destination");
      if (row.status === "Confirmed" && /\b(?:log[- ]?in|sign[- ]?in|authentication)\b/i.test(row.value)) keys.add("feature.auth_roles");
    }
  }
  return [...keys];
}

function sufficient(key: DecisionKey, rows: Finding[]): boolean {
  const confirmed = rows.filter((row) => row.status === "Confirmed");
  if (confirmed.length === 0 || rows.some((row) => row.status === "Unclear")) return false;
  const text = confirmed.map(({ value }) => value).join("\n");
  switch (key) {
    case "scope.pages_or_screens":
      return confirmed.some((row) => row.typedValue?.kind === "count" && row.modality === "required");
    case "scope.features":
      return confirmed.some((row) => row.modality === "required" && /\b(?:only|limited to|nothing else)\b/i.test(row.value));
    case "client.content":
      return /\b(?:all copy and photos|all content|no content)\b/i.test(text)
        && /\b(?:by|ready|available|no content)\b/i.test(text);
    case "design.direction":
      return !/^\s*(?:modern|simple|clean)[.!]?\s*$/i.test(text)
        && /\b(?:font|charcoal|background|reference|choose|colou?r|style guide)\b/i.test(text);
    default:
      return true;
  }
}

export function deriveDecisions(profile: Profile, findings: readonly Finding[], mode: "full" | "basic"): Decision[] {
  return applicableKeys(profile, findings).flatMap((key) => {
    const candidates = findings.filter((finding) => finding.key === key);
    const milestones = key === "deadline" && candidates.length
      ? [...new Set(candidates.map(({ context }) => context.milestone))]
      : ["unspecified"] as const;
    return milestones.map((milestone): Decision => {
      const rows = candidates.filter((row) => key !== "deadline" || row.context.milestone === milestone);
      const settled = sufficient(key, rows);
      const status = settled ? "Confirmed" : rows.length > 0 ? "Unclear" : "Missing";
      const label = key === "deadline" && milestone !== "unspecified" ? "Timing for " + milestone : registry[key].label;
      const reason = settled ? "Supported by the current findings."
        : status === "Unclear" ? "The request does not settle this decision."
          : mode === "basic" ? "Not established by basic review." : "Not established by the validated analysis.";
      return {
        id: key === "deadline" ? key + ":" + milestone : key,
        key, context: { milestone }, label, status, applicability: "applicable",
        weight: registry[key].weight, findingIds: rows.map(({ id }) => id), reason,
      };
    });
  });
}

export function deriveQuestions(decisions: readonly Decision[]): Question[] {
  return decisions.filter(({ status, applicability }) => status !== "Confirmed" && applicability !== "not_applicable")
    .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))
    .map(({ id, key, context }) => ({
      id: "ask-" + id,
      covers: [id],
      origin: "template",
      coverageVerified: true,
      text: key === "deadline" && context.milestone !== "unspecified"
        ? "What date or timing flexibility applies to the " + context.milestone + "?"
        : registry[key].question,
    }));
}
