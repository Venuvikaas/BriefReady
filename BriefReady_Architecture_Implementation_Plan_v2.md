# BriefReady — ScopeProof
## Revised Architecture and Dependency-Aware Implementation Plan

**Version:** 2.0 | **Date:** 1 January 2027 | **Owner:** Venuvikaas Vasudevan (solo participant)  
**Status:** Revised specification; no implementation has begun.  
**Authoritative inputs:** Approved `BriefReady_PRD.md` v1.0; `BriefReady_Architecture_Implementation_Plan.md` v1.0; independent `BriefReady architecture and plan review.md` dated 1 January 2027; Round 1 proposal.

**Precedence:** Official event rules > approved PRD and submission commitments > this architecture and plan > implementation choices. This revision supersedes architecture v1.0 for coding. It does not amend the PRD, lower its acceptance targets, or invent a build-window duration. Preserve the original plan and review for traceability.

**Verdict:** Architecturally ready with operational prerequisites. The contract, registry, dependencies, testing and release decisions are now specified. Full PRD delivery remains conditional on actual permitted hours, workable API/host, and available evaluation support.

---

# Part I — Independent review disposition

All 28 numbered findings evaluated against the actual PRD (which the independent reviewer did not have). Severity is taken as input, not as proof of a defect. Decisions below are binding for this revision.

| ID | Disposition | Engineering decision and justification |
|---|---|---|
| R1 | Accepted | Add complete F01–F16 and N01–N10 traceability with explicit test gates, modules, milestones. Prevent silent dropping. See §8. |
| R2 | Partially accepted | Specify closed registry, applicability, sufficiency, questions and deterministic Auto resolution. Reject deleting Auto: PRD J1 explicitly supports it. Explicit user choice always wins; ambiguous Auto defaults General. |
| R3 | Accepted | Freeze P0 rules at M2; replay identical raw envelopes with P0 vs advanced guards, witness off/on and question-ranking alternatives. Ablations never exposed as unsafe production switches. Same-model external baseline retained. |
| R4 | Accepted | English supported; unknown/mixed clauses conservatively Unclear when detectable, general/manual mode and explicit limitation. Language heuristics cannot reliably identify all mixed input. Two stress cases outside ordinary English scope; report separately. |
| R5 | Accepted | Closed decision enum, evidence-backed milestone/subject context, typed count/date/flexibility claims, partial field handling, key validation and conservative context conflict rules. No unknown key silently mapped to generic or treated as settled. |
| R6 | Partially accepted | Any change of substantive fields invalidates machine provenance; no attempt to detect semantic equivalence. Attestation plus decision-specific structured sufficiency and explicit user confirmation required. Reject single checkbox as proof that incomplete/conflicting answer settles decision (F13). |
| R7 | Partially accepted | Sentence/blank-line segmentation preserving raw newlines, exact cross-boundary resolution and repeated-occurrence check. Reject normalised or fuzzy matching of curly quotes/dashes/whitespace for confirmation (PRD invariants explicitly require exact evidence and reject fuzzy matches). If model alters quote, abstain/manual selection. Measure recall impact. |
| R8 | Partially accepted | Same pure Basic Review and decision modules run server/client, no duplicate implementation. Retain explicit server 200 basic response when provider fails per PRD API; local fallback when network/route unavailable. Server returns full canonical Review with initial derived values; client recomputes selectors, not separately editable copies. |
| R9 | Accepted | Deploy thin live paste→model→anchor→display→copy slice immediately after M0, then complete all editing/fallback P0. No P1 before hard P0 gate. |
| R10 | Accepted | Preview deployed with protected/disabled paid mode in M0; real live deployed slice verified M1; release hardening later, not first deployment. Host control checked, not assumed from review's product-tier claims. |
| R11 | Accepted | Rubric/dev labels and reusable resolver precede actual model spike. No dependency on later milestone modules. |
| R12 | Partially accepted | Separate and budget evaluation labour; recruit support with truthful contributions. Reject silently reducing committed 40 cases (10 dev/30 holdout) to 18 or reducing planned 5–8 user tests. PRD specifies these, with feedback availability qualification. Short emergency pilot only as explicitly incomplete, or formal approved scope change. |
| R13 | Partially accepted | Start compact bounded response (30 candidates, 6 optional hypotheses), measure actual token/latency; warn truncation, degrade safely. Keep 8,000-code-unit input and 20s provider/25s fallback targets as PRD; reject silently shrinking input or relaxing targets. Document stress failures and revise only via explicit approval. |
| R14 | Accepted | M0 measurable semantic recall, correct key mapping, polarity, schema, span resolution, provider timing, max-length stress and spend/privacy checks; freeze dev rubric and record failures. |
| R15 | Accepted | Move complex editor, reclassification, profile correction, manual span selection and attestation after live slice; increase effort estimate and re-estimate at M0 using observed pace. |
| R16 | Partially accepted | Explicit cut order: P2 first, contextual model witnesses if templates pass, visual embellishments, extra combined templates; never cut required manual confirmation, canonical copy, evidence, fallback, actual deployment, three promised P1 improvements or official evaluation commitment without approval. |
| R17 | Accepted | Playwright intercepts /api/review for deterministic UI states; service/route integration injects server fake independently. Real deployed smoke mandatory; no production fake-model switch. |
| R18 | Accepted | Full/partial/basic/failure counts and mode-stratified latency; timeout cannot inflate full-review p95 success. Record total attempt latency as well. |
| R19 | Accepted | Explicit hard-wrap, wrong key, refusal, deployed abuse-control tests, plus all PRD adverse cases. |
| R20 | Accepted | Best-effort dirty-session beforeunload warning and in-app discard confirmation; warn no-storage, copy frequently. Cannot guarantee browser warning on all mobile/OS conditions. |
| R21 | Partially accepted | Compact active ledger + original/one superseded record per edited finding (not full snapshot history); retain local profile correction (PRD), question invalidation/reset (F13), provenance of superseded values (J2). Consolidate docs into README, decisions/disclosures and test report. |
| R22 | Accepted | Machine-confirmed display/exports use verbatim anchored value, separate typed interpretations with labels. No unsupported free-form paraphrase in commitments. Modality and owner are interpreted, reviewable fields. |
| R23 | Accepted | Honest combined templates, explicit measurable 5-slot example, compare singleton priority sort and same-pool priority sort vs marginal coverage. If no gain, report no gain; do not falsely claim optimality or novelty. |
| R24 | Partially accepted | Template-first contextual pairs tied to evidence and unresolved field; model hypotheses optional within same call only if they improve dev coverage and fit latency. No speculative compatibility guarantee; reject unsafe pairs and measure holdout. |
| R25 | Accepted | Round dates unresolved; require mapping at M0. Ship minimum versions of all named improvements in one P1 milestone after P0, not overpolish one. Round 2 requires M3 exit target; Round 3 M5. |
| R26 | Partially accepted | Binary release safety gates and named quality gates, separate observed metrics and human label provenance. Reject allowing known unsupported holdout confirmations to pass as merely a measured target (F10 explicitly fails on any). Fix/narrow and rerun on fresh data or disclose gate failed. |
| R27 | Accepted | Reserve provider quota, test real deployed full/basic, rehearse outage path, record labelled real-run backup if permitted. Video not a working deployment substitute. |
| R28 | Rejected | No extra clean-client export toggle in MVP. PRD N08/F08 requires clear evidence/attested provenance in review and export; hiding it undermines differentiation. Questions copy already offers concise client-facing output. Formatting-only improvements acceptable later if provenance survives. |

**Totals:** 17 accepted, 10 partially accepted, 1 rejected. Partial acceptance preserves a PRD constraint or avoids unnecessary complexity, rather than ignoring the underlying risk.

**Major architecture changes:** precise evidence/context schema; executable decision registry; explicit transitions; short live vertical slice before complex editing; real preview immediately; one P1 minimum implementation milestone; separate evaluation/quality budget; test seams; decision-level improvement ablations. No database, additional service, extra AI call, authentication product or workflow expansion.

---

# Part II — Complete revised architecture

## 1. Stack, system boundaries and data flow

| Concern | Choice / justification |
|---|---|
| App | Single Next.js App Router, React, TypeScript strict mode, Node.js route. One repository and deployable. |
| UI | Tailwind + semantic HTML/native controls. Desktop source/review panes, mobile stacked layout; no custom design system. |
| State/validation | React reducer and pure selectors; Zod schemas + runtime invariants. One ledger, predictable transitions. |
| Model | One server-only adapter to a structured-output LLM API selected after spike; no tools, retrieval, agents or final-output model. |
| Storage | No database or persistent browser request storage. Browser session memory; server transient request processing. Synthetic/anonymised evaluation files only in private development workspace/repo as appropriate. |
| Tests | Vitest domain/unit/service/route; Playwright UI fixtures and deployed smoke. Node/TS evaluation runner. |
| Host/CI | Vercel or equivalent managed Next.js host; npm lockfile, Git/GitHub CI, secrets environment variables, no-store responses. Confirm actual host limits/protection in M0; no assumption about particular pricing tier. |

### 1.1 Diagram

