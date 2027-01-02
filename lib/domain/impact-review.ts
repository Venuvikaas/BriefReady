import { planQuestions } from "./question-coverage.ts";
import { buildDependencyGraph, dependencyImpact } from "./dependency-graph.ts";
import type { Review, Witness } from "./review.ts";
import { BASIC_RULE_VERSION, HYBRID_RULE_VERSION, RELEASE_RULE_VERSION } from "./schema.ts";
import { deriveWitnesses } from "./witnesses.ts";

type Template = Omit<Witness, "context"> & { cue: RegExp; excludes: RegExp };

const templates: Template[] = [
  {
    decisionId: "scope.features", cue: /\b(?:online (?:booking|reservations?)|book(?:ing)? (?:tours?|visits?|appointments?|tables?)|(?:booking|reservation) (?:feature|system|flow))\b/i,
    excludes: /\b(?:(?:no|without|exclude|remove|do not (?:add|include))\s+(?:(?:online|instant|automatic|confirmed)\s+)?(?:booking|reservations?|approval|confirmation)|enquiry only|manual(?:ly)? approv\w*|staff (?:must |will )?approve|instantly confirm|instant confirmation|real[ -]time availability|auto[ -]?confirm|(?:require|use|add)(?:\s+\w+){0,3}\s+(?:live availability|instant bookings?))\b/i,
    possibilityA: "Visitors send a booking request for staff to approve.", possibilityB: "Visitors receive an instantly confirmed reservation.",
    differingChoice: "Booking request or instant reservation", consequence: "Instant confirmation depends on up-to-date availability and preventing double bookings.",
    impact: { question: "Should visitors send a request for staff to approve, or receive an instantly confirmed reservation?",
      first: "Lower relative complexity. A request form and staff notifications support manual approval.",
      second: "Higher relative complexity. The system needs an availability source, reservation management, and double-booking protection." },
  },
  {
    decisionId: "feature.auth_roles", cue: /\b(?:login|log-in|sign[ -]?in|authentication|staff accounts?)\b/i,
    excludes: /\b(?:no|without|exclude|remove)\s+(?:\w+\s+)?(?:login|log-in|sign[ -]?in|authentication|accounts?|roles?)\b|\b(?:roles?|permissions?|read[ -]only|admins?|different access|same access|only staff|only team)\b/i,
    possibilityA: "All signed-in users have the same access.", possibilityB: "Access differs by role.",
    differingChoice: "Shared access or role-based access", consequence: "Role-based access adds explicit permission checks and access tests.",
    impact: { question: "Should all signed-in users have the same access, or do different roles need different permissions?",
      first: "Lower relative complexity. One shared set of allowed actions applies to signed-in users.",
      second: "Higher relative complexity. Roles need a permission map, enforcement on each action, and tests for denied access." },
  },
  {
    decisionId: "scope.features", cue: /\b(?:online orders?|take orders?|accept orders?|order online|sell .{0,25} online)\b/i,
    excludes: /\b(?:no|without|exclude|remove|do not (?:add|include))\b.{0,25}\b(?:payments?|checkout|orders?|enquir\w*|transactions?)\b|\b(?:pay online|add checkout|only enquiry|enquiry only|manual orders?|card payments?)\b/i,
    possibilityA: "Send an enquiry for staff to follow up.", possibilityB: "Complete an order and payment at checkout.",
    differingChoice: "Enquiry or transactional checkout", consequence: "Checkout requires payment handling and a way to track order state.",
    impact: { question: "Should customers send an enquiry for staff to follow up, or complete payment during online checkout?",
      first: "Lower relative complexity. Send request details to staff for offline follow-up.",
      second: "Higher relative complexity. Integrate payments, handle failures, and make order status visible to staff." },
  },
  {
    decisionId: "scope.features", cue: /\b(?:content|menu|catalogue|listings?|page copy)\b.{0,25}\b(?:change|update|refresh)\w*\b|\b(?:regular|frequent|seasonal) (?:content|menu|catalogue) updates?\b/i,
    excludes: /\b(?:editable|CMS|fixed content|static (?:content|copy)|(?:staff|client|builder|we|you) (?:can|must|will) (?:edit|update)|no (?:CMS|admin|editing)|only the (?:builder|client) can)\b/i,
    possibilityA: "The builder publishes each content change.", possibilityB: "The client edits content in the website.",
    differingChoice: "Builder-managed or client-editable content", consequence: "Client editing adds an editing interface and publishing permissions.",
    impact: { question: "Should the builder publish content changes, or should the client be able to edit and publish directly?",
      first: "Lower relative complexity. The builder handles updates through the existing publishing workflow.",
      second: "Higher relative complexity. Set up content editing, publishing permissions, and a way to validate changes." },
  },
];

export function usesImpact(rule: string) {
  return rule === BASIC_RULE_VERSION || rule === HYBRID_RULE_VERSION;
}

export function reviewWitnesses(review: Pick<Review, "source" | "decisions" | "findings" | "mode" | "meta">): Witness[] {
  const { source, decisions, findings, mode, meta } = review;
  const enhanced = usesImpact(meta.ruleVersion);
  const base = deriveWitnesses(source, decisions, findings, enhanced ? "full" : mode, enhanced || meta.ruleVersion === RELEASE_RULE_VERSION);
  if (!enhanced) return base;
  const cards = new Map(base.filter(({ decisionId }) => {
    if (decisionId === "client.content" && findings.some(({ key, status }) => key === "client.content" && status === "Unclear")) return false;
    if (decisionId === "acceptance" && /\b(?:for acceptance|to approve the work|we approve (?:it|the work) if)\b/i.test(source)) return false;
    if (decisionId.startsWith("deadline:") && /\b(?:timing|schedule|delivery) (?:is )?(?:fine|open|flexible)|vague timing is fine\b/i.test(source)) return false;
    return true;
  }).map((card) => [card.decisionId, card]));
  const page = cards.get("scope.pages_or_screens");
  if (page) cards.set(page.decisionId, { ...page, impact: {
    question: "Should visitors complete this workflow on one page or screen, or move between separate views?",
    first: "Lower relative complexity. Keep one layout and use sections or inline controls.",
    second: "Higher relative complexity. Design and test multiple layouts and the navigation between them.",
  } });

  for (const { cue, excludes, ...template } of templates) {
    const decision = decisions.find(({ id }) => id === template.decisionId);
    if (!decision || decision.status === "Confirmed" || decision.applicability !== "applicable" || excludes.test(source)
      || cards.get(decision.id)?.impact) continue;
    const anchor = findings.find((finding) => finding.status === "Confirmed" && finding.modality !== "excluded"
      && "spans" in finding.provenance && cue.test(finding.value));
    if (!anchor || !("spans" in anchor.provenance)) continue;
    cards.set(decision.id, { ...template, context: anchor.provenance.spans[0] });
  }
  return [...cards.values()].sort((a, b) => Number(Boolean(b.impact)) - Number(Boolean(a.impact))).slice(0, 8);
}

export function reviewQuestions(review: Pick<Review, "decisions" | "meta" | "witnesses"> & Partial<Pick<Review, "findings">>, edits: Readonly<Record<string, string>> = {}) {
  const enhanced = usesImpact(review.meta.ruleVersion);
  const specific = new Map(review.witnesses.flatMap((witness) => witness.impact ? [[witness.decisionId, witness.impact.question] as const] : []));
  const downstream = enhanced && review.findings ? dependencyImpact(buildDependencyGraph({ ...review, findings: review.findings })) : undefined;
  return planQuestions(review.decisions, "greedy", edits, enhanced ? specific : undefined, downstream);
}
