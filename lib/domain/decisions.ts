import type { Decision, Finding, Question } from "./review";
import { supersededBudgetReason } from "./money.ts";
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

export const decisionKeys = Object.keys(registry) as DecisionKey[];
export const decisionLabel = (key: DecisionKey) => registry[key].label;

const formTrigger = /\b(?:contact|enquiry|inquiry|signup|registration|booking) form\b/i;
const accessTrigger = /\b(?:log[- ]?in|sign[- ]?in|authentication|user roles|access roles)\b/i;

function applicableKeys(profile: Profile, findings: readonly Finding[]): DecisionKey[] {
  const keys = new Set<DecisionKey>(universalKeys);
  if (profile !== "general") {
    keys.add("scope.pages_or_screens");
    keys.add("design.direction");
  }
  if (profile === "website") keys.add("client.content");
  for (const row of findings) {
    if (row.key !== "scope.features" || row.modality !== "excluded") keys.add(row.key);
    if (row.modality === "excluded" || row.key !== "scope.features") continue;
    if (formTrigger.test(row.value)) keys.add("feature.form_destination");
    if (accessTrigger.test(row.value)) keys.add("feature.auth_roles");
  }
  return [...keys];
}

function sufficient(key: DecisionKey, rows: Finding[]): boolean {
  const confirmed = rows.filter((row) => row.status === "Confirmed");
  if (confirmed.length === 0 || rows.some((row) => row.status === "Unclear")) return false;
  const attested = confirmed.filter(({ provenance }) => provenance.kind === "client_attested");
  const prior = confirmed.filter(({ provenance }) => provenance.kind !== "client_attested");
  const completeAnswer = attested.length === 1 && attested[0].provenance.kind === "client_attested"
    && attested[0].provenance.settlesDecision;
  if (completeAnswer && prior.length === 0) return true;
  if (key === "deadline" || key === "scope.pages_or_screens") {
    const confirmations = confirmed.flatMap(({ typedValue }) => typedValue && typedValue.kind !== "text"
      ? [JSON.stringify(typedValue.kind === "flexible_timing" ? { kind: typedValue.kind } : typedValue)] : []);
    if (new Set(confirmations).size > 1) return false;
    if (completeAnswer && confirmations.length === confirmed.length) return true;
  }
  if (attested.length > 0 && prior.length === 0) return false;
  const text = confirmed.map(({ value }) => value).join("\n");
  switch (key) {
    case "goal":
      return prior.some(({ value }) => value.trim().split(/\s+/).length >= 3 && !/\bsomething (?:modern|simple|clean)\b/i.test(value));
    case "scope.pages_or_screens":
      return prior.some((row) => row.modality === "required" && (row.typedValue?.kind === "count"
        || /\b(?:only|complete list|nothing else)\b/i.test(row.value) && /\b(?:page|screen)s?\b/i.test(row.value)));
    case "scope.features":
      return prior.some((row) => /\b(?:only|limited to|nothing else|no (?:extra|other|additional) (?:features|functions))\b/i.test(row.value));
    case "deadline":
      return prior.some(({ typedValue }) => typedValue?.kind === "calendar_date" || typedValue?.kind === "flexible_timing");
    case "acceptance":
      return prior.some(({ value }) => value.trim().split(/\s+/).length >= 4 && !/\b(?:works well|looks good|good enough)[.!]?\s*$/i.test(value));
    case "client.content":
      return /\b(?:no content|no copy or photos)\b/i.test(text)
        || (/\b(?:all copy and photos|all content|copy and (?:images|photos)|text and (?:images|photos))\b/i.test(text)
          && /\b(?:by|ready|available|already)\b/i.test(text)
          && prior.some(({ owner }) => owner === "client" || owner === "builder"));
    case "design.direction":
      return !/^\s*(?:modern|simple|clean)[.!]?\s*$/i.test(text)
        && /\b(?:font|charcoal|background|references?|choose|colou?rs?|style guide|your discretion)\b/i.test(text);
    case "feature.form_destination":
      return /\b(?:inbox|email|send|route|forward|crm|spreadsheet|choose|delegate)\b/i.test(text) && !/\b(?:tbd|not sure)\b/i.test(text);
    case "feature.auth_roles":
      return /\b(?:read.only|can (?:view|edit|change|manage)|admin|access for|only role|everyone|same permissions|delegate)\b/i.test(text);
    case "constraints.platform":
      return /\b(?:host|hosting|deploy|deployment|stack|platform|wordpress|vercel|netlify|react|webflow|choose)\b/i.test(text);
    case "constraints.budget":
      return /[\d$£€₹]|\b(?:no budget cap|budget is flexible|no paid services|free tier)\b/i.test(text);
    default:
      return true;
  }
}

export function deriveDecisions(profile: Profile, findings: readonly Finding[], mode: "full" | "basic"): Decision[] {
  return applicableKeys(profile, findings).flatMap((key) => {
    const candidates = findings.filter((finding) => finding.key === key
      && !(key === "constraints.budget" && finding.provenance.kind === "rule_source" && finding.reason === supersededBudgetReason));
    const milestones = key === "deadline" && candidates.length
      ? [...new Set(candidates.map(({ context }) => context.milestone))]
      : ["unspecified"] as const;
    return milestones.map((milestone): Decision => {
      const rows = candidates.filter((row) => key !== "deadline" || row.context.milestone === milestone);
      const settled = sufficient(key, rows);
      const trigger = key === "feature.form_destination" ? formTrigger : key === "feature.auth_roles" ? accessTrigger : null;
      const featureRows = trigger ? findings.filter((row) => row.key === "scope.features" && row.modality !== "excluded" && trigger.test(row.value)) : [];
      const uncertainApplicability = rows.length === 0 && featureRows.length > 0
        && featureRows.every(({ status, modality }) => status !== "Confirmed" || modality === "optional");
      const status = settled ? "Confirmed" : rows.length > 0 || uncertainApplicability ? "Unclear" : "Missing";
      const label = key === "deadline" && milestone !== "unspecified" ? "Timing for " + milestone : registry[key].label;
      const reason = settled ? "Supported by the current findings."
        : uncertainApplicability ? "Confirm whether this feature belongs in scope."
          : status === "Unclear" ? "The current findings leave part of this decision open."
          : mode === "basic" ? "Not established by basic review." : "Not established by the validated analysis.";
      return {
        id: key === "deadline" ? key + ":" + milestone : key,
        key, context: { milestone }, label, status, applicability: uncertainApplicability ? "needs_review" : "applicable",
        weight: registry[key].weight, findingIds: rows.map(({ id }) => id), reason,
      };
    });
  });
}

export function deriveQuestions(decisions: readonly Decision[]): Question[] {
  return decisions.filter(({ status, applicability }) => status !== "Confirmed" && applicability !== "not_applicable")
    .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))
    .map(({ id, key, context, applicability }) => ({
      id: "ask-" + id,
      covers: [id],
      origin: "template",
      coverageVerified: true,
      text: applicability === "needs_review" && key === "feature.form_destination"
        ? "If a form is in scope, where should its submissions go?"
        : applicability === "needs_review" && key === "feature.auth_roles"
          ? "Will sign-in be needed, and if so, what access should each role have?"
          : key === "deadline" && context.milestone !== "unspecified"
        ? "What date or timing flexibility applies to the " + context.milestone + "?"
        : registry[key].question,
    }));
}