```text
Browser: RequestForm -> current session (immutable source, mutable ledger)
   |                      | pure domain selectors
   | POST /api/review     +--> decisions, questions, witnesses, output
   |                      +--> edits/attestation/reset, copy
   v
Next.js Node route: bounded parse -> access/rate gate -> review-service
   |                               |
   | raw segments + allowed keys   +--> Basic Review on provider failure
   v
server-only structured extractor -> external LLM (one bounded request)
   |
untrusted JSON -> schema -> exact raw anchors -> guard/context/key checks
   -> canonical findings + warnings + optional hypothesis seeds
   -> derived initial Review response (same pure domain functions)
   |
browser validates attempt/source/schema -> installs -> derives current view
Network/route failure or explicit Basic Review -> same local basic module.
```

Model is untrusted. Only exact original spans and conservative rule interpretation may enter machine-source findings. Every new full review makes one explicit model call, no hidden retries or model calls during editing/ranking/export. No database, agent actions, file retrieval or messages sent to clients.

### 1.2 Responsibilities and dependency direction

- **UI:** input, labelled synthetic sample selector, profile, mode/privacy notice, loading/abort/discard, original text, status and evidence, editor, witnesses/questions, artefacts/copy. Sample fills editable input; it does not return a fake result. Never decides machine trust or re-generates a draft via LLM.
- **Session reducer:** active attempt ID, installed review, revisions, provenance transitions, dirty state and custom question overrides.
- **Domain:** schemas, evidence, guards, decisions, questions, witness validation, fallback, projection. Pure functions with bounded input, no React/Next/provider imports.
- **Review service:** segments and closed registry description, adapter invocation, quarantines malformed candidates, derives initial review using domain functions, reports mode/warnings.
- **Server adapter and route:** secret, provider config, deadline, access control, bounded body and error handling. Provider SDK only here.
- **Evaluation:** isolated CLI/fixtures/labels, not an application endpoint, no production user input, no runtime ablation toggle.

Dependency: UI → domain; route → service → domain/provider; provider → server config; domain → schema/constants. No circular dependencies. Shared Basic Review code used on both sides; shared pure derivation invoked server initial response and on client edits (not copied implementations).

## 2. Logical database schema: no database

PRD prohibits persistent client storage and accounts. Implement ephemeral memory contracts, not SQL/ORM/migrations. Clear session on reset/reload; warn before submit and on dirty navigation where browser allows; do not promise restore. No localStorage, URLs containing text, session replay or raw production logs.

### 2.1 Canonical types and wire candidate contract

Illustrative TS contracts below become Zod schemas as source of truth; use discriminated unions and runtime checks beyond type validation. Caps below are planned initial configs; test and freeze after M0.

```ts
type Profile = "website" | "simple_app" | "general";
type RequestedProfile = "auto" | "website" | "simple_app";
type Status = "Confirmed" | "Unclear" | "Missing";
type Category = "goal" | "deliverable" | "feature" | "constraint" |
  "deadline" | "responsibility" | "content" | "acceptance" |
  "exclusion" | "preference";
type Modality = "required" | "optional" | "excluded" | "uncertain" | "stated";
type Owner = "builder" | "client" | "unspecified" | "not_applicable";
type Key = "goal" | "scope.pages_or_screens" | "scope.features" |
  "deadline" | "acceptance" | "client.content" | "design.direction" |
  "feature.form_destination" | "feature.auth_roles" |
  "constraints.platform" | "constraints.budget";
type Milestone = "unspecified" | "draft" | "review" | "delivery" | "launch";
type Evidence = { source: "original"; start: number; end: number; quote: string };
type Context = { milestone: Milestone; subject?: string };
// subject is exact anchored phrase, not arbitrary invented entity.
type TypedValue =
  | { kind: "text"; literal: string }
  | { kind: "count"; count: number; unit: "pages" | "screens" }
  | { kind: "calendar_date"; day: number; month: number; year?: number }
  | { kind: "flexible_timing"; literal: string };

type EvidenceRef = { segmentId: string; quote: string; occurrenceIndex?: number };
type Candidate = {
  key: Key; category: Category;
  refs: EvidenceRef[]; // at least one, includes qualifier/context where needed
  contextHint: Context;
  valueHint: TypedValue;
  ownerHint: Owner; modalityHint: Modality;
  uncertainty: "explicit" | "ambiguous" | "conditional" | "conflicting";
};
type WitnessSeed = {
  key: Key; contextHint: Context; possibilityA: string; possibilityB: string;
  differingChoice: string; consequence: string;
};
type CandidateEnvelope = {
  candidates: Candidate[]; witnesses: WitnessSeed[];
  incomplete: boolean;
};

type Provenance =
  | { kind: "machine_source"; spans: Evidence[] }
  | { kind: "user_source"; spans: Evidence[]; acknowledged: true }
  | { kind: "client_attested"; answer: string; attested: true;
      supersedes?: string[]; settlesDecision: boolean }
  | { kind: "user_draft"; note: string }
  | { kind: "none" };

type Finding = {
  id: string; category: Category; key: Key; context: Context;
  value: string; // machine: verbatim raw evidence value, never free paraphrase
  typedValue?: TypedValue; // independently verified or explicit user input
  modality: Modality; owner: Owner; status: Status;
  provenance: Provenance; reason: string; reviewState: "needs_review" | "reviewed";
};
type Decision = {
  id: string; key: Key; context: Context; label: string;
  applicability: "applicable" | "not_applicable" | "needs_review";
  status: Status; weight: 1 | 2 | 3; findingIds: string[]; reason: string;
};
type Witness = {
  decisionId: string; possibilityA: string; possibilityB: string;
  differingChoice: string; consequence: string;
};
type Question = {
  id: string; text: string; covers: string[];
  origin: "template" | "custom"; coverageVerified: boolean;
};
type Review = {
  id: string; source: string; profile: Profile; mode: "full" | "basic";
  findings: Finding[]; decisions: Decision[]; witnesses: Witness[];
  questions: Question[]; warnings: string[];
  meta: { analysisStatus: "complete" | "partial" | "degraded"; ruleVersion: string };
  witnessSeeds: WitnessSeed[];
};
```

**Important semantics:** candidate key, context/value hints and uncertainty are proposals, never canonical. Provider schema supplies closed union of registry keys with definitions, requested/resolved profile and trigger rules. Universal keys plus explicit other applicable keys may be extracted; registry applicability remains deterministic. Unknown enum rejected/quarantined, not guessed or mapped by default.

Findings are atomic statements; decisions are unresolved choices; one key may have many facts. Decision ID is deterministic from key and validated context (e.g. `deadline:launch`, `deadline:draft`, default `deadline:unspecified`); stable across local edits. For key scope/context other than deadline, default single decision ID, many findings. Context-specific subject is retained for contradiction detection, not arbitrary new decision key.

**Evidence-backed context:** parse milestone word only when explicitly linked in anchored/surrounding clause (launch, delivery, draft, review). Otherwise unspecified. Subject phrase must appear exactly in source evidence; if not reliable, omit and abstain from grouping claims that require subject knowledge. No invented milestone or entity. Typed counts only when explicit bounded integer + pages/screens in source; do not parse “2–3” as 2. Typed absolute dates only when unambiguous day/month (+ year if stated), valid calendar values; preserve no-year as missing year, don't invent it. Relative dates remain literal Unclear. Flexible “no deadline” is confirmed timing flexibility, not absence. Independently check typed hints against anchored source; if mismatch, withhold confirmation, never treat model-supplied scalar as proof. For other values retain extractive text; no generic semantic equality algorithm.

**Canonical session:** immutable source and original source evidence plus current findings, selected profile, witness proposals, active attempt/revision, minimal original/superseded finding references for changed/removed records, custom-question overrides, dirty/load/error flags. Decisions, active witnesses, question ranking, counts and artefacts derived on every change. Initial server-derived fields may be returned for contract consistency but never mutable separately. Minimal history retains original and explicit supersession context, not every revision or event-sourcing. No mandatory full revision comparison (P2 deferred).

### 2.2 Invariants

1. Each machine Confirmed row has ≥1 nonempty raw evidence span, correct UTF-16 offsets and exact source slice; source never normalised before matching.
2. No unsupported model-proposed text, unknown category/key, unverified context or mismatched typed scalar promoted to Confirmed. Evidence necessary, not sufficient semantic proof.
3. Unclear rows cite actual source when present; Missing has no invented evidence. Basic Review missing reason “not established by basic review”; incomplete extraction warning persists.
4. Confirmed may be required/optional/excluded/preference/stated; it does not mean approval. Checklist only confirmed required builder deliverables/features/explicit builder tasks; explicit client dependencies, exclusions, options are separate.
5. No hypothesis/question auto-promoted; user draft never confirmed; separately attested client answer never falsely source-backed.
6. Active decisions recomputed from active valid ledger; no historical/superseded fact as commitment; no double missing for an explicitly established key; uncertain mapping never presented as settled.
7. All unresolved applicable fields remain “To be confirmed” in export; no complete/readiness claim on partial/basic or open blockers.
8. Session response must match active attempt and exact source. Reducer refuses stale responses or unconsented replacement.

## 3. Product rules: registry, evidence and decisions

### 3.1 Deterministic profile resolution (R2)

