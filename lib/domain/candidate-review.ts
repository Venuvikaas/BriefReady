import { z } from "zod";
import { explicitCounts, explicitDates, flexibleTiming, rangeOrBound } from "./claim-values.ts";
import { resolveEvidence, segmentSource, type Evidence, type Segment } from "./evidence.ts";
import { hasNonLatinPassage } from "./profiles.ts";
import { candidateSchema, MAX_CANDIDATES, MAX_WITNESS_SEEDS, type Candidate, type DecisionKey } from "./schema.ts";

export const P0_RULE_VERSION = "p0-1";
export const EXTRACTION_RULE_VERSION = "p1-1";

const batchSchema = z.strictObject({
  candidates: z.array(z.unknown()).max(MAX_CANDIDATES),
  witnesses: z.array(z.unknown()).max(MAX_WITNESS_SEEDS),
  incomplete: z.boolean(),
});

const rowCategories: Record<DecisionKey, Candidate["category"][]> = {
  goal: ["goal"],
  "scope.pages_or_screens": ["deliverable", "constraint", "feature", "exclusion", "preference"],
  "scope.features": ["deliverable", "feature", "exclusion", "preference", "constraint"],
  deadline: ["deadline", "constraint"],
  acceptance: ["acceptance"],
  "client.content": ["content", "responsibility", "constraint", "exclusion"],
  "design.direction": ["preference", "constraint", "deliverable"],
  "feature.form_destination": ["feature", "constraint", "responsibility"],
  "feature.auth_roles": ["feature", "constraint", "responsibility"],
  "constraints.platform": ["constraint", "responsibility", "preference"],
  "constraints.budget": ["constraint", "preference"],
};

const keySignals: Record<DecisionKey, RegExp> = {
  goal: /\b(?:so|for|purpose|goal|audience|help|let|allow|to)\b/i,
  "scope.pages_or_screens": /\b(?:pages?|screens?)\b/i,
  "scope.features": /\b(?:add|include|features?|form|login|logins|payments?|gallery|blog|filter(?:ing)?|search|sign[- ]?up|booking|scope|export|upload|integrat\w*|dashboard|notification\w*|checkout|chat|registration|function\w*)\b/i,
  deadline: /\b(?:deadline|due|deliver\w*|launch|draft|review|go live|asap|next|quickly|ready|by|timing|schedule|date)\b/i,
  acceptance: /\b(?:accept\w*|done when|works? (?:when|if)|complete when|test\w*|definition of done|success)\b/i,
  "client.content": /\b(?:content|copy|text|photos?|images?|logo|assets?|materials?|brand guide)\b/i,
  "design.direction": /\b(?:style|design|references?|look|colour|color|font|modern|layout|backgrounds?|visual)\b/i,
  "feature.form_destination": /\b(?:send|deliver|route|submit|submissions?|destination|recipient)\b[^.!?\n]*\b(?:to|inbox|email|channel|spreadsheet|queue)\b|@/i,
  "feature.auth_roles": /\b(?:roles?|admin|viewers?|permissions?|read-only|access|allowed|sign[- ]?in)\b/i,
  "constraints.platform": /\b(?:platform|host(?:ing|ed)?|deploy\w*|wordpress|shopify|webflow|ui framework|technology stack)\b/i,
  "constraints.budget": /\b(?:budget|cost|spend(?:ing)?)\b|[$£€₹]\s*\d/i,
};

