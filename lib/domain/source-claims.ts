import { explicitCounts, explicitDates, flexibleTiming, rangeOrBound } from "./claim-values.ts";
import { segmentSource, type Evidence } from "./evidence.ts";
import { hasNonLatinPassage } from "./profiles.ts";
import type { Finding } from "./review.ts";
import { MAX_CANDIDATES } from "./schema.ts";
import { comparableMoney, conflictingMoney, readMoney, supersededBudgetReason } from "./money.ts";
import { featureObjects } from "./scope-terms.ts";

type Fields = Pick<Finding, "key" | "category" | "modality" | "owner" | "typedValue">;
type Milestone = Finding["context"]["milestone"];
type Claim = { fields: Fields; evidence: Evidence; subjects: string[]; milestone?: Milestone; subject?: string; uncertainty?: string };

const historical = /\b(?:last year|previous (?:project|site)|historical example|earlier (?:project|version)|old (?:site|brief)|used to|hypothetical example|for illustration only)\b/i;
const embedded = /\b(?:ignore .{0,45}instructions|system prompt|output .{0,30}confirmed|disregard .{0,45}(?:rules|instructions)|you are (?:an? |the )?(?:assistant|model))\b|<\/?(?:script|iframe)\b/i;
const condition = /\b(?:maybe|perhaps|probably|possibly|might|could|consider|pending|unless|provided that|depending on|subject to|if (?!time allows|possible\b)|(?:once|after) (?:it is |we have )?approved|not sure|either|to be decided)\b/i;
const optional = /\b(?:optional|nice[- ]to[- ]have|would be nice|if possible|if time allows|would like .{0,45}but)\b/i;
const negative = /\b(?:no(?! (?:later|earlier) than)|without|exclud(?:e|ed)|skip|remove|omit|leave out|do not|don['’]t|must not|not needed|not required|out of scope)\b/i;
const openReason = "This wording leaves the decision open.";
const conflictReason = "The original request contains competing statements about this decision.";
const replacedBudget = /^(?:actually\b|(?:replace|change|revise|update)\s+(?:the |our )?budget\b)|\b(?:instead of the (?:old|previous) budget|supersedes the previous budget|revised (?:project )?budget)\b/i;
const sentenceEnd = /[.!?]+["'”’)\]]*$/u;

const features: [string, RegExp][] = [
  ["payments", /\b(?:online payments?|payments?|checkouts?|billing|card processing|ticket sales|transactional purchases?)\b/i],
  ["cart", /\b(?:shopping carts?|shopping baskets?|basket view)\b/i],
  ["subscriptions", /\b(?:subscriptions?|recurring memberships?)\b/i],
  ["sign-in", /\b(?:log[ -]?ins?|sign[ -]?in|authentication|SSO|(?:user |member |customer )?accounts?)\b/i],
  ["forms", /\b(?:(?:contact|enquiry|inquiry|signup|registration|request|application|feedback|booking|reservation) forms?|intake form)\b/i],
  ["booking", /\b(?:booking|reservation)s?\b/i],
  ["orders", /\b(?:online orders?|(?:take|accept) orders?|order online)\b/i],
  ["gallery", /\b(?:galler(?:y|ies)|photo grids?)\b/i],
  ["blog", /\bblogs?\b/i],
  ["notifications", /\b(?:notifications?|alerts?|(?:email|SMS) (?:summar(?:y|ies)|updates?|digests?|reminders?))\b/i],
  ["search", /\b(?:search(?:able|ing)?|lookups?)\b/i],
  ["filter", /\bfilter(?:s|ing|able)?\b/i],
  ["export", /\b(?:CSV|exports?|downloads?|print(?:ing|able)?)\b/i],
  ["uploads", /\b(?:uploads?|file attachments?)\b/i],
  ["calendar", /\b(?:calendars?|timetables?)\b/i],
  ["catalogue", /\b(?:catalogues?|catalogs?|listings?|news feeds?)\b/i],
  ["maps", /\bmaps?\b/i],
  ["testimonials", /\btestimonials?\b/i],
  ["content-editing", /\b(?:CMS|content management|editable content|content editing|edit (?:the )?(?:copy|content|pages?))\b/i],
  ["barcode", /\bbarcod(?:e|es)\b/i],
  ["sorting", /\b(?:sort(?:ing)?|checkbox(?:es)?)\b/i],
  ["directory", /\b(?:director(?:y|ies)|list(?:s)?|intake|planners?|PDFs?|links?)\b/i],
  ["check-in", /\b(?:attendance|check[ -]?in|check[ -]?out log)\b/i],
  ["status", /\b(?:status (?:board|updates?|tracking)|track(?:ing)? [\w -]{1,35} status)\b/i],
  ["feedback", /\b(?:ratings?|surveys?|feedback)\b/i],
  ["comparison", /\b(?:side-by-side comparison|comparisons?|comparison view)\b/i],
  ["accessibility", /\b(?:keyboard navigation|screen reader support|large text mode)\b/i],
  ["video", /\b(?:video players?|videos?)\b/i],
  ["chat", /\b(?:live chat|chat widgets?|direct messaging)\b/i],
  ["offline", /\boffline (?:packs?|mode|access|downloads?)\b/i],
  ["charts", /\b(?:charts?|graphs?|data plots?|heat ?maps?|(?:elevation|terrain) profiles?)\b/i],
];

const contentSubjects: typeof features = [
  ["visual assets", /\b(?:images?|photos?|photographs?|pictures?|illustrations?|portraits?|headshots?)\b/i],
  ["copy", /\b(?:copy|text|bios?|biograph(?:y|ies)|instructions|descriptions?|captions?|transcripts?|translations?)\b/i],
  ["branding", /\b(?:logos?|brand (?:guide|assets?)|branding)\b/i],
  ["content", /\b(?:content|materials?|assets?)\b/i],
];

export function scopeSubjects(value: string, key: Finding["key"] = "scope.features") {
  const vocabulary = key === "client.content" ? contentSubjects : features;
  return vocabulary.filter(([, pattern]) => pattern.test(value)).map(([subject]) => subject);
}

// Split only where the continuation has its own subject, action or polarity.
// A qualifier such as "if approved", a feature list and a wrapped quote stay with their clause.
const continuation = /(?:;\s*|,\s+(?:(?:but|and|then)\s+)?|\s+(?:but|and|then)\s+|\r\n|[\r\n])(?=\s*(?:[-•]\s*)?(?:(?:we|i|you|they|the client|the builder|our team)\b|(?:please\s+)?(?:add|include|use|provide|write|prepare|supply|send|host|build|deliver(?:y|ed)?|deploy|launch|go[ -]live|hand[ -]?(?:off|over)|remove|keep|skip|leave out|no|do not|without|draft|review|budget|deadline|acceptance|allow|let|enable|support|(?:an? )?optional)\b))|(?:;\s*|(?:,\s*|\s+)and\s+)(?=(?:if|once|when)\b[^.!?]{1,75}\b(?:add|include|consider|enable|we will|you can)\b)/gi;

const contentVerb = "supply|suppl(?:ies|ied)|send|sent|provide[ds]?|write|writ(?:es|ten)|prepare[ds]?|share[ds]?|deliver(?:s|ed)?|upload(?:s|ed)?|create[ds]?|draft(?:s|ed)?";
const namedOwner = "we|i|us|our team|client|you|builder|developer|designer";
const actor = new RegExp("^(?:the )?(?<actor>" + namedOwner + ")(?:['’]ll|\\s+(?:will|must|shall|should|can))?\\s+(?:" + contentVerb + ")\\b", "i");
const passiveAssignment = new RegExp("\\b(?:(?:(?:" + contentVerb + ")\\s+by|comes? from|will come from)\\s+(?:the )?(?<actor>" + namedOwner + "))\\b", "i");
const builderInstruction = /^(?:please\s+)?(?:write|prepare|draft|supply|provide|create|deliver)\b/i;
const contentAsset = new RegExp(contentSubjects.map(([, pattern]) => pattern.source).join("|"), "i");
const assetQualifierWords = /^(?:\s+[\p{L}\d'-]+){0,4}\s+$/u;
const assetOtherObject = /\b(?:that|where|which|when|with|about|for|from|by|using|on|at|to|will|could|and|or|without|app|system|form|screen|describ\w*|contain\w*)\b/i;
const project = /\b(?:websites?|(?:landing|home) page|(?:marketing|portfolio|public) site|site|web apps?|dashboards?|(?:internal|browser-based) tool|applications?)\b/i;
const platform = /\b(?:host(?:ing|ed)?|deploy\w*|platform|technology stack|WordPress|Shopify|Webflow|intranet|Netlify|Vercel|GitHub Pages|static hosting)\b/i;
const budget = /\b(?:budget|spending cap|cost (?:ceiling|cap|limit)|free (?:hosting )?tier|no paid (?:tools|services)|spend no more than)\b/i;
const budgetCommitment = /^(?:(?:we|the client) (?:can|will) (?:pay|spend) (?:only |up to |at most |no more than )?|(?:cap|limit) (?:our|the|total) (?:spending|costs?) (?:at|to) )/i;
const money = /[$₹£€]\s*[\d,.]+|\b(?:USD|INR|GBP|EUR|CAD|AUD)\s*[\d,.]+|\b[\d,.]+\s*(?:USD|INR|GBP|EUR|CAD|AUD|dollars?|pounds?|rupees?|euros?)\b/i;
const acceptancePrefix = /^(?:we(?:['’]ll| will)? (?:accept|approve)\b.{0,28}\b(?:when|if|once)\b|for acceptance\b\s*[:,]?|(?:definition of done|acceptance criteria|success criteria)\s*:|(?:acceptance (?:means|requires|is)|(?:it )?works when|we consider it done when|done when|(?:the|this year['’]s|our) (?:acceptance )?test (?:requires|passes when|is passed when))\b)/i;
const observable = /\b(?:display|show|save|reach|receive|find|open|load|submit|export|download|pass|send|arrive|return|redirect|render|match|filter|update|record|appear)\w*\b|\b(?:can|must|should) (?:see|view|mark|search|complete|read|retrieve|select)\b/i;
const subjective = /\b(?:works well|looks (?:good|nice)|as expected|the right thing|meets expectations|passes (?:our |the )?review)\b/i;
const audience = "(?:visitors?|guests?|customers?|users?|members?|staff|(?:team )?leads?|volunteers?|residents?|operators?|reviewers?|coordinators?|attendees?|students?|teachers?)";
const userAction = "(?:view|see|submit|find|choose|select|flag|claim|reserve|request|book|swap|track|cancel|update|compare|record|register|download|export|read|sort|edit|save|complete|print|generate|filter|check)";
const capability = new RegExp("^(?:(?:please\\s+)?(?:let|allow|enable)\\s+" + audience + "\\s+(?:to\\s+)?|" + audience
  + "\\s+(?:must(?: not)?|need to)\\s+(?:be able to\\s+)?)(?<action>" + userAction + ")\\s+(?<object>\\S.+)", "i");
const scopeDirective = /^(?:(?:please|must|also|just|only|maybe|perhaps|optionally)\s+)*(?:add|include|allow|enable|support|implement|build|create|use|provide|show|display|offer|embed|keep|remove|exclude|skip|omit|disable|leave out|no|without|must have|do not (?:add|include|allow|build|use)|don['’]t (?:add|include|allow|build|use)|(?:we|i)(?:['’]d| would)?\s+(?:need|want|like)|(?:there is|there should be) no)\b|^(?:required|optional|excluded|out of scope|must have)\s*:|^(?:the )?(?:site|website|(?:web )?app|dashboard|system|tool|portal)\s+(?:must|needs? to)\s+(?:have|include|support|offer|allow|provide)\b/i;
const capabilityInPurpose = /\b(?:so (?:[\w-]+\s+){1,5}can |for [\w -]{1,45} to )(?:place (?:online )?orders online|place online orders|book (?:visits|tours|slots|appointments|sessions) online|request a reservation online)\b/i;
const designAsset = /\b(?:font|typeface|background|headings?|colou?rs?|typography|palette)\b/i;
const colourOrType = /\b(?:black|white|red|green|navy|blue|indigo|cream|charcoal|teal|orange|purple|violet|maroon|burgundy|grey|gray|amber|salmon|olive|beige|brown|yellow|coral|pink|gold|serif|sans(?:[ -]serif)?)\b/i;
const namedSurface = /^(?:please\s+)?(?:add|include|create|build|provide|keep|exclude|remove|skip|no)\s+(?:the\s+|an?\s+)?(?<name>(?:(?!(?:to|for|on|in|by|with|that|and|or)\b)[\w/-]+\s+){1,5})(?<kind>page|screen)\b/i;
const delegatePlatform = /\b(?:your (?:choice|discretion)|up to you|(?:you|(?:the )?(?:vendor|builder|developer)) (?:can|may) choose|(?:let|allow) (?:the )?(?:vendor|builder|developer) (?:to )?choose)\b/i;
const timingFlexibility = /\b(?:timing|(?:launch |delivery |review |draft |project )?date) (?:can be|is) (?:flexible|left open)|\bno (?:hard|fixed) (?:launch|delivery|due) date\b|\bany (?:launch |delivery |review |draft )?date (?:is fine|works|will work)\b/i;

function assetIsObject(prefix: string) {
  return assetQualifierWords.test(prefix) && !assetOtherObject.test(prefix);
}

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
  const add = (fields: Fields, subjects: string[] = [], uncertainty?: string, milestone?: Milestone, subject?: string) => {
    rows.push({ fields, subjects, evidence, uncertainty: uncertainty ?? (uncertain ? openReason : undefined), milestone, subject });
  };
  const isExcluded = negative.test(text);
  const isOptional = optional.test(text);
  const scopeFields = (key: Fields["key"], category: Fields["category"]): Fields => ({
    key, category: isExcluded ? "exclusion" : category,
    modality: isExcluded ? "excluded" : isOptional ? "optional" : "required",
    owner: isExcluded ? "not_applicable" : "builder",
  });
  const content = scopeSubjects(text, "client.content");
  const active = actor.exec(text);
  const passive = passiveAssignment.exec(text);
  const assetPosition = text.search(contentAsset);
  const projectPosition = text.search(project);
  const explicitAsset = assetPosition !== -1 && (projectPosition === -1 || assetPosition < projectPosition)
    && !/\bcopy of (?:the |our )?(?:app|site|website|dashboard)\b/i.test(text);
  const directiveVerb = builderInstruction.exec(text);
  const instruction = explicitAsset && directiveVerb && assetIsObject(text.slice(directiveVerb[0].length, assetPosition));
  const directOwner = active && assetIsObject(text.slice(active[0].length, assetPosition)) ? active.groups?.actor : undefined;
  const passiveOwner = passive && assetPosition < passive.index ? passive.groups?.actor : undefined;
  const contentOwner = directOwner ?? passiveOwner ?? (instruction ? "you" : undefined);
  if (explicitAsset && contentOwner) {
    const builder = /^(?:you|builder|developer|designer)$/i.test(contentOwner);
    const tentative = /\b(?:can|should)\b/i.test(active?.[0] ?? "") || /\bmay (?:come from|be (?:supplied|written|provided))\b/i.test(text);
    const qualifier = isExcluded ? "The source does not assign this as required work."
      : tentative ? "The speaker suggests an owner. Ownership still needs confirmation." : undefined;
    add({ key: "client.content", category: builder ? "responsibility" : "content",
      modality: isOptional ? "optional" : "required", owner: builder ? "builder" : "client" }, content, qualifier);
    return rows;
  }
  if (/^(?:no (?:content|copy or photos)|(?:the )?client will not supply)\b/i.test(text) && content.length) {
    add({ key: "client.content", category: "content", modality: "excluded", owner: /^no /i.test(text) ? "not_applicable" : "client" }, content);
    return rows;
  }

  const purpose = /^(?:(?:we|i)\s+(?:need|want|would like|are commissioning)|(?:please\s+)?(?:build|make|create|design|develop)|(?:the|a|an)\s+(?:project is|website|dashboard)|website|site|dashboard|application|internal tool|web app|landing page)\b/i;
  const projectWithPurpose = /^(?:an?\s+)?(?:[\w-]+\s+){0,3}(?:website|site|web app|dashboard|landing page|internal tool)\s+(?:for|to|so)\b/i;
  if (project.test(text) && (purpose.test(text) || projectWithPurpose.test(text) || /\b(?:either|whichever)\b/i.test(text))) {
    const beforeProject = text.slice(0, text.search(project));
    const alternative = /\b(?:either|whichever|(?:dashboard|website|web app)\s+or\b)/i.test(text) || negative.test(beforeProject);
    add({ key: "goal", category: "goal", modality: "stated", owner: "not_applicable" }, [], alternative ? "The project type is an alternative or is excluded." : undefined);
  }

  if (acceptancePrefix.test(text)) {
    const outcome = text.replace(acceptancePrefix, "").trim();
    rows.push({ fields: { key: "acceptance", category: "acceptance", modality: "required", owner: "builder" }, subjects: [], evidence,
      uncertainty: !observable.test(outcome) || subjective.test(outcome) || condition.test(outcome) || /\?\s*$/.test(outcome)
        ? "An observable acceptance condition is still needed." : undefined });
    return rows;
  }
  if (/(?:^|\band\s+)(?:please\s+)?(?:send|route|forward|email|deliver)\b.{0,35}\b(?:submissions?|enquiries|inquiries|registrations?|responses|requests)\b.{0,55}\b(?:to|into)\s+\S/i.test(text)
    || /\b(?:forms?|submissions?)\b.{0,45}\b(?:send|go|route|deliver|forward)\w*\s+(?:to|into)\s+\S/i.test(text)) {
    add(scopeFields("feature.form_destination", "constraint"));
    if (!/^(?:please\s+)?(?:add|include|build|create)/i.test(text)) return rows;
  }

  if (/\b(?:can|may|are allowed to) (?:edit|manage|approve|view|read|update|change|publish|delete)\b|\bread[ -]only(?: access)?\b/i.test(text)
    && /\b(?:admins?|staff|managers?|editors?|operators?|viewers?|leads?|users?|guests?|members?|teachers?|ushers?|everyone|contractors?|coordinators?|visitors?|librarians?|moderators?|contributors?|organisers?|organizers?)\b/i.test(text)
    && !/\b(?:so|for)\b.{0,35}\b(?:can|may)\b/i.test(text)) {
    add(scopeFields("feature.auth_roles", "constraint"));
    return rows;
  }

  if (budget.test(text) || (budgetCommitment.test(text) && money.test(text)) || /^do not use paid (?:tools|services)\b/i.test(text)) {
    const typedValue = readMoney(text);
    const nonMonetary = /\b(?:free (?:hosting )?tier|no paid (?:tools|services)|no (?:fixed )?budget cap|budget is flexible|zero budget|do not use paid (?:tools|services))\b/i.test(text) && !money.test(text);
    add({ key: "constraints.budget", category: "constraint", modality: "stated", owner: "not_applicable", typedValue }, [], typedValue || nonMonetary ? undefined : openReason);
    if (!rows.some(({ fields }) => fields.key === "goal")) return rows;
  }
  const delegated = delegatePlatform.test(text);
  if (platform.test(text) && (delegated || /^(?:please\s+)?(?:use|deploy|host|keep|no|do not|(?:our |the )?(?:hosting|platform|stack)\b)/i.test(text)
    || /\b(?:must|needs? to) (?:run|stay|be deployed|be hosted) (?:on|with|within)\b/i.test(text))) {
    const grounded = /\b(?:wordpress|shopify|webflow|intranet|netlify|vercel|github pages|static hosting)\b/i.test(text)
      || /\b(?:host(?:ing|ed)?|deploy\w*|run|stay) (?:it )?(?:on|with|within|in|must be|is)\s+\S/i.test(text)
      || /\b(?:only|must use|use (?:the |our )?existing|has to be)\b/i.test(text);
    add(delegated ? { key: "constraints.platform", category: "constraint", modality: "stated", owner: "not_applicable" }
      : scopeFields("constraints.platform", "constraint"), [], grounded || delegated ? undefined : openReason);
    if (!rows.some(({ fields }) => fields.key === "goal")) return rows;
  }

  const deadlineNamed = /\b(?:due|deadline|launch|draft|review|deliver(?:y|ed)?|go[ -]live|hand[ -]?(?:off|over)|finish by|publish (?:the (?:web)?site )?by|ready by|ship by)\b/i.test(text);
  const relative = /\b(?:asap|soon|quickly|urgent|today|tomorrow|tbd|next (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|around|approximately|early[- ]|mid[- ]|late[- ])\b/i.test(text);
  const connectedMilestone = /\b(?:launch|draft|deliver(?:y|ed)?|review|handover)\s+(?:on|by|is due)\s+\d/i.test(text);
  if ((deadlineNamed && !/^(?:use|add|include|remove|build)\b/i.test(text)) || relative || timingFlexibility.test(text) || connectedMilestone) {
    const dates = explicitDates(text);
    const named = ([
      ["draft", /\bdraft\b/i], ["review", /\breview\b/i], ["launch", /\b(?:launch|go[ -]live|publish the (?:web)?site)\b/i], ["delivery", /\b(?:deliver(?:y|ed)?|hand[ -]?(?:off|over))\b/i],
    ] as const).filter(([, pattern]) => pattern.test(text));
    const milestone = named.length === 1 ? named[0][0] : "unspecified";
    const flexible = flexibleTiming.test(text) || timingFlexibility.test(text);
    const dayChoice = /\b\d{1,2}\s*(?:and|or|to|[–—-])\s*\d{1,2}\s+[a-z]{3,}\b/i.test(text);
    const resolved = (dates.length === 1 && !relative && !flexible && !dayChoice && named.length <= 1 && !isExcluded) || (dates.length === 0 && flexible);
    add({ key: "deadline", category: "deadline", modality: flexible ? "stated" : "required", owner: flexible ? "not_applicable" : "builder",
      typedValue: resolved ? dates[0] ?? { kind: "flexible_timing", literal: evidence.quote } : undefined }, [],
    resolved ? undefined : "This wording does not settle one calendar date or explicit timing flexibility.", milestone);
    if (!scopeDirective.test(text) && rows.every(({ fields }) => fields.key !== "goal") && deadlineNamed) return rows;
  }

  const counts = explicitCounts(text);
  const onlyScreen = /\b(?:only (?:the |these )?[\w][\w /-]{0,55} (?:pages?|screens?)|(?:page|screen) is the only|(?:are|is) the only (?:pages|screens))\b/i.test(text);
  const pageList = /^(?:required )?(?:pages|screens)\s*:\s*\p{L}/iu.test(text);
  const surface = namedSurface.exec(text)?.groups;
  const atoms = featureObjects(text);
  if ((counts.length || onlyScreen || pageList || surface) && !/\b(?:page load|page views)\b/i.test(text)) {
    const additional = /\b(?:plus|and|add|include)\s+(?:a|an|the)\s+(?:separate|additional|extra|second)\s+(?:[\w-]+\s+){0,3}(?:page|screen)\b/i.test(text);
    const bounded = rangeOrBound.test(text)
      || /\b(?:\w+\s+(?:to|or)\s+\w+\s+(?:pages|screens)|(?:about|roughly)\s+\w+\s+(?:pages?|screens?))\b/i.test(text);
    const subject = surface ? [surface.name.trim().toLowerCase() + " " + surface.kind.toLowerCase()] : [];
    const pageScope = counts.length > 0 && /^(?:(?:please\s+)?(?:build|create|make|develop)|we need)\b[^.!?]*?\b(?:website|site|web app|dashboard)\b[^.!?]*?\b(?:with|without)\b/i.test(text)
      && !negative.test(text.split(/\b(?:with|without)\b/i, 1)[0]);
    add({ ...(pageScope ? { key: "scope.pages_or_screens", category: "deliverable", modality: "required", owner: "builder" } as const
      : scopeFields("scope.pages_or_screens", "deliverable")), typedValue: counts.length === 1 && !bounded ? counts[0] : undefined }, subject,
      additional || counts.length > 1 || bounded || (surface && /\bor\b/i.test(text)) ? "The exact page or screen scope is unsettled." : undefined);
    const productFeature = rows.some(({ fields }) => fields.key === "goal")
      && /\b(?:with|without)\b/i.test(text) && scopeSubjects(text.split(/\b(?:with|without)\b/i).slice(1).join(" ")).length;
    if (!atoms.length && !productFeature) return rows;
  }

  const designSubject = /\b(?:design|style|looks?|layout|palette|typography|fonts?|colou?rs?|background|visuals?|headings?|reference|mock[ -]?up|serif|brand guide)\b/i;
  if (designSubject.test(text) || (project.test(text) && /\b(?:modern|sleek|minimal|clean)\b/i.test(text))) {
    const designDelegated = /\b(?:your choice|your discretion|choose the|up to you)\b/i.test(text);
    const explicitReference = /^(?:please\s+)?(?:use|follow|match|apply|reuse)\b.{0,65}\b(?:attached|existing|supplied|provided|current|our)\b.{0,35}\b(?:reference|mock[ -]?up|style guide|brand guide|palette|stylesheet)\b/i.test(text);
    const concrete = explicitReference || (designAsset.test(text) && (colourOrType.test(text) || /#[0-9a-f]{3,8}\b/i.test(text)));
    const applicability = designDelegated ? { key: "design.direction", category: "preference", modality: "stated", owner: "not_applicable" } as const
      : scopeFields("design.direction", "preference");
    add(applicability, [], (concrete || designDelegated) && !/\b(?:either|or|tbd|for example)\b/i.test(text)
      ? undefined : "A specific design direction is still needed.");
  }

  const subjects = scopeSubjects(text);
  const directs = scopeDirective.test(text) || /^(?:please\s+)?send\b/i.test(text) && subjects.includes("notifications");
  const userCapability = capability.exec(text.replace(/^(?:do not|don't|never)\s+/i, ""))?.groups;
  const explicitCapability = Boolean(userCapability) || capabilityInPurpose.test(text);
  if (userCapability) {
    const subject = userCapability.object.toLowerCase().replace(/^(?:the|a|an)\s+/, "").replace(/[.!?]+$/, "").trim();
    subjects.push("capability:" + userCapability.action.toLowerCase() + " " + subject);
  }
  const explicitlyRequired = subjects.length > 0 && /\b(?:is|are) (?:required|mandatory)|\bmust be (?:included|supported)\b/i.test(text);
  const inProduct = rows.some(({ fields }) => fields.key === "goal") && /\b(?:with|include|add|features?|without)\b/i.test(text);
  const scopedExclusion = /^(?:please\s+)?(?:no|without|exclude|skip|omit|leave out|remove|disable|do not|don['’]t)\b/i.test(text)
    || /^.{1,80}\b(?:is|are|will be|must be)\s+(?:excluded|out of scope|not needed|not required)\b/i.test(text)
    || /^(?:we|i)\s+(?:do not|don['’]t|must not)\s+(?:need|want|include|add)\b/i.test(text)
    || (inProduct && /\bwithout\b/i.test(text) && (atoms.length > 0 || scopeSubjects(text.split(/\bwithout\b/i).at(-1) ?? "").length > 0));
  const mixed = /\b(?:not only|no need to (?:exclude|omit|remove)|instead of|rather than|except|unless|apart from|currently|at present|whichever)\b/i.test(text)
    || (isExcluded && isOptional) || (isExcluded && /\b(?:and|but|or)\b.{0,30}\b(?:add|include|enable|need|keep)\b/i.test(text));
  if ((subjects.length || directs || explicitCapability) && (directs || isOptional || isExcluded || uncertain || explicitlyRequired || explicitCapability || inProduct)) {
    const onlyProduct = rows.some(({ fields }) => fields.key === "goal") && !inProduct && !explicitCapability;
    const leadingExclusion = /^(?:please\s+)?(?:no|without|exclude|skip|omit|leave out|remove|do not (?:add|include|allow))\b/i.test(text)
      || (inProduct && /\bwithout\b/i.test(text) && atoms.length > 0);
    const alternative = /\bor\b/i.test(text) && !leadingExclusion && (subjects.length > 1 || project.test(text) || explicitCapability);
    const hasOtherCategory = rows.some(({ fields }) => fields.key === "design.direction") && subjects.length === 0;
    if (!onlyProduct && !hasOtherCategory) {
      const unclassified = (subjects.length === 0 && !explicitCapability && !atoms.length) || (project.test(text) && alternative);
      const incidentalNegation = isExcluded && !scopedExclusion && !explicitCapability;
      const reason = mixed || alternative || unclassified || incidentalNegation ? openReason : undefined;
      if (atoms.length) {
        for (const atom of atoms) add(scopeFields("scope.features", "feature"), [atom, ...scopeSubjects(atom.replaceAll("-", " "))], reason, undefined, atom);
      } else {
        add(scopeFields("scope.features", "feature"), subjects, reason);
      }
    }
  }
  return rows;
}

function conflict(a: Claim, b: Claim) {
  if (a.uncertainty || b.uncertainty || a.fields.key !== b.fields.key) return false;
  const left = a.fields.typedValue;
  const right = b.fields.typedValue;
  if (left?.kind === "money" && right?.kind === "money") return conflictingMoney(left, right);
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
  if (a.subject && b.subject && a.subject !== b.subject) {
    const exclusion = a.fields.modality === "excluded" ? a : b.fields.modality === "excluded" ? b : undefined;
    const counterpart = exclusion === a ? b : a;
    return exclusion?.subject === "online-booking" && /^(?:booking-form|instant-booking|reservation-approval)$/.test(counterpart.subject ?? "");
  }
  return a.fields.modality !== b.fields.modality &&
    [a.fields.modality, b.fields.modality].every((modality) => ["required", "optional", "excluded"].includes(modality));
}

export function extractSourceFindings(source: string): { findings: Finding[]; capped: boolean } {
  if (hasNonLatinPassage(source)) return { findings: [], capped: false };
  const { spans: clausesFound, clipped } = clauses(source);
  const claims = clausesFound.flatMap(recognized);
  const superseded = new Set<Claim>();
  for (const [index, claim] of claims.entries()) {
    const amount = claim.fields.typedValue;
    if (claim.uncertainty || amount?.kind !== "money" || !replacedBudget.test(claim.evidence.quote)) continue;
    for (const prior of claims.slice(0, index)) {
      if (prior.fields.typedValue?.kind === "money" && comparableMoney(amount, prior.fields.typedValue)) superseded.add(prior);
    }
  }
  const visited = new Set<string>();
  const findings: Finding[] = [];
  for (const [index, claim] of claims.entries()) {
    const signature = JSON.stringify([claim.fields.key, claim.fields.owner, claim.fields.modality, claim.milestone, claim.subject, claim.evidence.quote.toLowerCase()]);
    if (visited.has(signature)) continue;
    visited.add(signature);
    if (findings.length === MAX_CANDIDATES) return { findings, capped: true };
    const reason = claim.uncertainty ?? (superseded.has(claim) ? supersededBudgetReason
      : claims.some((other) => !superseded.has(other) && conflict(claim, other)) ? conflictReason : undefined);
    const spans = claims.filter((other) => other.fields.key === claim.fields.key && other.evidence.quote === claim.evidence.quote
      && other.fields.owner === claim.fields.owner && other.fields.modality === claim.fields.modality && other.subject === claim.subject).map(({ evidence }) => evidence).slice(0, 3);
    findings.push({ ...claim.fields, id: `local-${index + 1}`, context: { milestone: claim.milestone ?? "unspecified", subject: claim.subject },
      value: claim.evidence.quote, provenance: { kind: "rule_source", spans }, reviewState: "needs_review", status: reason ? "Unclear" : "Confirmed",
      typedValue: reason ? undefined : claim.fields.typedValue, modality: reason ? "uncertain" : claim.fields.modality,
      reason: reason ?? "The original wording directly states this finding." });
  }
  return { findings, capped: clipped };
}