- Explicit selection website or simple_app wins. Auto uses case-insensitive narrow explicit phrase matching against raw text (for detection only, not evidence offsets): website/landing page/marketing site/portfolio site → website; web app/dashboard/internal tool/application → simple_app. If both strong signals or neither, General and “choose project type if useful.” A bare “page” or “app” is not sufficient to guess.
- Override profile within review; preserve all original findings/evidence, recompute applicability/questions without model. If extraction did not cover newly relevant decisions, mark “not established in prior review” and offer explicit new analysis if desired; never automatically pay another call. General profile retains universal keys and only explicit feature triggers; no assumption that every project needs screens/auth/deployment.
- English scope supported. Detect obvious non-English/mixed clauses via limited heuristic + model uncertainty and user notice; never claim perfect language detection. Clearly unsupported language → general/manual review or Unclear for affected clauses. Test non-English and mixed examples; separate stress reporting from supported English aggregate.

### 3.2 Closed registry (executable policy specification)

Key IDs are as in §2.1; weights from approved PRD. A trigger based on a feature means the feature is genuinely requested/under consideration, not negated, excluded or invented. Profile-specific key may be applicable from explicit source even if General; user may mark irrelevant where genuinely inappropriate. Uncertain applicability creates Unclear/needs_review with neutral applicability question, not forced Missing.

| Key | Applicability/trigger | Weight | Sufficient resolution (examples) | Neutral template |
|---|---|---:|---|---|
| goal | Universal | 2 | Specific product/outcome or stated client purpose; vague "something modern" insufficient | What result should this project achieve, and for whom? |
| scope.pages_or_screens | Website/app profile or explicit page/screen scope | 3 | Explicit count, list with bounded scope, or explicit single page; “website” alone not sufficient | Which pages or screens are required, and is that the full list? |
| scope.features | Universal, unless clearly irrelevant | 3 | Explicit feature boundaries or stated exclusions/only list; one feature is a fact but not proof of complete scope; ask only remaining boundary if partial | Which functions must be included, and is anything else explicitly in or out of scope? |
| deadline | Universal; separate anchored milestone IDs when present | 3 | Concrete stated deadline or explicit timing flexibility; relative/vague date open, no inferred calendar date/year | What is the required date or timing flexibility for [milestone / delivery]? |
| acceptance | Universal | 3 | Observable stated acceptance condition(s) or explicit definition of done; vague “works well” insufficient | What must be true for you to accept the completed project? |
| client.content | Website/content-dependent project | 3 | Ownership and availability of stated content, or explicit no content needed; logo alone does not settle copy/photos | Who will provide the remaining copy and images, and when will they be available? |
| design.direction | UI-focused project with unsettled design | 1 | Specific references/style/constraints or explicit delegation/flexibility; “modern” alone unclear | What design references or style preferences should guide the work? |
| feature.form_destination | Explicit requested/under-consideration contact form | 2 | Explicit recipient/channel or stated delegation of destination; merely form exists insufficient | Where should contact form submissions be sent? |
| feature.auth_roles | Explicit requested/under-consideration login/access | 2 | Roles/access rules or explicit single-role/delegated decision; no login means no trigger | Who needs access and what should each role be allowed to do? |
| constraints.platform | Explicitly relevant platform/hosting/deployment constraint | 2 | Stated relevant platform/hosting responsibility or flexibility; don't require it universally | Which platform or deployment constraints must we follow? |
| constraints.budget | Explicit mention or clearly constraining decision | 2 | Stated budget/range/constraint or explicit flexibility; no invented price | Is there a fixed budget or other spending constraint for this scope? |

If explicit user-delegated choice (e.g. “choose design”) resolves decision, preserve delegation as such, not a chosen design. Unknown/not-applicable no Missing. For optional feature, ask whether required only if materially unresolved; do not create downstream mandatory feature scope. When existing explicit answer has validated key but partial details, display an Unclear decision and confirmed atomic facts independently. If a single valuable candidate is quarantined due wrong key or missing quote, record a warning and “not established by validated analysis”; never claim text definitely omitted it. Use mapping checks in §3.4 and human correction; do not blindly fill duplicate Missing because model classified under another key.

### 3.3 Exact evidence resolver (M0 first implementation dependency)

- Construct ordered segments from sentence punctuation and blank lines, not every hard-wrap newline. Keep raw string, every code unit, CRLF and Unicode unchanged; segments are contiguous with absolute raw bounds and bounded long-block splits.
- Candidate quote search starts in declared segment; allow exact quote to continue through adjacent boundaries if raw substring exists and starts in that segment. No whitespace/curly-quote/dash equivalence, fuzzy matching or trim reconstruction. For a quote wholly within another segment, reject mismatched anchor rather than guess.
- Find all exact occurrences with start in declared segment, including repeats. Unique match accepted; if multiple, require zero-based occurrence index into deterministic start-ordered occurrences. Validate original `slice(start,end) === quote` and bounds. If multi-ref claim needs omitted context, downgrade; do not confirm using only surviving unrelated ref.
- Store server-derived raw offsets, render source using safe text slices and mark elements. Repeated same quote at different known segment start okay; user-selected real span acknowledgement allowed. Altered quote → unresolved/quarantined, no “nice” fake citation.
- Tests: hard-wrap inside quote, multi-line CRLF, emoji UTF-16, repeated quote and bad index, mixed quotes, trim differences, exact cross-boundary, invalid segment and non-empty bounds. Benchmark recall separately; strictness may reduce it.

### 3.4 Candidate validation and conflict policy: P0 vs P1

**M2 P0 baseline (freeze source/config hash):**
1. Strict envelope and per-candidate schema, bounded refs, category/key compatibility, unique evidence resolver, typed scalar validation, no free paraphrase. If invalid envelope → Basic; invalid candidate → quarantine/Unclear with genuine evidence only and partial warning.
2. Category/key mapping rules: deadline category must use deadline; goal/acceptance map respective keys; pages/screens count or list maps scope.pages_or_screens; general requested feature maps scope.features, specific form destination/auth rule maps corresponding subdecision; responsibility/content maps client.content where material; exclusions/preferences use relevant scope key or known category. Conflicting/unrecognisable mapping → Unclear/warning, never silently reassign guessed key. Explicit recognised unambiguous typed mapping may be corrected by deterministic rule with reason; no arbitrary NLP classifier.
3. Baseline guard examines candidate evidence plus relevant raw clause context for obvious negation, optional/conditional/alternative markers, vague/relative dates, number/owner mismatches. If uncertain, abstain. Confirmed exclusion is a confirmed exclusion, not a feature. Display raw anchored excerpt as value; interpreted modality/owner separately and reviewable. No model confidence threshold as semantic proof.
4. Baseline conflict guard: differing confirmed single-valued deadline/calendar date or exact page/screen count in same/unspecified context → both Unclear unless clearly different validated milestones; uncertain grouping → flag uncertainty. Obvious required vs excluded same anchored subject → Unclear. Independent features/pages are not contradictory. Never resolve by statement order alone.
5. Partial/warning propagation. Scope and content sufficiency from registry. Basic questions one per open applicable decision, stable priority sort, first five plus remaining. No witness in P0.

**M3 P1 Evidence Lock delta:** strengthen clause-level qualifier association, independently backed milestone/subject grouping and deduplication; contextual required/excluded contradictions, typed date/count conflict and common ownership/conditional cases; preserve distinct facts, flag unknown subject context, click-to-highlight and reasons. Keep baseline protections on. If delta improves recall without supported safety, do not loosen; evaluate independently. Example “draft on 3 Feb, launch on 10 Feb” may be distinct confirmed deadlines; “launch on 3 Feb and 10 Feb” unresolved. “One page plus separate pricing page” conflict flags rather than choose; “Home and Pricing pages” independent list. Source exactness cannot prove meaning, so unsupported semantic claims on holdout remain failures.

### 3.5 Decision synthesis and answer editing

For each applicable registry decision:
1. Collect active validated findings by key/validated context.
2. If conflicting, partial, uncertain applicability or unresolved modality/value, decision Unclear. Keep explicit atomic confirmed subfacts visible separately.
3. If sufficient under registry and non-conflicting, Confirmed.
4. If applicable and no established facts, Missing (no quote). If analysis partial/basic, reason “not established by analysis” not definite omission. If not applicable omit.
5. Derive per-key weight and question; open blockers count = applicable/needs_review unresolved weight 3. No global readiness percentage.

**No semantic edit equivalence test.** All edits to substantive value/category/key/owner/modality create a user_draft row (Unclear) or explicit source-confirmed/attested replacement. Whitespace-only correction inside quote prohibited because source is immutable; harmless display note is separate. User may downgrade/remove without reattestation. “Confirm from source” requires real span selection and acknowledgement; machine-source provenance not reused after meaningful edit. Preserve original finding/evidence as context, exclude superseded active work.

Answer panel uses small key-specific controls (typed count/date/flexibility, explicit list/coverage acknowledgement, ownership+availability, free-text objective/acceptance/design/constraints). User enters received answer, ticks client-attested and “this settles the decision” only when appropriate. For structured keys validate presence/range and corresponding registry conditions; free-text keys require nonempty substantive answer, sufficientness checklist and user's explicit judgement, with obvious vague/conditional answers kept open. This does not guarantee semantic sufficiency; show user-attested label. An answer like “probably 3 pages” remains Unclear even if ticked. A partial answer may add confirmed atomic fact but open remaining decision; acknowledgement required before superseding conflict with original. If unresolved conflict remains, do not mark Confirmed. No model call during edits.

