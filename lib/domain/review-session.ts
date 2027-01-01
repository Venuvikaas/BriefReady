import { explicitCounts, explicitDates, flexibleTiming, rangeOrBound } from "./claim-values";
import { deriveDecisions } from "./decisions";
import { segmentSource, type Evidence } from "./evidence";
import { planQuestions } from "./question-coverage";
import { reviewSchema, type Decision, type Finding, type Review } from "./review";
import { RELEASE_RULE_VERSION, type DecisionKey, type Profile } from "./schema";
import { deriveWitnesses } from "./witnesses";

export type FindingFields = Pick<Finding, "key" | "context" | "category" | "modality" | "owner">;
type ArchivedFinding = { finding: Finding; reason: "edited" | "removed" | "superseded" };

export type ReviewSession = {
  original: Review;
  profile: Profile;
  findings: Finding[];
  history: ArchivedFinding[];
  ignoredDecisions: string[];
  questionEdits: Record<string, string>;
  dirty: boolean;
};

type Action =
  | { type: "install"; review: Review }
  | { type: "clear" }
  | { type: "profile"; profile: Profile }
  | { type: "ignore"; id: string }
  | { type: "question"; id: string; text: string }
  | { type: "remove"; id: string }
  | { type: "save"; replaces?: string; finding: Finding }
  | { type: "answer"; finding: Finding };

const categories: Record<DecisionKey, Finding["category"]> = {
  goal: "goal", "scope.pages_or_screens": "deliverable", "scope.features": "feature",
  deadline: "deadline", acceptance: "acceptance", "client.content": "content", "design.direction": "preference",
  "feature.form_destination": "responsibility", "feature.auth_roles": "feature",
  "constraints.platform": "constraint", "constraints.budget": "constraint",
};

export function fieldsForDecision(decision: Pick<Decision, "key" | "context">): FindingFields {
  const category = categories[decision.key];
  const client = decision.key === "client.content";
  const builder = ["deliverable", "feature", "acceptance", "responsibility"].includes(category);
  return { key: decision.key, context: decision.context, category,
    modality: client || builder ? "required" : "stated", owner: client ? "client" : builder ? "builder" : "not_applicable" };
}

export const decisionId = (key: DecisionKey, context: Finding["context"]) => key === "deadline" ? `${key}:${context.milestone}` : key;

export function startSession(original: Review): ReviewSession {
  return { original, profile: original.profile, findings: original.findings, history: [], ignoredDecisions: [], questionEdits: {}, dirty: false };
}

export function projectReview(session: ReviewSession): Review {
  const { original, findings, profile, ignoredDecisions, questionEdits } = session;
  const decisions = deriveDecisions(profile, findings, original.mode).map((decision): Decision => {
    if (ignoredDecisions.includes(decision.id)) {
      return { ...decision, applicability: "not_applicable", reason: "Marked not applicable in this review." };
    }
    if (profile !== original.profile && decision.findingIds.length === 0 && !original.decisions.some(({ id }) => id === decision.id)) {
      return { ...decision, reason: "Not established in the prior review." };
    }
    return decision;
  });
  const plan = planQuestions(decisions, "greedy", questionEdits);
  const questions = [...plan.selected.map(({ question }) => question), ...plan.remaining];
  const witnesses = deriveWitnesses(original.source, decisions, findings, original.mode, original.meta.ruleVersion === RELEASE_RULE_VERSION);
  return { ...original, profile, findings, decisions, questions, witnesses };
}

function pruneQuestionEdits(session: ReviewSession) {
  if (!Object.keys(session.questionEdits).length) return session;
  const current = new Set(projectReview(session).questions.map(({ id }) => id));
  return { ...session, questionEdits: Object.fromEntries(Object.entries(session.questionEdits).filter(([id]) => current.has(id))) };
}

export function reduceSession(session: ReviewSession | null, action: Action): ReviewSession | null {
  if (action.type === "clear") return null;
  if (action.type === "install") return startSession(action.review);
  if (!session) return null;
  switch (action.type) {
    case "profile":
      return action.profile === session.profile ? session : pruneQuestionEdits({ ...session, profile: action.profile, dirty: true });
    case "ignore": {
      if (!projectReview(session).decisions.some(({ id }) => id === action.id)) return session;
      const ignoredDecisions = session.ignoredDecisions.includes(action.id)
        ? session.ignoredDecisions.filter((id) => id !== action.id) : [...session.ignoredDecisions, action.id];
      return pruneQuestionEdits({ ...session, ignoredDecisions, dirty: true });
    }
    case "question": {
      if (!projectReview(session).questions.some(({ id }) => id === action.id)) return session;
      const text = action.text.trim();
      if (text.length > 300) return session;
      const questionEdits = { ...session.questionEdits };
      if (text) questionEdits[action.id] = text;
      else delete questionEdits[action.id];
      return { ...session, questionEdits, dirty: true };
    }
    case "save":
      return updateFindings(session, action.finding, action.replaces ? [action.replaces] : [], "edited");
    case "remove":
      return updateFindings(session, undefined, [action.id], "removed");
    case "answer": {
      const { provenance } = action.finding;
      if (provenance.kind !== "client_attested") return session;
      const decision = projectReview(session).decisions.find(({ id }) => id === decisionId(action.finding.key, action.finding.context));
      if (!decision || decision.applicability === "not_applicable"
        || provenance.supersedes.some((id) => !decision.findingIds.includes(id))) return session;
      return updateFindings(session, action.finding, provenance.supersedes, "superseded");
    }
  }
}

