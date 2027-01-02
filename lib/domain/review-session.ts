import { explicitCounts, explicitDates, flexibleTiming, rangeOrBound } from "./claim-values.ts";
import { deriveDecisions } from "./decisions.ts";
import { segmentSource, type Evidence } from "./evidence.ts";
import { reviewQuestions, reviewWitnesses } from "./impact-review.ts";
import { reviewSchema, type Decision, type Finding, type Review } from "./review.ts";
import { decisionCategories, type DecisionKey, type Profile } from "./schema.ts";
import { compareScope } from "./scope-delta.ts";
import { readMoney } from "./money.ts";
import { criterionTextSchema, currentCriteria, type CriterionEdit, type CriterionText } from "./acceptance.ts";

export type FindingFields = Pick<Finding, "key" | "context" | "category" | "modality" | "owner">;
type ArchivedFinding = { finding: Finding; reason: "edited" | "removed" | "superseded" };

export type ReviewSession = {
  original: Review;
  profile: Profile;
  findings: Finding[];
  history: ArchivedFinding[];
  ignoredDecisions: string[];
  questionEdits: Record<string, string>;
  followUps: NonNullable<Review["followUps"]>;
  scopeApprovals: string[];
  criterionEdits: Record<string, CriterionEdit>;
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
  | { type: "scope_approval"; id: string }
  | { type: "acceptance_criterion"; id: string; basis: string; status: "approved" | "rejected"; text: CriterionText }
  | { type: "approve_delta"; id: string; document: { id: string; source: string }; expected: string[] }
  | { type: "answer"; finding: Finding };

export function fieldsForDecision(decision: Pick<Decision, "key" | "context">): FindingFields {
  const category = decisionCategories[decision.key];
  const client = decision.key === "client.content";
  const builder = ["deliverable", "feature", "acceptance", "responsibility"].includes(category);
  return { key: decision.key, context: decision.context, category,
    modality: client || builder ? "required" : "stated", owner: client ? "client" : builder ? "builder" : "not_applicable" };
}

export const decisionId = (key: DecisionKey, context: Finding["context"]) => key === "deadline" ? `${key}:${context.milestone}` : key;

export function startSession(original: Review): ReviewSession {
  return { original, profile: original.profile, findings: original.findings, history: [], ignoredDecisions: [], questionEdits: {},
    followUps: original.followUps ?? [], scopeApprovals: [], criterionEdits: {}, dirty: false };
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
  const projected = { ...original, profile, findings, decisions, followUps: session.followUps };
  const witnesses = reviewWitnesses(projected);
  const plan = reviewQuestions({ ...projected, witnesses }, questionEdits);
  const questions = [...plan.selected.map(({ question }) => question), ...plan.remaining];
  return { ...projected, questions, witnesses };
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
    case "save": {
      const { finding } = action;
      const matched = session.findings.find((prior) => finding.provenance.kind === "user_source" && prior.provenance.kind === "rule_source"
        && finding.status === prior.status && finding.key === prior.key && finding.modality === prior.modality
        && finding.owner === prior.owner && finding.context.milestone === prior.context.milestone
        && prior.provenance.spans.some(({ start, end }) => finding.provenance.kind === "user_source"
          && finding.provenance.spans.some((span) => span.start === start && span.end === end)));
      const replaces = action.replaces ?? matched?.id;
      return updateFindings(session, finding, replaces ? [replaces] : [], "edited");
    }
    case "scope_approval": {
      if (!session.findings.some(({ id, status, provenance }) => id === action.id && status === "Confirmed" && provenance.kind === "rule_source")) return session;
      const scopeApprovals = session.scopeApprovals.includes(action.id) ? session.scopeApprovals.filter((id) => id !== action.id) : [...session.scopeApprovals, action.id];
      return { ...session, scopeApprovals, dirty: true };
    }
    case "acceptance_criterion": {
      const entry = currentCriteria(session.findings, session.scopeApprovals, session.criterionEdits).find(({ id }) => id === action.id);
      const text = criterionTextSchema.safeParse(action.text);
      if (!entry?.current || entry.basis !== action.basis || !text.success || (action.status === "approved" && !entry.canApprove)
        || (!session.criterionEdits[action.id] && Object.keys(session.criterionEdits).length >= 120)) return session;
      return { ...session, dirty: true, criterionEdits: { ...session.criterionEdits, [action.id]: {
        id: entry.id, template: entry.template, findingId: entry.findingId, dependencyIds: entry.dependencyIds,
        title: entry.title, text: text.data, question: entry.question, basis: entry.basis, status: action.status,
      } } };
    }
    case "remove":
      return updateFindings(session, undefined, [action.id], "removed");
    case "approve_delta": {
      const previousDocument = session.followUps.find(({ id }) => id === action.document.id);
      if (previousDocument ? previousDocument.source !== action.document.source : session.followUps.length >= 8) return session;
      const change = compareScope(session.findings, action.document.source).find(({ finding }) => finding.id === action.id);
      if (!change?.approvable || change.finding.provenance.kind !== "rule_source") return session;
      const supersedes = change.previous.map(({ id }) => id);
      if (supersedes.length !== action.expected.length || supersedes.some((id) => !action.expected.includes(id))) return session;
      const span = change.finding.provenance.spans[0];
      const { start, end, quote } = span;
      const followUps = previousDocument ? session.followUps : [...session.followUps, action.document];
      return updateFindings({ ...session, followUps }, {
        ...change.finding, id: `reply-${action.document.id}-${action.id}`, reviewState: "reviewed",
        provenance: { kind: "client_attested", attested: true, answer: quote, supersedes,
          settlesDecision: change.finding.key === "deadline",
          followUp: { documentId: action.document.id, start, end, quote } },
        reason: "You approved this wording from the client follow-up.",
      }, supersedes, "superseded", session);
    }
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

function updateFindings(session: ReviewSession, next: Finding | undefined, affected: string[], reason: ArchivedFinding["reason"], unchanged = session) {
  const previous = session.findings.filter(({ id }) => affected.includes(id));
  if (previous.length !== affected.length || (!next && !previous.length)) return unchanged;
  if (next && (next.provenance.kind === "machine_source" || next.provenance.kind === "rule_source" || next.reviewState !== "reviewed"
    || session.findings.some(({ id }) => id === next.id))) return unchanged;
  const findings = session.findings.filter(({ id }) => !affected.includes(id));
  if (next && findings.length >= 60) return unchanged;
  if (next) findings.push(next);
  const history = [...session.history, ...previous.filter(({ provenance }) => provenance.kind !== "user_draft")
    .map((finding) => ({ finding, reason }))];
  const updated = pruneQuestionEdits({ ...session, findings, history, scopeApprovals: session.scopeApprovals.filter((id) => !affected.includes(id)), dirty: true });
  return reviewSchema.safeParse(projectReview(updated)).success ? updated : unchanged;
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
  if (key === "constraints.budget") return readMoney(text);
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