**Atomic transitions:** install matching attempt; new review discards after consent; edit/add/downgrade/remove; attest answer; change profile; customize/reset question; clear. Every transition re-derives decisions, witnesses, rankings and exports. Pending attempts invalidated on reset/profile-source-changing new review; ignore out-of-order result. Dirty beforeunload warning best effort; clipboard copy failure selectable text.

## 4. Competitive algorithms and projection

### 4.1 Evidence Lock (F10)

Exact resolver baseline mandatory; P1 adds §3.4 delta and source highlights. UI shows verbatim raw quote, status, category, interpreted owner/modality and reason. Confirmed typed count/date optional secondary display checked against source. In confirmed export use raw quote or explicit typed value tied to raw quote, provenance marker, no speculative rewording. User-source and client-attested input distinctly labelled.

### 4.2 Ambiguity Witness (F11)

Template-first high-impact (weight 3) applicable unresolved keys; deterministic pairs only where compatible with known constraints. Context from actual explicit source detail (e.g. bakery site + form), not invented business knowledge. For optional model proposals, consume only same extraction envelope; enable based on dev evidence/latency, no second call.

| Unresolved decision | Pair generation guard |
|---|---|
| Page count/list | Single page vs multiple pages, only if neither bound nor list already settles it; both retain stated known features; reject alternatives violating fixed count. |
| Feature boundaries | Limited scope including stated features vs scope with additional *unspecified* agreed features later, not named invented requirements; concrete choice is whether scope is confined to listed functionality. Suppress if too abstract to be useful. |
| Content ownership | Client provides remaining materials vs builder prepares them, only if ownership unsettled and neither conflicts with explicit obligations. |
| Timing | Fixed client-selected delivery date vs flexible delivery window only if timing flexibility itself unresolved; do not invent dates. “ASAP” may be urgent, so do not propose flexibility against explicit urgency; suppress if no compatible pair. |
| Acceptance | Review required stated features vs review those plus explicitly client-defined acceptance tests/outcomes, only if acceptance decision unresolved; suppress generic tautologies. |

Every pair identifies decision ID, differing choice and qualitative consequence; reject duplicate/unspecific pairs, incompatible numbers/exclusions/owners/deadlines or unknown context. If plausibility cannot be reasonably supported, no pair (count missed eligible key in benchmark). Two hypotheses always visibly labelled neither confirmed; no export as commitments or questions. Show up to three initially and expandable all valid pairs; evaluate all eligible decisions. Revalidate after edits/resolution/profile changes. No false claim that templates or model verify complete semantic compatibility.

### 4.3 Question Coverage (F12)

Build singleton neutral question per unresolved applicable decision from registry, plus small curated combined candidate set only for closely related keys. Examples: “What dates should the draft and final launch be ready by?” covers validated `deadline:draft` and `deadline:launch` if both open; “Which pages/screens and must-have functions make up the full scope?” covers page and feature boundaries; “Who supplies remaining text/images and when must they be available?” covers content decision (do not count deadline unless wording explicitly asks delivery date, not content availability).

```text
uncovered = applicable unresolved IDs (include needs_review)
selected = []
while selected.length < 5:
  gain(q) = sum(weight(d) for d in intersection(q.covers, uncovered))
  choose maximum gain, tie-break # uncovered weight-3 IDs desc,
    text length asc, then stable lexical ID
  if gain <= 0: break
  add q; remove its mapped IDs from uncovered; remove q from pool
return selected, uncoveredCritical, remainingQuestions
```

Stable IDs and ordering; deduplicate equivalent text/key coverage; no question falsely covers unrelated ID; show remaining blockers and why rank. Greedy heuristic not globally optimal. User override text stored separately; mark coverage unverified and remove its contribution from displayed verified coverage, show affected blockers, reset to canonical generated wording. On resolved/changed keys drop stale override or explicitly ask user to reapply; no stale mapped coverage. Other generated questions re-rank. Default benchmark excludes custom overrides.

**Illustrative algorithm test (not result):** six open critical decisions: page/scope, features, acceptance, content, draft deadline, launch deadline. Five singleton picks can cover at most five (5/6). Correctly worded combined draft/launch question covers two, then four singleton picks can cover all six (6/6). Test both priority-sort singletons and same-pool sort by max weight (without marginal overlap) vs greedy; include overlapping combined mappings to expose duplication. Report when greedy does not beat sort. Judge can inspect selected IDs/gain and actual question wording, no inflated self-coverage.

### 4.4 Output projector

Pure selectors over current ledger: project/outcome, confirmed scope/features, stated constraints, deadlines, client dependencies, exclusions/optional wishes, acceptance, applicable unresolved fields, source/provenance notes. Separate confirmed required builder checklist; checkboxes optional local progress only if not confusing with confirmation (omit interactive completion in MVP). Never include witness as commitment. Plain-text formatter shared by preview and copy; maintain literal quote and provenance label including user-attested answers. Questions copy top five sendable text, not internal scores/hypotheses; remaining questions visible and separately selectable. No duplicate audience-specific brief format. Copy denied → selectable text with error. No automatic client communication.

## 5. API and runtime contracts

**POST /api/review** (same-origin HTTPS, JSON, no-store) request: `{request: string, profile: "auto" | "website" | "simple_app"}`. Validate strict fields, non-whitespace, ≤8,000 JS UTF-16 units, ≤64 KiB actual transport bytes; don't trim stored source. Check Content-Length when supplied then bounded stream read; unsupported content-type 415, malformed/unknown 400, over cap 413. Reject before any paid call. No request-supplied endpoint/model/key/prompt/temperature.

```ts
type ReviewResponse =
  | { ok: true; review: Review;
      meta: { reasonCode?: "MODEL_DISABLED" | "PROVIDER_TIMEOUT" |
        "PROVIDER_UNAVAILABLE" | "MODEL_INVALID" | "MODEL_REFUSAL" |
        "OUTPUT_CAP"; ruleVersion: string } }
  | { ok: false; error: { code: string; message: string; retryable: boolean } };
interface Extractor {
  extract(input: {source: string; segments: unknown[]; profile: Profile;
    registry: unknown[]}, signal: AbortSignal): Promise<unknown>;
}
```

`segments`/registry in actual code typed to explicit structures from §3.1–3.3; server-only provider config. Candidate envelope §2.1. Review includes exact source for response match, stable ID, mode, analysisStatus, warnings and initial derived values. Full/complete means pipeline finished without known rejection/truncation, not all requirements settled.

| Status | Behaviour |
|---|---|
| 200 full/complete | Valid canonical review; user can correct. |
| 200 full/partial | Independently valid rows; quarantine warnings, cap/partial reason. No false completeness. |
| 200 basic/degraded | Provider timeout/quota/refusal/invalid envelope/disabled; shared Basic Review, no machine-confirmed rows; explicit banner and reason. |
| 400/413/415 | Input validation; no provider invocation. |
| 429 | App rate limit; safe retry message, local Basic Review available. |
| 500 | Unrecoverable safe error, no raw content/stack/provider error; local fallback. |

Client validates response schema, current attempt ID and raw source. On network error/timeout/bad response use local Basic Review; if existing dirty review remains, user chooses replacement. Abort browser request and ignore stale result regardless of remote cancel success.

**Model limits:** initial 30 atomic candidates, ≤3 refs each, 6 optional hypothesis seeds, bounded subject/quote (e.g. 1,000 chars) and text lengths, start max completion ~3,000 tokens, compact schema without redundant proposedText; measure actual usage/finish reasons. Input cap stays 8,000 UTF-16. If cap reached or provider stops for length or model flags incomplete, explicit partial warning or Basic if envelope invalid; never infer completeness from cap. Provider abort 20s, route fallback target ≤25s normal conditions, client timeout slightly longer; host configured/tested longer than route budget. No hidden retry. User may explicitly retry (one paid call per attempt); cost/remote cancellation not guaranteed.

M0 tests max-length stress; if unable, shrink completion schema/disable optional model hypotheses/select faster viable provider, not accepted input limit or contractual latency target. Safe partial/basic for pathological long cases; report as misses against target and recall. If full acceptable review cannot be produced on normal/max-length stress in planned constraints after mitigation, spike gate fails; explicit decision needed. No false performance claim.

## 6. Repository, testing and security

```text
app/page.tsx, app/layout.tsx, app/globals.css
app/api/review/route.ts
components/{request-form,review-workspace,source-pane,finding-editor,
            question-panel,witness-panel,artifact-preview}.tsx
lib/domain/{schema,evidence,guard,profiles,decisions,questions,witness,
            project,basic,session}.ts
lib/server/{config,provider,prompt,review-service,abuse}.ts
tests/unit/     tests/integration/     tests/e2e/     tests/fixtures/
evaluation/{cases,gold,results,run.ts,score.ts}
.github/workflows/ci.yml
README.md     docs/decisions-and-disclosures.md     docs/test-report.md
.env.example  .gitignore  package.json  package-lock.json
```