function updateFindings(session: ReviewSession, next: Finding | undefined, affected: string[], reason: ArchivedFinding["reason"]) {
  const previous = session.findings.filter(({ id }) => affected.includes(id));
  if (previous.length !== affected.length || (!next && !previous.length)) return session;
  if (next && (next.provenance.kind === "machine_source" || next.reviewState !== "reviewed"
    || session.findings.some(({ id }) => id === next.id))) return session;
  const findings = session.findings.filter(({ id }) => !affected.includes(id));
  if (next && findings.length >= 60) return session;
  if (next) findings.push(next);
  const history = [...session.history, ...previous.filter(({ provenance }) => provenance.kind !== "user_draft")
    .map((finding) => ({ finding, reason }))];
  const updated = pruneQuestionEdits({ ...session, findings, history, dirty: true });
  return reviewSchema.safeParse(projectReview(updated)).success ? updated : session;
}

const vague = /\b(?:probably|maybe|perhaps|possibly|tentative|not sure|tbd|asap|soon|whenever possible|might|could|would be nice|if possible)\b/i;
const excluded = /\b(?:no|without|exclude|skip|do not|don['’]t|not (?:need|required|include|add))\b/i;
const optional = /\b(?:optional|nice to have|would be nice|if possible|if time allows)\b/i;

function scopeModality(key: DecisionKey, text: string) {
  if (key === "scope.features" || key === "scope.pages_or_screens") {
    if (excluded.test(text) && /\b(?:add|include|need|required|must)\b.*[;,]/i.test(text)) return "uncertain";
    if (excluded.test(text)) return "excluded";
    if (optional.test(text)) return "optional";
  }
}

function typedFromText(key: DecisionKey, text: string): Finding["typedValue"] {
  if (key === "deadline") {
    const dates = explicitDates(text);
    if (dates.length === 1 && !flexibleTiming.test(text)) return dates[0];
    if (dates.length === 0 && flexibleTiming.test(text)) return { kind: "flexible_timing", literal: text };
  }
  if (key === "scope.pages_or_screens" && !rangeOrBound.test(text)) {
    const counts = explicitCounts(text);
    if (counts.length === 1) return counts[0];
  }
}

export function makeManualFinding(source: string, fields: FindingFields, text: string, evidence?: Evidence): Finding | string {
  if (evidence && (evidence.start < 0 || evidence.end <= evidence.start || evidence.end > source.length
    || source.slice(evidence.start, evidence.end) !== evidence.quote)) return "Choose an exact span from the original request.";
  const value = evidence ? evidence.quote : text.trim();
  if (value.trim().length === 0 || value.length > 1_000) return "Enter a note or select an exact quote up to 1,000 characters.";
  const typedValue = evidence ? typedFromText(fields.key, value) : undefined;
  const surrounding = evidence ? segmentSource(source).filter(({ start, end }) => start < evidence.end && end > evidence.start)
    .map(({ text }) => text).join("") : value;
  const sourceModality = scopeModality(fields.key, surrounding);
  const confirmed = evidence && fields.modality !== "uncertain" && (!sourceModality || sourceModality === fields.modality)
    && (!vague.test(value) || fields.modality === "optional") && (fields.key !== "deadline" || typedValue !== undefined);
  return {
    ...fields, id: crypto.randomUUID(), value, typedValue, status: confirmed ? "Confirmed" : "Unclear", reviewState: "reviewed",
    provenance: evidence ? { kind: "user_source", spans: [evidence], acknowledged: true } : { kind: "user_draft", note: value },
    reason: confirmed ? "You selected and acknowledged this source quote."
      : evidence ? "You selected this source quote. Its interpretation remains open." : "Your draft needs source evidence or an attested answer.",
  };
}

export function makeAttestedFinding(decision: Decision, input: {
  answer: string; attested: boolean; settles: boolean; replace: boolean;
}): Finding | string {
  const value = input.answer.trim();
  if (!input.attested || value.length < 3 || value.length > 1_000) return "Enter the client's answer and acknowledge its provenance.";
  if (input.replace && !input.settles) return "Only a complete answer can supersede prior findings.";
  const fields = fieldsForDecision(decision);
  const modality = scopeModality(fields.key, value) ?? fields.modality;
  const typedValue = typedFromText(fields.key, value);
  const hasTiming = fields.key !== "deadline" || typedValue !== undefined;
  const hasCoverage = fields.key !== "scope.pages_or_screens" || typedValue?.kind === "count"
    || (!rangeOrBound.test(value) && /\b(?:only|complete list|nothing else|all (?:pages|screens))\b/i.test(value));
  const hasOwnershipAndTiming = fields.key !== "client.content" || /\bno (?:content|copy|photos)\b/i.test(value)
    || (/\b(?:we|client|you|builder|team|i)\b/i.test(value) && /\b(?:by|ready|available|already|today|tomorrow|before)\b/i.test(value));
  const substantive = value.split(/\s+/).length >= 2 && !vague.test(value)
    && !/^\b(?:yes|no|modern|simple|clean|works well|anything is fine|no idea)[.!]?\s*$/i.test(value);
  const deferredReplacement = input.settles && !input.replace && decision.findingIds.length > 0;
  const confirmed = substantive && hasTiming && modality !== "uncertain" && !deferredReplacement;
  const settlesDecision = confirmed && input.settles && hasCoverage && hasOwnershipAndTiming;
  if (input.replace && !settlesDecision) return "This answer is still open. Save it without replacing prior findings.";
  return {
    ...fields, value, typedValue, modality, id: crypto.randomUUID(), status: confirmed ? "Confirmed" : "Unclear", reviewState: "reviewed",
    reason: settlesDecision ? "You attested the client's answer and marked the decision settled."
      : confirmed ? "You attested this detail. The decision remains open." : "The attested answer leaves this decision open.",
    provenance: { kind: "client_attested", answer: value, attested: true, settlesDecision,
      supersedes: input.replace ? decision.findingIds : [] },
  };
}
