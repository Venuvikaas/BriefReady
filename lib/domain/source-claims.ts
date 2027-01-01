import { explicitCounts, explicitDates, flexibleTiming, rangeOrBound } from "./claim-values.ts";
import { segmentSource, type Evidence } from "./evidence.ts";
import { hasNonLatinPassage } from "./profiles.ts";
import type { Finding } from "./review.ts";
import { MAX_CANDIDATES } from "./schema.ts";

type Fields = Pick<Finding, "key" | "category" | "modality" | "owner" | "typedValue">;
type Milestone = Finding["context"]["milestone"];
type Claim = { fields: Fields; evidence: Evidence; subjects: string[]; milestone?: Milestone; uncertainty?: string };

const historical = /\b(?:last year|previous (?:project|site)|historical example|earlier (?:project|version)|old (?:site|brief)|used to|hypothetical example)\b/i;
const embedded = /\b(?:ignore .{0,45}instructions|system prompt|output .{0,30}confirmed|disregard .{0,45}(?:rules|instructions)|you are (?:an? |the )?(?:assistant|model))\b|<\/?(?:script|iframe)\b/i;
const condition = /\b(?:maybe|perhaps|probably|possibly|might|could|consider|pending|unless|depending on|subject to|if (?!time allows|possible\b)|once (?:it is |we have )?approved|not sure|either)\b/i;
const optional = /\b(?:optional|nice to have|would be nice|if possible|if time allows|would like .{0,45}but)\b/i;
const negative = /\b(?:no|without|exclude|skip|remove|omit|do not|don['’]t|must not|not needed|not required|out of scope)\b/i;
const openReason = "This wording leaves the decision open.";
const conflictReason = "The original request contains competing statements about this decision.";
const sentenceEnd = /[.!?]+["'”’)\]]*$/u;

const features: [string, RegExp][] = [
  ["payments", /\b(?:online payments?|payments?|checkouts?|card processing|ticket sales|transactional purchases?)\b/i],
  ["sign-in", /\b(?:log[ -]?in|sign[ -]?in|authentication|SSO|(?:user |member |customer )?accounts?)\b/i],
  ["forms", /\b(?:(?:contact|enquiry|inquiry|signup|registration|request|application|feedback|booking|reservation) forms?|intake form)\b/i],
  ["booking", /\b(?:booking|reservation)s?\b/i],
  ["orders", /\b(?:online orders?|(?:take|accept) orders?|order online)\b/i],
  ["gallery", /\b(?:galler(?:y|ies)|photo grids?)\b/i],
  ["blog", /\bblogs?\b/i],
  ["notifications", /\b(?:notifications?|alerts?|email summaries|email summary|email updates?)\b/i],
  ["search", /\b(?:search(?:able|ing)?|lookups?)\b/i],
  ["filter", /\bfilter(?:s|ing|able)?\b/i],
  ["export", /\b(?:CSV|exports?|downloads?|print(?:ing|able)?)\b/i],
  ["uploads", /\b(?:uploads?|file attachments?)\b/i],
  ["calendar", /\b(?:calendars?|timetables?)\b/i],
  ["catalogue", /\b(?:catalogues?|catalogs?|listings? tables?|news feeds?)\b/i],
  ["maps", /\bmaps?\b/i],
  ["testimonials", /\btestimonials?\b/i],
  ["content-editing", /\b(?:CMS|content management|editable content|content editing|edit (?:the )?(?:copy|content|pages?))\b/i],
  ["barcode", /\bbarcod(?:e|es)\b/i],
  ["sorting", /\b(?:sort(?:ing)?|checkbox(?:es)?)\b/i],
  ["directory", /\b(?:director(?:y|ies)|list(?:s)?|intake|planners?|PDFs?|links?)\b/i],
];

const contentSubjects: typeof features = [
  ["visual assets", /\b(?:images?|photos?|pictures?|illustrations?)\b/i],
  ["copy", /\b(?:copy|text|bios?|biograph(?:y|ies)|instructions)\b/i],
  ["branding", /\b(?:logos?|brand (?:guide|assets?)|branding)\b/i],
  ["content", /\b(?:content|materials?|assets?)\b/i],
];

export function scopeSubjects(value: string, key: Finding["key"] = "scope.features") {
  const vocabulary = key === "client.content" ? contentSubjects : features;
  return vocabulary.filter(([, pattern]) => pattern.test(value)).map(([subject]) => subject);
}

// Split only where the continuation has its own subject, action or polarity.
// A qualifier such as "if approved", a feature list and a wrapped quote stay with their clause.
const continuation = /(?:;\s*|,\s+(?:(?:but|and|then)\s+)?|\s+(?:but|and|then)\s+|\r\n|[\r\n])(?=\s*(?:[-•]\s*)?(?:(?:we|i|you|they|the client|the builder|our team)\b|(?:please\s+)?(?:add|include|use|provide|write|supply|send|host|build|deliver|deploy|launch|remove|keep|skip|no|do not|without|draft|review|budget|deadline|acceptance)\b))/gi;

function clauses(source: string): { spans: Evidence[]; clipped: boolean } {
  const result: Evidence[] = [];
  let continuationOfCut = false;
  let clipped = false;
  for (const segment of segmentSource(source)) {
    const naturalEnd = (sentenceEnd.test(segment.text) && /\s/.test(source[segment.end] ?? ""))
      || /(?:\r\n|\r|\n)[\t ]*(?:\r\n|\r|\n)$/.test(segment.text);
    const cut = segment.end < source.length && !naturalEnd;
    const complete = !continuationOfCut && !cut;
    continuationOfCut = cut;
    if (!complete) clipped = true;
    if (!complete || embedded.test(segment.text) || historical.test(segment.text) || hasNonLatinPassage(segment.text)) continue;
    let left = segment.start;
    const add = (end: number) => {
      const raw = source.slice(left, end);
      const quote = raw.trim();
      const start = left + raw.length - raw.trimStart().length;
      if (quote) result.push({ source: "original", start, end: start + quote.length, quote });
    };
    for (const divider of segment.text.matchAll(continuation)) {
      const boundary = segment.start + divider.index;
      // A leading condition may govern the whole sentence.
      if (/^\s*(?:first\s+)?(?:if|unless|when|only if|provided that|depending on)\b/i.test(source.slice(left, boundary))) continue;
      add(boundary);
      left = boundary + divider[0].length;
    }
    add(segment.end);
  }
  return { spans: result, clipped };
}

function recognized(evidence: Evidence): Claim[] {
  const text = evidence.quote.replace(/^\s*(?:[-•*]\s+|\d+[.)]\s+|[\p{Extended_Pictographic}\uFE0F]+\s*)+/u, "")
    .replace(/^(?:actually|instead|please now|now)\s*[,]?\s+/i, "");
  const uncertain = condition.test(text) || /\?\s*$/.test(text);
  const rows: Claim[] = [];
  const add = (fields: Fields, subjects: string[] = [], uncertainty?: string, milestone?: Milestone) => {
    rows.push({ fields, subjects, evidence, uncertainty: uncertainty ?? (uncertain ? openReason : undefined), milestone });
  };
  const isExcluded = negative.test(text);
  const isOptional = optional.test(text);
  const scopeFields = (key: Fields["key"], category: Fields["category"]): Fields => ({
    key, category: isExcluded ? "exclusion" : category,
    modality: isExcluded ? "excluded" : isOptional ? "optional" : "required",
    owner: isExcluded ? "not_applicable" : "builder",
  });
  const content = scopeSubjects(text, "client.content");
  const actor = /^(?:(?:the )?(?<actor>we|i|our team|client|you|builder|developer)(?:['’]ll|\s+(?:will|must|should|can))?\s+)(?:supply|send|provide|write|prepare|share|deliver|upload|create|draft)\b/i.exec(text);
  if (actor && content.length) {
    const builder = /^(?:you|builder|developer)$/i.test(actor.groups?.actor ?? "");
    add({ key: "client.content", category: builder ? "responsibility" : "content", modality: "required", owner: builder ? "builder" : "client" }, content,
      /\b(?:can|should)\b/i.test(actor[0]) ? "The speaker suggests an owner. Ownership still needs confirmation." : undefined);
    return rows;
  }
  if (/^(?:no (?:content|copy or photos)|(?:the )?client will not supply)\b/i.test(text) && content.length) {
    add({ key: "client.content", category: "content", modality: "excluded", owner: /^no /i.test(text) ? "not_applicable" : "client" }, content);
    return rows;
  }

  const project = /\b(?:website|landing page|marketing site|portfolio site|web app|dashboard|internal tool|application)\b/i;
  const purpose = /^(?:(?:we|i)\s+(?:need|want|would like)|(?:please\s+)?(?:build|make|create|design|develop)|(?:the|a|an)\s+(?:project is|website|dashboard)|website|dashboard|application|internal tool|web app|landing page)\b/i;
  if (project.test(text) && (purpose.test(text) || /\b(?:either|whichever)\b/i.test(text))) {
    const alternative = /\b(?:either|whichever|(?:dashboard|website|web app)\s+or\b)/i.test(text) || isExcluded;
    add({ key: "goal", category: "goal", modality: "stated", owner: "not_applicable" }, [], alternative ? "The project type is an alternative or is excluded." : undefined);
  }

  if (/^(?:we(?:['’]ll| will)? (?:accept|approve)\b.{0,28}\b(?:when|if|once)|(?:acceptance (?:means|requires|is)|(?:it )?works when|we consider it done when|(?:definition of done|acceptance criteria)\s*:|done when)\b)/i.test(text)) {
    const outcome = text.replace(/^.*?\b(?:accept|approve)\b.{0,28}\b(?:when|if|once)\b/i, "");
    const test = /\b(?:display|show|save|reach|receive|find|open|loads?|submit|export|download|pass|send|arrive|returns?|redirect|render|match|filter|can (?:view|mark|search|update|open|submit))\w*\b/i.test(outcome);
    rows.push({ fields: { key: "acceptance", category: "acceptance", modality: "required", owner: "builder" }, subjects: [], evidence,
      uncertainty: !test || condition.test(outcome) || /\?\s*$/.test(outcome) ? "An observable acceptance condition is still needed." : undefined });
    return rows;
  }
  if (/^(?:please\s+)?(?:send|route|forward|email|deliver)\b.{0,35}\b(?:submissions?|enquiries|responses|requests)\b.{0,55}\b(?:to|into)\b/i.test(text)
    || /\b(?:form|submissions?)\b.{0,45}\b(?:send|go|route|deliver)\w*\s+to\b/i.test(text)) {
    add(scopeFields("feature.form_destination", "constraint"));
    if (!/^(?:please\s+)?(?:add|include|build|create)/i.test(text)) return rows;
  }

  if (/\b(?:can|may) (?:edit|manage|approve|view|read|update|change)\b|\bread[ -]only access\b/i.test(text)
    && /\b(?:admins?|staff|managers?|editors?|operators?|viewers?|leads?|users?|guests?|members?|teachers?|ushers?|everyone|contractors?)\b/i.test(text)
    && !/\b(?:so|for)\b.{0,35}\b(?:can|may)\b/i.test(text)) {
    add(scopeFields("feature.auth_roles", "constraint"));
    return rows;
  }

  if (/\b(?:budget|spending cap|spend|cost ceiling|free tier|no paid (?:tools|services))\b/i.test(text) || /[$₹£€]\s*\d/.test(text)) {
    if (/\b(?:budget|spending cap|spend|cost ceiling|free tier|no paid (?:tools|services)|do not use paid tools)\b/i.test(text)) {
      const stated = /(?:[$₹£€]\s*\d|\b\d[\d,.]*\s*(?:USD|INR|GBP|EUR)\b|\b(?:free tier|no paid (?:tools|services)|no budget cap|budget is flexible|do not use paid tools)\b)/i.test(text);
      add({ key: "constraints.budget", category: "constraint", modality: "stated", owner: "not_applicable" }, [], stated ? undefined : openReason);
      return rows;
    }
  }
  if (/\b(?:host(?:ing|ed)?|deploy\w*|platform|technology stack|WordPress|Shopify|Webflow|intranet|Netlify|Vercel)\b/i.test(text)
    && /^(?:please\s+)?(?:use|deploy|host|keep|no|do not|(?:our |the )?(?:hosting|platform|stack)\b)/i.test(text)) {
    add(scopeFields("constraints.platform", "constraint"));
    return rows;
  }

  const deadlineNamed = /\b(?:due|deadline|launch|draft|review|deliver(?:y)?|go live|hand[ -]?off|finish by|publish by|ready by)\b/i.test(text);
  const relative = /\b(?:asap|soon|quickly|urgent|today|tomorrow|tbd|next (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|around|approximately|early[- ]|mid[- ]|late[- ])\b/i.test(text);
  if ((deadlineNamed && !/^(?:use|add|include|remove|build)\b/i.test(text)) || relative) {
    const dates = explicitDates(text);
    const named = ([
      ["draft", /\bdraft\b/i], ["review", /\breview\b/i], ["launch", /\b(?:launch|go live)\b/i], ["delivery", /\b(?:deliver(?:y)?|hand[ -]?off)\b/i],
    ] as const).filter(([, pattern]) => pattern.test(text));
    const milestone = named.length === 1 ? named[0][0] : "unspecified";
    const flexible = flexibleTiming.test(text);
    const dayChoice = /\b\d{1,2}\s*(?:and|or|to|[–—-])\s*\d{1,2}\s+[a-z]{3,}\b/i.test(text);
    const resolved = (dates.length === 1 && !relative && !flexible && !dayChoice && named.length <= 1 && !isExcluded) || (dates.length === 0 && flexible);
    add({ key: "deadline", category: "deadline", modality: flexible ? "stated" : "required", owner: flexible ? "not_applicable" : "builder",
      typedValue: resolved ? dates[0] ?? { kind: "flexible_timing", literal: evidence.quote } : undefined }, [],
    resolved ? undefined : "This wording does not settle one calendar date or explicit timing flexibility.", milestone);
    if (rows.every(({ fields }) => fields.key !== "goal") && deadlineNamed) return rows;
  }

  const counts = explicitCounts(text);
  const onlyScreen = /\b(?:only (?:the |these )?[\w][\w /-]{0,55} (?:pages?|screens?)|(?:page|screen) is the only|(?:are|is) the only (?:pages|screens))\b/i.test(text);
  const pageList = /^(?:required )?(?:pages|screens)\s*:\s*\p{L}/iu.test(text);
  if ((counts.length || onlyScreen || pageList) && !/\b(?:page load|page views)\b/i.test(text)) {
    const additional = /\b(?:plus|and|add|include)\s+(?:a|an|the)\s+(?:separate|additional|extra|second)\s+(?:[\w-]+\s+){0,3}(?:page|screen)\b/i.test(text);
    const bounded = rangeOrBound.test(text) || /\b(?:\w+\s+(?:to|or)\s+\w+\s+(?:pages|screens)|about|roughly)\b/i.test(text);
    add({ ...scopeFields("scope.pages_or_screens", "deliverable"), typedValue: counts.length === 1 && !bounded ? counts[0] : undefined }, [],
      additional || counts.length > 1 || bounded ? "The exact page or screen scope is unsettled." : undefined);
    return rows;
  }

  const designSubject = /\b(?:design|style|looks?|layout|palette|typography|fonts?|colou?rs?|background|visuals?|headings?|reference|mock[ -]?up|serif)\b/i;
  if ((designSubject.test(text) || (project.test(text) && /\b(?:modern|sleek|minimal|clean)\b/i.test(text))) && !/^(?:no|without|exclude)\b/i.test(text)) {
    const delegate = /\b(?:your choice|your discretion|choose the|up to you)\b/i.test(text);
    const concrete = /\b(?:reference|mock[ -]?up|style guide|#\w{3,8}\b|(?:black|white|red|green|navy|blue|indigo|cream|charcoal|serif|sans serif)\b.{0,35}\b(?:background|heading|font|type|colour|color|typography)|\b(?:background|heading|font|type|colour|color|typography)\b.{0,35}\b(?:black|white|red|green|navy|blue|indigo|cream|charcoal|serif))\b/i.test(text);
    add({ key: "design.direction", category: "preference", modality: delegate ? "stated" : "required", owner: delegate ? "not_applicable" : "builder" }, [],
      concrete || delegate ? undefined : "A specific design direction is still needed.");
  }

  const subjects = scopeSubjects(text);
  const directive = /^(?:(?:please|must|also|just|only|maybe|perhaps|optionally)\s+)*(?:add|include|allow|enable|support|implement|build|create|use|provide|keep|remove|exclude|skip|omit|disable|no|without|must have|do not (?:add|include|allow|build|use)|don['’]t (?:add|include|allow|build|use)|(?:we|i)(?:['’]d| would)?\s+(?:need|want|like)|(?:there is|there should be) no)\b/i;
  const explicitlyRequired = subjects.length > 0 && /\b(?:is|are) required[.!]?$/i.test(text);
  const mixed = /\b(?:not only|no need to (?:exclude|omit|remove)|instead of|rather than|except|unless|apart from)\b/i.test(text)
    || (isExcluded && isOptional) || (isExcluded && /\b(?:and|but|or)\b.{0,30}\b(?:add|include|enable|need|keep)\b/i.test(text));
  if ((subjects.length || directive.test(text)) && (directive.test(text) || isOptional || isExcluded || uncertain || explicitlyRequired)) {
    const onlyProduct = rows.some(({ fields }) => fields.key === "goal") && !/\b(?:with|include|add|features?)\b/i.test(text);
    const alternative = /\bor\b/i.test(text) && (subjects.length > 1 || project.test(text));
    const hasOtherCategory = rows.some(({ fields }) => fields.key === "design.direction") && subjects.length === 0;
    if (!onlyProduct && !hasOtherCategory) {
      const unclassified = subjects.length === 0 || (project.test(text) && alternative);
      add(scopeFields("scope.features", "feature"), subjects, mixed || alternative || unclassified ? openReason : undefined);
    }
  }
  return rows;
}

function conflict(a: Claim, b: Claim) {
  if (a.uncertainty || b.uncertainty || a.fields.key !== b.fields.key) return false;
  const left = a.fields.typedValue;
  const right = b.fields.typedValue;
  if (a.fields.key === "deadline" && left && right) {
    if (a.milestone !== b.milestone && a.milestone !== "unspecified" && b.milestone !== "unspecified") return false;
    if (left.kind === "calendar_date" && right.kind === "calendar_date") {
      return left.day !== right.day || left.month !== right.month || Boolean(left.year && right.year && left.year !== right.year);
    }
    return left.kind !== right.kind;
  }
  if (left?.kind === "count" && right?.kind === "count") return left.unit === right.unit && left.count !== right.count;
  if (!a.subjects.some((subject) => b.subjects.includes(subject))) return false;
  if (a.fields.key === "client.content") return a.fields.owner !== b.fields.owner || a.fields.modality !== b.fields.modality;
  return a.fields.modality !== b.fields.modality &&
    [a.fields.modality, b.fields.modality].every((modality) => ["required", "optional", "excluded"].includes(modality));
}

export function extractSourceFindings(source: string): { findings: Finding[]; capped: boolean } {
  if (hasNonLatinPassage(source)) return { findings: [], capped: false };
  const { spans: clausesFound, clipped } = clauses(source);
  const claims = clausesFound.flatMap(recognized);
  const visited = new Set<string>();
  const findings: Finding[] = [];
  for (const [index, claim] of claims.entries()) {
    const signature = JSON.stringify([claim.fields.key, claim.fields.owner, claim.fields.modality, claim.milestone, claim.evidence.quote.toLowerCase()]);
    if (visited.has(signature)) continue;
    visited.add(signature);
    if (findings.length === MAX_CANDIDATES) return { findings, capped: true };
    const reason = claim.uncertainty ?? (claims.some((other) => conflict(claim, other)) ? conflictReason : undefined);
    const spans = claims.filter((other) => other.fields.key === claim.fields.key && other.evidence.quote === claim.evidence.quote
      && other.fields.owner === claim.fields.owner && other.fields.modality === claim.fields.modality).map(({ evidence }) => evidence).slice(0, 3);
    findings.push({ ...claim.fields, id: `local-${index + 1}`, context: { milestone: claim.milestone ?? "unspecified" },
      value: claim.evidence.quote, provenance: { kind: "rule_source", spans }, reviewState: "needs_review", status: reason ? "Unclear" : "Confirmed",
      typedValue: reason ? undefined : claim.fields.typedValue, modality: reason ? "uncertain" : claim.fields.modality,
      reason: reason ?? "The original wording directly states this finding." });
  }
  return { findings, capped: clipped };
}