No placeholder services, folder proliferation or redundant architecture docs. Combine related pure modules if smaller while preserving dependency boundaries. TS strict, runtime schemas, supported Node pinned after actual host check; npm CI/lockfile. Scripts dev, lint, typecheck, test, test:e2e, build, eval. CI deterministic not paid API dependent. Live smoke manually/explicit CLI after deployment. Timestamped commits/actual test results, no fabricated dates.

### 6.1 Security and reliability controls

| Risk | Control and check |
|---|---|
| Secret leakage | Server-only provider/env; inspect browser bundle, logs, errors, repo; no NEXT_PUBLIC API key. |
| Prompt injection | Fixed prompt, raw text inert/untrusted, no tools; validate schema/evidence; adversarial fixture. |
| XSS | React escaped text and safe highlights, no raw HTML execution; script/markup test and plain export. |
| Abuse/spend | Body/token caps, one call/deadline, host-managed rate limit or restricted full-mode access, provider budget/quota. Verify real deployed control with approved synthetic test that cannot incur excessive spend; local counter not global serverless protection. |
| Cross-origin | Same-origin endpoint, no permissive CORS, validate Origin if supplied against allowed deployment origin. Not a substitute for abuse control; no invented security guarantee. |
| Privacy | Notice actual selected provider terms/retention/training, no raw data persistence/logging/cache/analytics. Warn users not to paste confidential client text. Only consented/anonymised or synthetic evaluation. |
| Partial/refusal/timeout | Shared Basic Review mode or valid partial, report reason, no unsupported confirmation. No remote cancellation guarantees. |
| Stale/dirty state | Attempt IDs, abort/ignore, explicit replacement/reset consent, best-effort leave warning, no restore promise. |
| Malformed/oversize | Strict bounds/enums, row quarantine with warnings, safe HTTP status, no paid call on invalid request. |
| Semantic mismatch | Exact evidence + conservative mapping/context checks, no free paraphrase, human review and holdout. Residual risk disclosed. |

Configure actual host controls in M0 (e.g. rate rule plus provider hard budget, or host-native restricted judge link, public Basic Review). Verify current provider/host configuration rather than relying on reviewer tier-limit claims. Starting rate target 5 full attempts/minute per host-supported client key, adjustable to quota. If unavailable, do not expose unrestricted paid endpoint; choose protected full-mode judge access and public manual mode. Reserve judging quota/spend after evaluation; if unable to afford required calls, escalate rather than fake output. No hidden extra provider.

### 6.2 Test seams and core verification suite

- Vitest pure domain tests use synthetic raw strings/expected spans, typed values, registry applicability, contradictory/independent milestones, wrong keys, role/modality, projection and reducer lineage.
- Service/route integration injects server adapter with fake structured response/error/refusal/timeout; assert one/zero paid-call intent, status response, redacted errors. Never public production mock switch.
- Playwright intercept /api/review for deterministic response states; assert UI workflows, no need to configure fake provider from browser. Real production route separately smoke tested on fresh input, host access and actual abuse configuration.
- Browser 360/768/1440 widths, keyboard/focus/labels/live status/contrast, copy success and denial, source selection/highlight. Manual smoke plus automated checks where practical.
- PRD §10 every edge case, plus hard-wrapped quotes, wrong key, model refusal, max length/finish reason, mixed script, repeated occurrence, deployed rate control, dirty destructive retry, profile change, custom-question reset. Test all existing cases, not drop required cases for speed.

Named test families for traceability: T01 input/raw/source; T02 provider/schema/route; T03 evidence/status; T04 profiles/registry; T05 reducer/projection; T06 clipboard; T07 fallback/timeout/refusal; T08 edit/attestation; T09 stale/reset; T10 extended evidence/conflicts/highlight; T11 witness validity; T12 rank/cap/ties/coverage; T13 resolution/custom edit; T14 benchmark protocol; T15 optional revision compare; T16 download; TN1 latency, TN2 reliability, TN3 privacy, TN4 security, TN5 accessibility, TN6 responsive, TN7 build, TN8 explainability, TN9 cost, TN10 reproducibility. Tests are planned IDs, not completed evidence.

## 7. Evaluation, ablations and gates

### 7.1 Dataset and staffing

Retain **40 requests: 10 dev, 30 holdout** (approved PRD §12). Use short but representative synthetic/consented anonymised requests across websites/apps, explicit/terse/conflict/optional/negative/relative date/adversarial cases. Include hard-wrap and wrong-key/refusal fixtures. Two unsupported-language stress inputs may be additional separate cases, not silently replacing English supported holdout. Gold labels atomic facts/modality/owner/actual spans, applicable decision/context/criticality, uncertainty and witness eligibility. Independent second reviewer where reasonably obtainable, ask another person for a few independent holdout prompts; reconcile disagreements before freeze. Solo contribution unchanged; disclose reviewer role and single-reviewer limitation if only one. Avoid test author seeing hidden answers while tuning by holding out cases and gold from tuning agent.

Rubric first, dev labels before M0 spike, holdout label/freeze before candidate tuning on final set. Only do labelling before official build window if event explicitly permits planning/research work; no product implementation/evaluation runs outside permitted window. Full all-method semantic scoring is labour, not an automated checkbox.

### 7.2 Runs and independent improvement measurement

1. Freeze same-model conventional brief prompt baseline (reasonable scope, questions, brief, comparable output budget, no intentionally weak prompt).
2. Freeze actual provider/model/prompt/token limits/registry/rule versions and candidate commit. Run 30 holdout each method once = 60 live outputs plus dev/spike calls. Use raw model candidate outputs in replay (same candidates for P0/P1). Failure/basic counted as misses where relevant; preserve warnings.
3. Compare unedited machine outputs, blind order where possible. Human semantic support, modality, ownership, correct keys, recoverable facts, pair validity and actual question text coverage; exact anchors structural automated. Baseline anchor N/A if none. A model grader alone not proof.
4. Isolate named improvements in **offline replay** of candidate raw envelopes, not exposed runtime toggle:
   - **Evidence Lock:** frozen M2 P0 guard version vs M3 guard delta. Metrics unsupported confirmation, fact recall, guard-specific cases and rejected/quarantined counts. Retain structural safety in both; no artificially disable exact anchor to manufacture advantage.
   - **Ambiguity Witness:** no-witness P0 vs contextual template/pairs P1, coverage and valid pair count, violations and zero commitments leak. If optional model seeds enabled, report template-only vs template+seeds using same envelope.
   - **Question Coverage:** P0 singleton priority sort, same pooled candidates static priority sort, greedy marginal coverage. Actual asked critical keys vs gold, top-five counts/uncovered, inspect overlap fixture. If no gain, report honestly.
5. Use one scoring sheet with case ID/method, fact matches/unsupported/missed, anchor integrity, valid witness coverage, critical key coverage, duration/mode/usage and notes. Semantic ablation review adds work even if zero paid calls; prioritise changed outputs and record unchanged.
6. Store test data/privacy-safe outputs, hashes, model config, prompt, rule/profile versions, split and annotator details. No raw production inputs. Holdout once; after fix, preserve original failed results, label rerun exploratory or new independently labelled fresh set. No tuning on holdout then claiming unbiased score.
7. Usability target 5–8 consenting users, comparable manual vs assisted tasks with actual accuracy/time and counterbalanced order if feasible. If unavailable, structured self-testing + actual user sample disclosed; no fake testimonials.

Evaluation CLI `eval --split dev|holdout --method baseline|candidate|replay`, source/config hash and counts. Structural checks automated; manual semantic annotations import and aggregate. No automated self-grading guarantee.

### 7.3 Thresholds and release policy

| Metric / gate | Target (unchanged PRD) | Treatment |
|---|---|---|
| Exact evidence | 100% machine Confirmed valid exact spans, nonempty denominator | Binary structural blocker, fails on any. |
| Unsupported confirmation | 0 unsupported/contradicted machine Confirmed on frozen holdout | F10 binary quality gate; any failure must fix/narrow or explicitly report not passed. Smoke/demo unsupported fact also blocks production full-mode release. |
| Explicit fact recall | ≥90% gold explicit recovered with correct meaning/modality/owner | Report actual numerator/denominator including failures, not substitute precision or return nothing. |
| Correct key mapping | Spike diagnostic ≥90% correct mapped gold facts; holdout report | Not a new PRD gate; validates contract. |
| Witness coverage | ≥80% eligible high-impact gold decisions have valid pair; zero hypothesis leakage | Coverage target measured; leakage binary blocker. |
| Critical top-five coverage | ≥85% gold critical unresolved decisions actually asked | Semantic scoring; coverage missed is a failed quantitative target, not silently passed. |
| Performance | Local update ≤150ms; live p50≤8s p95≤20s over ≥30 representative calls; fallback≤25s | Record full-only latency + partial/basic/failure counts and all-attempt latency; abort not full success. Misses disclosed. |
| Usage | 5–8 users target all complete, ≥30% median time benefit vs manual without lower accuracy | Report sample/study limitation, never claim if not run. |
| Cost/reliability | One paid call/review, no edit calls; measure actual cost, mode counts | Binary call-bound/safety; operational/cost metrics actual. |