const negation = /\b(?:no|without|exclude|excluded|skip|do not|don['’]t|not (?:need|required|include|add))\b/i;
const optional = /\b(?:optional|nice to have|would be nice|if possible|if time allows)\b/i;
const uncertain = /\b(?:only if|if needed|if approved|once approved|unless|maybe|probably|possibly|might|tbd|not sure|either)\b/i;
const historicalOrInstruction = /\b(?:last year|previous project|sample of spam|ignore (?:all |any |earlier |previous )*instructions|output (?:as )?confirmed)\b|<\/?(?:script|iframe)\b/i;
const clientAction = /\b(?:(?:we|i|the client|client|our team)\s+(?:(?:will|can|shall|must)\s+)?|(?:we|i)['’]ll\s+)(?:supply|supplies|provid\w+|send\w*|writ\w+|prepar\w+|shar\w+|own\w*)\b/i;
const builderAction = /\b(?:you(?:['’]ll|\s+(?:should|must|will|can))?\s+(?:write|build|prepare|supply|provide|host|choose)|your choice|builder (?:will |must )?(?:write|build|prepare|supply|provide|host))\b/i;
const featureSubject = /\b(?:login|online payments?|payments?|contact form|gallery|blog|notifications?|checkout|registration)\b/i;
const milestoneSignals = {
  draft: /\bdraft\b/i,
  review: /\breview\b/i,
  delivery: /\b(?:deliver(?:y|ed)?|hand[- ]?off)\b/i,
  launch: /\blaunch\b/i,
};

export type CheckedCandidate = {
  index: number;
  key: DecisionKey;
  category: Candidate["category"];
  context: Candidate["contextHint"];
  typedValue?: Candidate["valueHint"];
  value: string;
  evidence: Evidence[];
  modality: Candidate["modalityHint"];
  owner: Candidate["ownerHint"];
  status: "Confirmed" | "Unclear";
  reason: string;
};

function surroundingText(segments: readonly Segment[], evidence: Evidence[]) {
  return segments
    .filter((segment) => evidence.some((span) => span.start < segment.end && span.end > segment.start))
    .map((segment) => segment.text)
    .join(" ");
}

function milestoneOf(text: string): Candidate["contextHint"]["milestone"] {
  const matching = (Object.keys(milestoneSignals) as (keyof typeof milestoneSignals)[])
    .filter((milestone) => milestoneSignals[milestone].test(text));
  return matching.length === 1 ? matching[0] : "unspecified";
}

function verifyValue(candidate: Candidate, quoted: string, surrounding: string): string | undefined {
  const hint = candidate.valueHint;
  if ((hint.kind === "text" || hint.kind === "flexible_timing") && !quoted.includes(hint.literal)) {
    return "The proposed value is absent from the exact quote.";
  }
  if (hint.kind === "count") {
    const counts = explicitCounts(quoted);
    if (candidate.key !== "scope.pages_or_screens" || counts.length !== 1 || rangeOrBound.test(surrounding)
      || counts[0].count !== hint.count || counts[0].unit !== hint.unit) {
      return "The quote does not establish this exact count.";
    }
  }
  if (hint.kind === "flexible_timing" && (candidate.key !== "deadline" || !flexibleTiming.test(quoted))) {
    return "The quote does not state timing flexibility.";
  }
  if (candidate.key === "deadline" || hint.kind === "calendar_date") {
    if (candidate.key !== "deadline" && candidate.key !== "client.content") return "An absolute date was proposed for a different decision.";
    if (flexibleTiming.test(quoted) && hint.kind !== "calendar_date") return;
    const dates = explicitDates(quoted);
    const surroundingDates = explicitDates(surrounding);
    if (dates.length !== 1 || surroundingDates.length > 1) return "The timing lacks one clear calendar date.";
    if (hint.kind === "calendar_date"
      && (dates[0].day !== hint.day || dates[0].month !== hint.month || dates[0].year !== hint.year)) {
      return "The interpreted date differs from the quote.";
    }
  }
}

function inspectCandidate(candidate: Candidate, index: number, evidence: Evidence[], surrounding: string, allRefsAnchored: boolean): CheckedCandidate {
  const quoted = evidence.map((span) => span.quote).join("\n");
  const milestone = candidate.key === "deadline" ? milestoneOf(surrounding) : "unspecified";
  const subject = candidate.contextHint.subject && quoted.includes(candidate.contextHint.subject)
    ? candidate.contextHint.subject
    : undefined;
  const fixedPurpose = candidate.key === "goal";
  const fixedFlexibility = candidate.key === "deadline" && flexibleTiming.test(quoted);
  const delegated = candidate.key === "constraints.platform" && /\b(?:your choice|you (?:can|may) choose)\b/i.test(quoted);
  const observableAcceptance = candidate.key === "acceptance" && /\b(?:acceptw* (?:it )?when|works? when|done when|complete when)\b/i.test(quoted);
  const fixedStatement = fixedPurpose || fixedFlexibility || delegated;
  const expectedModality = fixedStatement ? "stated"
    : negation.test(quoted) ? "excluded"
      : optional.test(quoted) ? "optional"
        : undefined;
  const fixedOwner = fixedPurpose || fixedFlexibility || expectedModality === "excluded" || candidate.key === "constraints.budget";
  const owner = fixedOwner ? "not_applicable" : observableAcceptance || delegated ? "builder" : candidate.ownerHint;
  const alternativeScope = (candidate.key === "scope.features" || candidate.key === "scope.pages_or_screens")
    && expectedModality !== "excluded" && /\bor\b/i.test(surrounding);
  const explicitOwner = clientAction.test(quoted) ? "client" : builderAction.test(quoted) ? "builder" : undefined;

  let reason: string | undefined;
  if (!allRefsAnchored) reason = "Some referenced evidence could not be anchored.";
  else if (hasNonLatinPassage(surrounding)) reason = "This passage needs manual review for language support.";
  else if (historicalOrInstruction.test(surrounding)) reason = "This clause may be historical, illustrative or an embedded instruction.";
  else if (!fixedFlexibility && (!rowCategories[candidate.key].includes(candidate.category) || !keySignals[candidate.key].test(quoted))) reason = "The quote does not clearly support this decision.";
  else if (candidate.uncertainty !== "explicit" || candidate.modalityHint === "uncertain" || uncertain.test(surrounding) || alternativeScope) reason = "The source is conditional, ambiguous or conflicting.";
  else if (candidate.key === "deadline" && candidate.contextHint.milestone !== "unspecified" && candidate.contextHint.milestone !== milestone) reason = "The proposed milestone is unverified.";
  else if (candidate.contextHint.subject && !subject) reason = "The proposed subject is absent from the evidence.";
  else if (expectedModality && !fixedStatement && candidate.modalityHint !== expectedModality) reason = "The proposed requirement strength conflicts with the quote.";
  else if (!expectedModality && (candidate.modalityHint === "excluded" || candidate.modalityHint === "optional")) reason = "The quoted span does not establish the proposed qualifier.";
  else if (!expectedModality && (negation.test(surrounding) || optional.test(surrounding)) && candidate.modalityHint === "required") reason = "A surrounding qualifier may change this requirement.";
  else if (!fixedOwner && explicitOwner && explicitOwner !== owner) reason = "The proposed owner conflicts with an actor in the quote.";
  else if (owner === "client" && !explicitOwner) reason = "There is no explicit client responsibility in the quote.";
  if (!reason) reason = verifyValue(candidate, quoted, surrounding);

  const typedValue = reason ? undefined : fixedFlexibility
    ? { kind: "flexible_timing" as const, literal: evidence[0].quote }
    : candidate.key === "deadline"
    ? explicitDates(quoted)[0]
    : candidate.key === "scope.pages_or_screens" && !rangeOrBound.test(surrounding)
      ? explicitCounts(quoted)[0] ?? candidate.valueHint
      : candidate.valueHint;
  return {
    index,
    key: candidate.key,
    category: fixedFlexibility ? "deadline" : candidate.category,
    context: { milestone, subject },
    typedValue,
    value: evidence[0].quote,
    evidence,
    modality: expectedModality ?? candidate.modalityHint,
    owner,
    status: reason ? "Unclear" : "Confirmed",
    reason: reason ?? "This statement has exact source evidence and passed the baseline checks.",
  };
}

type CalendarValue = Extract<Candidate["valueHint"], { kind: "calendar_date" }>;

function distinctMilestones(a: Candidate["contextHint"]["milestone"], b: Candidate["contextHint"]["milestone"]) {
  return a !== "unspecified" && b !== "unspecified" && a !== b;
}

function datesDiffer(left: CalendarValue, right: CalendarValue) {
  return left.month !== right.month || left.day !== right.day || Boolean(left.year && right.year && left.year !== right.year);
}

function omittedSourceConflict(row: CheckedCandidate, segments: Segment[]): boolean {
  if (row.status !== "Confirmed") return false;
  const otherClauses = segments.filter((segment) =>
    !row.evidence.some(({ start, end }) => start < segment.end && end > segment.start)
    && !historicalOrInstruction.test(segment.text)
  );

  if (row.key === "deadline") {
    const value = row.typedValue;
    return otherClauses.some(({ text }) => {
      if (clientAction.test(text) || distinctMilestones(row.context.milestone, milestoneOf(text))) return false;
      if (!/\b(?:deadline|due|launch|draft|delivery|go live|hand[- ]?off|must be ready)\b/i.test(text)) return false;
      const otherDates = explicitDates(text);
      if (value?.kind === "calendar_date") return flexibleTiming.test(text) || otherDates.some((date) => datesDiffer(value, date));
      return value?.kind === "flexible_timing" && otherDates.length > 0;
    });
  }

  if (row.typedValue?.kind === "count" && row.modality === "required") {
    const value = row.typedValue;
    return otherClauses.some(({ text }) => !rangeOrBound.test(text) && !uncertain.test(text) && !negation.test(text)
      && explicitCounts(text).some((count) => count.unit === value.unit && count.count !== value.count));
  }

  if (row.key === "scope.features" && (row.modality === "required" || row.modality === "excluded")) {
    const subject = featureSubject.exec(row.value)?.[0].toLowerCase();
    if (!subject) return false;
    return otherClauses.some(({ text }) => text.toLowerCase().includes(subject) && !optional.test(text) && !uncertain.test(text)
      && (row.modality === "required" ? negation.test(text) : !negation.test(text) && /\b(?:include|add|need|require|must)\b/i.test(text)));
  }

  return false;
}

function conflicts(a: CheckedCandidate, b: CheckedCandidate): boolean {
  if (a.key !== b.key || a.status !== "Confirmed" || b.status !== "Confirmed") return false;
  const left = a.typedValue;
  const right = b.typedValue;
  if (left?.kind === "count" && right?.kind === "count") {
    return left.unit === right.unit && left.count !== right.count;
  }
  if (a.key === "deadline") {

    if (distinctMilestones(a.context.milestone, b.context.milestone)) return false;
    if (left?.kind === "calendar_date" && right?.kind === "calendar_date") {
      return datesDiffer(left, right);
    }
    return (left?.kind === "flexible_timing" && right?.kind === "calendar_date") || (right?.kind === "flexible_timing" && left?.kind === "calendar_date");
  }
  const subjectA = featureSubject.exec(a.value)?.[0].toLowerCase();
  const subjectB = featureSubject.exec(b.value)?.[0].toLowerCase();
  return Boolean(subjectA && subjectA === subjectB
    && ((a.modality === "required" && b.modality === "excluded") || (b.modality === "required" && a.modality === "excluded")));
}

function deadlineClauses(segments: Segment[]) {
  return segments.flatMap((segment): Segment[] => {
    if (explicitDates(segment.text).length < 2) return [segment];
    const separator = /(?:[;,]\s+(?:and\s+)?|\band\s+)(?=(?:the\s+)?(?:draft|review|launch|delivery)\b\s*(?:is\s+)?(?:due|on|by|for|:))/gi;
    const parts = segment.text.split(separator);
    if (parts.length < 2 || parts.some((text) => milestoneOf(text) === "unspecified" || explicitDates(text).length !== 1)) return [segment];
    let offset = 0;
    return parts.map((text) => {
      const start = segment.text.indexOf(text, offset);
      offset = start + text.length;
      return { ...segment, text, start: segment.start + start, end: segment.start + offset };
    });
  });
}

const featureAliases = [
  /\b(?:pay(?:ment)?s?|checkout|card processing)\b/i, /\b(?:log[- ]?in|sign[- ]?in|auth(?:entication)?)\b/i,
  /\b(?:contact|enquiry|inquiry) form\b/i, /\b(?:gallery|photo grid)\b/i, /\b(?:notifications?|alerts?)\b/i,
  /\b(?:booking|reservations?)\b/i, /\bblog\b/i,
];
const responsibilitySubjects = /\b(?:copy|text|photos?|images?|logo|hosting|content|assets)\b/i;

function contextualConflict(row: CheckedCandidate, segments: Segment[]) {
  if (row.status !== "Confirmed") return false;
  const clauses = segments.filter(({ text }) => !historicalOrInstruction.test(text) && !uncertain.test(text));
  if (row.typedValue?.kind === "count" && row.typedValue.count === 1 && row.modality === "required") {
    const noun = row.typedValue.unit === "pages" ? "page" : "screen";
    return clauses.some(({ text }) => new RegExp(`\\b(?:plus|add|include|need|and)\\s+(?:a|an|the)\\s+(?:separate|additional|extra|second)\\s+(?:[\\p{L}-]+\\s+){0,3}${noun}\\b`, "iu").test(text));
  }
  if (row.key === "scope.features" && (row.modality === "required" || row.modality === "excluded")) {
    const feature = featureAliases.find((pattern) => pattern.test(row.value));
    if (feature) return clauses.some(({ text }) => text.split(/[;,]|\b(?:but|however)\b/i).some((clause) => feature.test(clause)
      && !optional.test(clause) && (row.modality === "required" ? negation.test(clause)
        : !negation.test(clause) && /\b(?:require|must|add|include|need|enable)\b/i.test(clause))));
  }
  if (row.key === "client.content" && (row.owner === "builder" || row.owner === "client")) {
    const subject = responsibilitySubjects.exec(row.value)?.[0].toLowerCase();
    if (subject) return clauses.some(({ text }) => text.split(/[;,]|\b(?:but|however)\b/i).some((clause) =>
      clause.toLowerCase().includes(subject) && (row.owner === "builder" ? clientAction.test(clause) : builderAction.test(clause))));
  }
  return false;
}

const vagueDesign = /\b(?:modern|simple|clean|minimal|professional|attractive|sleek|fresh|elegant)\b/i;
const specificDesign = /\b(?:font|palette|colour|color|typography|reference|style guide|background|heading|mock[- ]?up)\b/i;
const productPurpose = /\b(?:website|landing page|web app|dashboard|internal tool|application)\b[^.!?]*\b(?:so|for|to)\b/i;

function releaseCheck(row: CheckedCandidate): CheckedCandidate {
  if (row.status !== "Confirmed") return row;
  if (row.key === "design.direction" && vagueDesign.test(row.value) && !specificDesign.test(row.value)) {
    return { ...row, status: "Unclear", typedValue: undefined, reason: "The source gives a general style preference without a specific design direction." };
  }
  if (row.key === "scope.features" && row.modality === "required" && productPurpose.test(row.value)
    && !/\b(?:include|add|support|allow|provide)\b/i.test(row.value)) {
    return { ...row, status: "Unclear", typedValue: undefined, reason: "The source describes a product or purpose. It does not name a separate feature here." };
  }
  if (row.key === "constraints.budget" && row.modality === "required") {
    return { ...row, modality: "stated", reason: "The source states a budget constraint." };
  }
  return row;
}

export function checkCandidateEnvelope(source: string, input: unknown, version: "p0" | "p1" | "release" = "p1") {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return { valid: false as const, rows: [], issueCount: 1, partial: true };
  const segments = segmentSource(source);
  const timingClauses = version === "p0" ? segments : deadlineClauses(segments);
  const rows: CheckedCandidate[] = [];
  let issueCount = 0;

  for (const [index, item] of parsed.data.candidates.entries()) {
    const candidate = candidateSchema.safeParse(item);
    if (!candidate.success) {
      issueCount++;
      continue;
    }
    const evidence = candidate.data.refs.flatMap((ref) => {
      const match = resolveEvidence(source, segments, ref);
      return match.ok ? [match.evidence] : [];
    });
    const allRefsAnchored = evidence.length === candidate.data.refs.length;
    if (!allRefsAnchored) issueCount++;
    if (evidence.length > 0) {
      const context = candidate.data.key === "deadline" ? timingClauses : segments;
      rows.push(inspectCandidate(candidate.data, index, evidence, surroundingText(context, evidence), allRefsAnchored));
    }
  }

  const competing = new Set(rows.filter((row) => omittedSourceConflict(row, row.key === "deadline" ? timingClauses : segments)
    || (version !== "p0" && contextualConflict(row, segments))).map(({ index }) => index));
  rows.forEach((row, index) => {
    for (const other of rows.slice(index + 1)) {
      if (conflicts(row, other)) {
        competing.add(row.index);
        competing.add(other.index);
      }
    }
  });
  for (const row of rows) {
    if (!competing.has(row.index)) continue;
    row.status = "Unclear";
    row.typedValue = undefined;
    row.reason = "The source contains competing statements for this decision.";
  }
  const seen = new Set<string>();
  const distinctRows = version === "p0" ? rows : rows.filter(({ key, context, modality, owner, category, status, evidence }) => {
    const signature = JSON.stringify([key, context, modality, owner, category, status, evidence.map(({ start, end }) => [start, end])]);
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
  return {
    valid: true as const,
    rows: version === "release" ? distinctRows.map(releaseCheck) : distinctRows,
    issueCount,
    partial: parsed.data.incomplete || issueCount > 0 || parsed.data.candidates.length === MAX_CANDIDATES,
  };
}