**Binary release blockers:** invalid anchors, unsupported confirmation observed in smoke/holdout, false user provenance, optional/excluded/hypothesis promoted to checklist, stale cross-request data, broken deployed P0, unhandled fallback, exposed secret, uncontrolled paid endpoint, critical accessibility/action blocker. Stop, fix or conservatively narrow unsafe feature; if unresolved deploy manual-only/protected safe path and explicitly report full-product gate not passed. A low recall or missed witness/question target may be reported honestly as incomplete quantitative quality, but do not label all acceptance criteria satisfied. No claim of general perfect semantic accuracy from zero observed. All denominators zero → N/A. Report baseline vs candidate and ablation actual evidence.

## 8. PRD traceability matrix

Module shorthand E=evidence/guard, P=profiles/decisions, S=session/schema, O=project, Q=questions, W=witness, A=API/provider/service, B=basic, U=UI, V=evaluation. Milestones defined in Part III. Each row lists the minimum exact verification; include PRD §10 adverse cases.

| PRD | Priority | Requirement / measurable check | Module | Tests | Milestone |
|---|---|---|---|---|---|
| F01 | P0 | Blank/over 8k rejected; exact raw string retained | S/U/A | T01 | M1/M2 |
| F02 | P0 | One structured call, atomic category/modality/owner, invalid candidate cannot confirm | A/S/E | T02 | M1 slice, M2 complete |
| F03 | P0 | Three labels; exact evidence for confirmed, unclear quote where present, missing not stated | E/P/U | T03 | M1/M2 |
| F04 | P0 | Applicable profile, settled fields no duplicate missing, neutral questions/full remainder | P/Q/U | T04 | M2 |
| F05 | P0 | Edit/add/remove/reclassify and derived brief/confirmed mandatory builder checklist; unresolved retained | S/O/P | T05 | M2 |
| F06 | P0 | Independent editable questions/brief/checklist copies, denied clipboard fallback | O/Q/U | T06 | M1 slice, M2 complete |
| F07 | P0 | Explicit basic on refusal/timeout/invalid/network; manual review/edit/copy; retry preserves edits | A/B/S/U | T07 | M1 basic, M2 complete |
| F08 | P0 | Any substantive edit invalidates machine provenance; real span or attested answer; original reference | S/E/O/U | T08 | M2 |
| F09 | P0 | Reset/consent; stale request cannot overwrite new session | S/U | T09 | M2 |
| F10 | P1 | Advanced context guards, exact highlight, no unsupported holdout confirmation | E/U/V | T10, T14 | M3, M4 |
| F11 | P1 | Valid labelled pair ≥80% eligible; no commitment leak | W/P/U/V | T11, T14 | M3, M4 |
| F12 | P1 | Stable greedy ≤5, uncovered blockers, ≥85% gold critical coverage | Q/P/V | T12, T14 | M3, M4 |
| F13 | P1 | Attest sufficient key only; incomplete/conflicts open; witnesses/questions recompute; custom reset | S/P/Q/W/U | T13 | M3 |
| F14 | P1 | Versioned split, labels, same-model comparison, ablations, cases and honest report | V/E/P/Q | T14 | E0/E1/M4 |
| F15 | P2 | Revision comparison, previous/current values/provenance; no auto commitment | S/U | T15 if authorised | Deferred |
| F16 | P2 | Text/MD download uses projection, no hidden metadata, readable | O/U | T16 if authorised | Deferred |
| N01 | All | 150ms local; 30+ calls latency p50≤8/p95≤20, fallback≤25 target | A/O/V | TN1 | M0 spike, M4 |
| N02 | All | Error/429/JSON fallback, no stale/unhandled UI crash | A/B/S/U | TN2 | M2/M5 |
| N03 | All | No raw persistent storage/logs; provider notice; clear session | A/S/U | TN3 | M0/M2/M5 |
| N04 | All | Server key, bounds, host access/budget, inert markup/injection | A/E/U | TN4 | M0/M1/M5 |
| N05 | All | Keyboard labels/focus/contrast/status, accessible errors | U | TN5 | M2/M5 |
| N06 | All | 360/768/1440, no overflow, evidence accessible | U | TN6 | M2/M5 |
| N07 | All | Typed modules, lint/typecheck/tests/build, README | S + all | TN7 | Every M |
| N08 | All | Reason/evidence, connected questions, hypotheses labels, source vs attested export | U/E/Q/W/O | TN8 | M2/M3 |
| N09 | All | One bounded paid call, no edit calls, budget and measured cost | A/S/V | TN9 | M0/M2/M4 |
| N10 | All | Frozen model/prompt/rules/split config, honest nondeterminism | V/A | TN10 | E0/E1/M4 |

---

# Part III — Complete revised implementation plan

## 9. Budget, phase ordering and round mapping

The previous 37–52 hours omitted material evaluation labour. Independent review correctly estimates 40 labels × 15–30 min = 10–20 h and 60 output scores × 10–15 min = 10–15 h; together 20–35 h for primary labelling/scoring. Additional independent reviewer time is not assumed free or counted as solo team's engineering capacity. Ablation semantic review of changed outputs, dev trials, usability, polish and deployment also need explicit time.

**Revised estimates (focused owner hours; not calendar duration):**

| Lane / gate | Owner effort | Notes |
|---|---:|---|
| E0 dev rubric/10 labels | 2.5–5h | Before M0 spike; planning labels outside window only if permitted. |
| M0 feasibility & protected preview | 5–7h | Resolver, provider/host spike and working scaffold. |
| M1 thin deployed live P0 slice | 5–7h | Before complex editor. |
| M2 complete P0 | 9–13h | Hard gate, live full review plus manual fallback. |
| M3 minimum all P1 + feedback | 8–11h | Three named features, resolved answer loop, dev tests. |
| E1 remaining 30 labels & freeze | 7.5–15h | Can prepare research labels earlier if allowed; no holdout tuning. |
| M4 final benchmark / scoring | 14–21h | 10–15h primary semantic scoring + 4–6h runner/replay/changed-output scoring and reporting. |
| U1 usability | 3–6h | 5–8 users where available, includes notes; calendar recruitment extra. |
| M5 release/QA/demo | 7–10h | Protected final engineering reserve, no P2. |
| **Total** | **61–95h** | 34–48h M0–M3/M5 engineering + 4–6h eval/replay engineering + 20–35h primary labels/scores + 3–6h usability. External reviewer extra, no promise. |

Arithmetic: 2.5+5+5+9+8+7.5+14+3+7=61; upper 5+7+7+13+11+15+21+6+10=95. Estimate assumes AI-assisted development but real tests/scoring performed. Re-estimate after M0/M1 observed pace; if evaluation outputs much longer, increase not hide cost. M5 7–10 hours is ~21% of product engineering lane (M0–M3/M5), plus testing throughout and M4 evaluation separate. Reserve this capacity regardless of other slip. User recruitment/reviewer calendar time may be longer.

**Sequential dependencies:**

```text
Spec freeze (this document, no code)
 -> E0 rubric/dev gold
 -> M0 resolver/spike + hosted protected scaffold
 -> M1 deployed thin live slice
 -> M2 complete P0 HARD GATE
 -> M3 all three P1 minimal + integration/feedback
 -> E1 holdout labels/freeze (prepare allowed research earlier)
 -> M4 evaluation/ablation/report
 -> U1 user walkthroughs (can schedule after M3, record actual)
 -> M5 harden + release + submission/demo
```

E0/E1 are data/evaluation activities, not code milestones; do not require runnable app before E0. Each engineering milestone leaves working app and green tests for current delivered scope. E1 can begin earlier as research preparation and be locked by candidate freeze; keep actual holdout out of tuning. M4 preliminary eval tooling built incrementally from M0/M3; final scoring follows freeze. U1 prior to final release; usability bugfixes after holdout must preserve benchmark transparency.

**Round mapping:** Round 1 plan completed separately. Fill official Round 2/3 dates and authorised work periods at M0 (do not invent). Round 2 target M3 completed: real P0 + minimal all three named P1 improvements and smoke evidence; if event date earlier, declare incomplete improvements honestly, protect P0. Round 3 target M5 with final testing/evaluation/roadmap. If Round 2 stage not used, no additional obligation. If build window <61 focused hours (or actual observed capacity), entire benchmark+product scope cannot honestly be promised at this estimate. Complete P0 first and escalate schedule/approved scope decision, not silent metric change.

## 10. Milestones: tasks, dependencies, artefacts and exit criteria

### E0 — Rubric and dev cases (2.5–5h)

**Depends:** official rules permission for planning/label work. No implementation before window.  
**Tasks:** write gold schema/rubric and 10 representative supported-domain development cases with expected facts/modality/owner, key contexts, critical decisions and eligibility; separate stress cases; label near-miss exact quotes, optional/excluded, contradictory milestones, hard-wrap, long input. Recruit reviewers/users and request independent prompts where feasible.  
**Deliverables:** dev manifest, labels, scoring rubric, planned holdout split criteria, interview consent plan; actual time used.  
**Gate:** labels exist before spike; no holdout tuning; synthetic/anonymised only; reviewer availability documented. This is data preparation, not a working product claim.

### M0 — Technical risk spike and protected deployed scaffold (5–7h)

**Depends:** authorised start, E0, API credentials/host access.  
**Tasks**
1. Scaffold Next.js/TS/Tailwind, Git lockfile, scripts/setup, strict Zod schemas, reusable exact resolver and raw-segment tests before provider call. Minimal manual scratch UI validates input and copies source; honest “manual only / scaffold” state.
2. Build compact CandidateEnvelope and fixed versioned minimal prompt based on closed keys/contexts. One or max two available models, real timed dev cases and max-length synthetic input. Compare anchored recall, at least correct keys, polarity, schema, usage, truncation, refusal and latency. Record actual results, not simulated.
3. Verify selected provider privacy/training/retention policy and price/quotas; choose model/config only if appropriate. Confirm actual host duration/environment/runtime/access controls. Deploy HTTPS preview with paid endpoint protected or disabled; do not expose secret or unrestricted model.
4. Set official round dates and available hours, revise estimate, reserve evaluation and judge quota. Start dev test runner skeleton/score sheet; no feature polishing.

**Spike acceptance (engineering thresholds, not new PRD guarantees):** ≥9/10 valid envelopes; ≥80% supported dev explicit fact recall with baseline conservative resolver/guards, ≥90% correct mapped keys on recovered explicit facts; zero observed polarity inversions or invalid anchors promoted; no semantic unsupported smoke confirmations; record denominator/failed cases. Dev latency target p50≤8s, p95≤20s with modes reported (small sample provisional), max-length stress attempt inside timeout with useful valid full/partial response and no safety loss; if partial, quantify missed facts, do not call stress passed as full success. A provider failing repeatedly on representative input, quota, privacy or stress is a blocker—not solved by claiming fallback succeeded. Refine schema/optional witnesses/model once on dev, choose viable alternative if available; if still failing, pause/escalate and maintain manual mode.

**Deliverables:** deployed protected/disabled-preview runnable scaffold, tested resolver, labelled spike results, selected model or documented blocker, host/access/privacy decision, actual pace/round schedule.  
**Verification/gate:** tests/source checks/build; access deployed preview; server-only secrets; actual provider smoke + rate/budget/access check; record result. No M1 live work without viable provider/secure host path. If unavailable, honest manual scaffold only, decide replan.

### M1 — Thin deployed live P0 slice (5–7h)

**Depends:** M0 resolver/viable model/deployed preview.  
**Tasks:** thin POST route with bounded parse, access/rate protection and real adapter; one call, exact anchors, candidate schema/quarantine, minimum baseline polarity/typed/key/conflict controls (no unsafe shortcut), immutable source display with statuses/reasons; basic registry subset refined in M2, basic response on failure using shared module; simple confirmed/unresolved brief copy. Client attempt ID/loading/error and source equality. Live deployed actual input, not canned sample. Route/service/Playwright intercept test seam.  
**Deliverables:** deployed paste→actual model→anchored statuses→draft copy, manual fallback labelled; test smoke.  
**Acceptance:** fresh synthetic request returns real output; valid anchored explicit fact, unclear ASAP and relevant missing field; invalid/refused provider becomes labelled basic; no false mandatory negative or wrong source; one invocation; preview/copy consistent; deployed rate/access protection verified; test/build/lint.  
**Gate:** deployed thin slice works safely, including negative/optional fixtures and provider error. Editing, multiple artefacts and full profile still intentionally incomplete. No claim P0 complete. No P1.

### M2 — Complete end-to-end P0 (9–13h)

**Depends:** M1 thin slice, stable contract and provider.  
**Tasks**
1. Finish registry table, Auto/fallback and local profile correction, per-key sufficiency/partial findings; P0 neutral singleton questions first five + remainder.
2. Canonical reducer/immutable ledger, manual real span selection (keyboard-accessible exact segment/quote selection as well as pointer selection) and acknowledgement, user draft and attested answer with conflict acknowledgement; meaningful edits never machine-source. Preserve original/superseded context.
3. Complete confirmed-only checklist and brief, question editing and independent copy/fallback; unresolved placeholders, provenance, dependencies/exclusions/optional section.
4. Full shared Basic Review manual edit/copy, explicit mode/errors, retry/discard/reset, stale response handling and dirty warning. No machine confirmation in basic.
5. Responsive minimal UI and evidence quotes; accessible status, input and actions. Integration tests for schema/partial/bounds/refusal/timeout; domain tests all P0 invariants and Playwright full flow.
6. Freeze P0 guard/ranking/reference config for later replay, record dev outputs. Re-deploy and real fresh review.

**Deliverables:** F01–F09 fully working live P0 including fallback; frozen P0 replay reference, tests and deploy commit.  
**Acceptance/hard gate:** real deployed paste → confirmed/unclear/missing + exact quotes → edit/reclassify/add/attest/resolve as appropriate → brief/checklist/questions copy independently; basic mode user manual confirmation via real spans works; no unsupported confirmed smoke, no optional/excluded mandatory checklist, no false provenance, no stale review. All P0 trace tests incl retry/error/copy denied; build and CI pass.  
**Do not start P1 until P0 hard gate passes.** If semantic concern remains, narrow machine confirmation conservatively, show uncertainty, record recall loss.

### M3 — Minimum all three P1 improvements and feedback loop (8–11h)

**Depends:** M2 hard gate.  
**Tasks** (deliver small version of each before polishing any)
1. P1 Evidence Lock delta (§3.4) and exact click-to-highlight; contextual conflict/dedup/qualifier checks. Retain baseline structural safety.
2. Template-first witness engine with compatible evidence-linked choices, high-impact card label/qualitative consequence; optional contextual seeds only if dev benefit and latency. Reject unsupported pair.
3. Question registry combined templates, greedy weighted coverage, ties/cap/uncovered and rank explanations; demonstrate 6 critical/5 slots fixture; retain full list.
4. Resolution loop: safe client answer, sufficient key only, supersession, witness removal, rank recompute; customised question coverage invalidated/reset. No model on edits.
5. Run dev tests all F10–13, adverse fixtures and same-envelope replay prototype. Re-deploy; round 2 demo and actual contribution/results note if scheduled.

**Deliverables:** three named improvements working together, F13 integrated, dev ablation prototype/test results, usable deployed product.  
**Acceptance:** evidence contextual highlighting and conflict examples; witness alternatives plausible/explicit not confirmed, no checklist leak; selected≤5 stable greedy, actual semantic coverage mapping/uncovered blockers; explicit answer removes only corresponding witness/decision and reranks; uncertain answer remains open; custom edit unverified/reset. No P0 regression; unit/integration/E2E/build.  
**Gate:** Round 2 target readiness with real minimal implementations, not final holdout quality claim. No extra feature polishing until all three demonstrated.

### E1 — Complete holdout labels and freeze (7.5–15h)

**Depends:** E0 manifest; labels may be prepared earlier if allowed, but final split/config freeze before M4; no holdout tuning.  
**Tasks:** remaining 30 cases with gold labels, review independent contributions/annotator differences where feasible, fix annotation rubric ambiguities before examining outputs, hash split/config/model/rules/commit, ensure supported scope and stress assets separated. Prepare safe anonymised result storage. Book judge quota.  
**Deliverables:** 40-case manifest, 10/30 split, gold annotations/reviewer provenance, frozen candidate and baseline config.  
**Acceptance:** all 40 labelled (or clearly document inability, not lower target by default); holdout unseen by tuning process, independent review actual status stated, no private raw chats.  
**Verification:** count/hash manifest, label completeness, rubric consistency; record freeze commit. If time insufficient, escalate PRD change or reduced exploratory pilot with incomplete F14 explicitly reported.

### M4 — Reproducible evaluation and ablation (14–21h)

**Depends:** M3 full P1, E1 frozen split/model/config, quota.  
**Tasks:** finish runner, baseline+candidate 60 holdout live runs, store results/usage/modes/latency; structural checks and human semantic score sheet, reviewer reconciliation; replay same-envelope P0 vs P1 guards, witness off/on and template/model variant where relevant, static vs greedy ranking; score changed outputs with human rubric, record actual denominators and fail cases. Freeze report/test evidence; no holdout tuning. If gate fails, preserve initial report, narrow/fix safety and report fresh or exploratory results accurately.  
**Deliverables:** executable evaluation CLI, frozen configs, privacy-safe outputs, actual metric table and ablation comparisons, failure analysis, transition to release.  
**Acceptance:** F14 runner reproducible, all cases accounted for including basic/failures, structural and semantic labels separate, 30+ representative call timing with full/partial/basic counts; actual targets met or missed explicitly. Unsupported confirmation or anchor/provenance leak blocks full-mode release until fixed; no faked scores.  
**Verification:** reproduce a small recorded replay from saved envelopes; check denominators and scoring rubric/manual labels, compare outputs/cost/status; test/build remains green. App unchanged/working unless documented fix.

### U1 — Usability validation (3–6h)

**Depends:** deployed M3 or later; schedule recruitment E0/M0.  
**Tasks:** 5–8 consented users if available, comparable manual/assisted tasks, observe completion/time/fact correctness and confusion; counterbalance order where feasible; anonymise notes, prioritise blocking UX issues. If fewer/no users, record actual count and structured self-test; no false claims.  
**Deliverables:** actual user-study notes, counts/metrics/limitations, targeted issues.  
**Verification:** matched task records, actual time/accuracy and consent; report missed target if insufficient. No subsequent tuning on holdout via user data.

### M5 — Release, polish, deployment, submission and demo (7–10h protected)

**Depends:** M3 working app, M4 actual report, U1 observations if available.  
**Tasks**
1. Fix critical defects from tests/evaluation with transparent post-freeze protocol. Run full CI/E2E, responsive 360/768/1440, keyboard/focus/labels/contrast, copy denial and deployed rate/access/refusal/basic tests. Maintain frozen results history.
2. Polish review hierarchy/status/source interaction, evidence highlight, error notices, mobile. No decorative features or versioned docs overhead.
3. Verify host protections/provider budget and quota reserve, secrets, actual provider privacy notice, no storage/raw logging. Deploy known-good commit; live fresh request full + explicit Basic Review; verify no unsupported or leakage in smoke. Test actual URL/judge access from clean browser.
4. Complete README/setup, architecture decisions/disclosures and test report; actual participant/AI/reused-material/licence disclosures, limitations, roadmap; explicit stage submission checklist and working repo/link. Rehearse 3-minute demo, record real labelled backup video if permitted; outage path below.
5. Verify event requirements/deadline and submission contents. Record actual commit and delivered vs missed gates.

**Deliverables:** judge-accessible final product/repo, actual tests/evaluation/privacy/accessibility evidence, concise demo, submission materials and accurate solo contribution.  
**Acceptance:** binary release gates §7.3 pass; honest quantitative target statuses, no unsupported known smoke; deployed full path and manual outage path work; tests/build pass; actual links/permissions verified. If safety blocker remains, restrict unsafe feature/full mode, disclose gate failed; do not misrepresent as full completion.  
**Verification:** clean-browser manual demo, real provider smoke/cost/quota, deployment access and CI logs, report review. Release reserve protected; P2 excluded.

## 11. Explicit cut order and short-window decision

1. Defer F15/F16 P2 entirely. No extra download, comparison, login, persistence, extra UI framework.
2. Drop contextual model witness seeds if template-first meets meaningful coverage/compatibility; keep Witness feature and measure missed eligible ambiguities. Reduce animation/layout styling, not evidence accessibility.
3. Use minimal honest combined question templates (deadline pair and page/features); keep greedy, remaining blockers, semantic evaluation and custom invalidation. No fancy scores.
4. Consolidate docs/tests where overlap, not required cases; limit duplicate dev model trials after viable candidate. Keep final 7–10h release reserve or proportional ~20% actual engineering time.
5. Preserve all P0 including manual span selection and attestation, actual deployment/rate/budget, exact evidence, one call, fallback, copy. Keep all named P1 minimal. Never silently reduce 40-case target or claim ≥85/80/90 metrics without benchmark.
6. If available time/quota still below realistic plan, report which stage incomplete and request explicit approved scope/benchmark change. A reduced pilot (e.g. 6 dev/12 holdout and 2–3 walkthroughs) is acceptable *only* as separately labelled exploratory evidence or after PRD approval; it does not fulfil F14/40-case plan. Do not present fallback or pilot as complete submission.

## 12. Judge demo and deployment contingency

**3-minute demonstration:** fresh ambiguous request with negative/optional feature, explicit content role and vague timing → exact quote/status and no invented claims → contextual witness pair → greedy questions with coverage reason/remaining blockers → attest real client answer → provenance, scope and questions recompute without paid call → copy outputs → show actual benchmark/ablation and documented limitation.

Before judging, reserve sufficient provider quota/budget, check live link from clean browser, rehearse fresh synthetic input and explicit Basic Review. If live provider fails, show real source and labelled manual fallback; optional recorded real-run video (label date/model and recorded; only if event permits) demonstrates prior working flow, not a substitute for live full mode. Never fake successful AI output or hide quota failure. Submit actual links, source repo, evidence, participant details and contribution disclosures for applicable stages.

---

# Part IV — Remaining risks, assumptions and unresolved decisions

| Risk/decision | Status / owner action |
|---|---|
| Official build duration and Round 2/3 dates unknown | Blocking schedule confidence. Read official rules before M0, map stage dates, actual owner hours and allowed planning; no coding/spike until authorised. 61–95h is estimate not guarantee. |
| Provider availability, structured quality, 20s deadline/long request | M0 gate; choose viable model based on real dev tests, compact schema, stress and actual privacy/quota. If fails, narrow extraction safely or obtain approval to adjust targets; no fake full mode. |
| Hosting rate/access controls and budgets | Confirm exact plan/current docs/config in M0; restricted judge full-mode or public manual if uncontrolled. No unverified vendor entitlement claim. |
| 40-case labels and scoring burden | Explicit E0/E1/M4 budget; recruit independent reviewers where possible, disclose single-reviewer limitation; lower study only approved or incomplete pilot. |
| Semantic entailment and key mapping | Exact quote/typed/context guards reduce not eliminate risk; wrong-key/partial warning, conservative abstention, user correction and holdout. |
| Typed date/context interpretation | Explicit literal dates/milestones only; unknown context may overflag, safer than silently choosing. No year/date inference. |
| Witness compatibility/coverage | Templates contextual but limited. Suppress uncertain pair, optional same-call seeds only if useful. Measure all gold eligible; may miss target. |
| User attestation not independent truth | Explicit user judgement and structured sufficiency, separate provenance, unresolved conflict; cannot know client truly agreed. |
| User feedback/reviewer availability | 5–8 target not guaranteed; report actual consented sample and study limitations. No invented results. |
| Reload/session loss | Memory-only and dirty warning; copy before exit, no guarantee restore. Intentional privacy/scoping trade-off. |
| Expense and latency estimates | Provisional; measure token use, latency per mode/host; hard quota and judging reserve. No current pricing or actual performance asserted. |

---

# Part V — Final consistency and implementation readiness assessment

## 13. Cross-document check

| Check | Result |
|---|---|
| Product scope and target users | Matches PRD English website/landing/simple web app, one pasted request, editable brief, checklist/questions; no integrations. |
| Functional coverage | All F01–F16 traceable; F01–F09 hard complete P0; F10–14 named P1 and evaluation; F15–16 explicitly optional deferred. |
| Non-functional coverage | All N01–N10 included with measurable targets and test mapping. |
| Contract completeness | Candidate keys closed; typed counts/dates/context verified; raw anchor strategy exact; wrong-key/partial handling; decision sufficiency and output schema defined. |
| User journeys | Paste/inspect/correct/attest/copy, fallback, new review, Auto correction; immutable source, no stale state or false provenance. |
| Status/exports | Confirmed ≠ agreed/verified contract; exact source vs user-attested; required builder work only; unresolved and exclusions visible; witnesses separate. |
| AI and storage | One call/full attempt; no edit calls; no persistent database; shared Basic Review server and local route failure; bounded runtime/security. |
| Named improvements | M3 minimal all three after M2 gate; ablation baseline M2 frozen; exact anchors, witness validity, marginal coverage independently testable. |
| Evaluation | 40 cases 10+30, same-model baseline, independent review where possible, actual denominators and 5–8 users target preserved; no lowering without consent. |
| Milestone order | E0 before spike; M0 deployed protected scaffold; M1 deployed live slice; M2 full P0; M3 all P1; E1/M4/U1; M5 release. Working app each engineering exit. |
| Schedule | Owner estimates corrected 61–95h inclusive; evaluation labour explicit; official time unknown, no feasibility guarantee. |
| Integrity | Planning only, no implementation or claimed test/benchmark results, actual build history and AI help disclosed. |

**Release readiness checklist (future execution):**
- [ ] Event window/dates/capacity confirmed; provider and secure deploy preconditions verified.
- [ ] M0 feasibility gate passes; M1 protected deployed live slice works.
- [ ] M2 P0 hard gate (F01–09) passes before P1.
- [ ] M3 all named improvements and F13 loop pass regression tests.
- [ ] E1 frozen labels/split/config and M4 actual results/replay recorded; missed targets disclosed.
- [ ] U1 actual study/limitations stated; no fabricated users.
- [ ] M5 binary integrity/security/reliability gates pass; deployed full/manual, accessibility, official links/submit proof verified.
- [ ] CI/build and documentation, actual solo contribution/AI disclosures, limitations and stage requirements complete.

**Readiness rating (architectural judgement, not measured product score):** design and contract clarity strong; dependencies and test plan executable; schedule feasibility unverified until official hours/API/host/review support confirmed. **Ready for M0 when authorised; not unconditionally ready to promise full implementation timeline.** This resolves the review's critical schema and estimate flaws without weakening approved requirements. No implementation has been started.

**Instructions to coding agent:** use PRD v1.0 + this v2 plan as sole current engineering specification. Do not execute before explicit build authorisation. At each gate inspect existing repo, implement only scoped tasks, run tests and actual smoke, record commands/results/failures and stop before next phase if critical gate fails. If time, quota, semantic safety or acceptance constraints conflict, ask owner for a documented decision; do not silently rewrite PRD, skip tests, fabricate benchmark results or start P2.

