# BriefReady — ScopeProof
## Software Architecture & Dependency-Aware Implementation Plan

**Version:** 1.0 | **Date:** 1 January 2027 | **Owner:** Venuvikaas Vasudevan (solo developer)  
**Baseline:** Approved `BriefReady_PRD.md` v1.0; Round 1 proposal and its three named improvements.  
**Status:** Engineering specification, not a completed implementation. Begin coding and executing technical spikes only inside the official authorised build window.

> **Build strategy:** validate the model and evidence pipeline early, make the complete manual and live P0 workflow work first, then add Evidence Lock, Ambiguity Witness and Question Coverage. Ship a tested product before considering optional functionality.

## 1. Architecture decisions and scope

### 1.1 Technology stack

| Concern | Choice | Justification |
|---|---|---|
| Application | Next.js App Router + React + app-local TypeScript | One deployable application, shared types, UI and Node API; no separately hosted backend. |
| UI | Tailwind CSS + native semantic HTML/React components | Fast responsive development without custom design-system overhead. |
| State | React `useReducer` + pure selectors | Single session ledger, atomic transitions and testable projections; no global state library. |
| Runtime validation | Zod | Validate request, AI candidates, canonical response and runtime invariants; infer Typescript types from schemas wherever practical. |
| AI | One server-only structured-output LLM provider adapter | Linguistic extraction and contextual witness proposals only; no model-generated final brief. Select provider during the early technical spike. |
| Storage | In-memory browser state; no database | One pasted request, no account or persistence requirement. Avoid database security and migration burden. |
| Tests | Vitest + Playwright; Node/TypeScript evaluation CLI | Unit tests for pure algorithms, route/provider integration and actual user-flow E2E tests. |
| Deployment | Vercel or comparable managed Next.js host | One release unit, secrets and HTTPS. Confirm host runtime limits and abuse controls during spike. |
| Engineering | Git/GitHub, npm lockfile, GitHub Actions CI | Reproducible builds, timestamped commits, automated verification and judge-accessible source. |

Do not add FastAPI, Express, Redis, SQL, vector stores, authentication systems, queues, WebSockets, orchestration frameworks or model fine-tuning. If the host cannot enforce adequate public rate/budget limits, restrict paid analysis to judge-accessible protected deployment; keep the public manual mode usable. Do not solve access control by writing a full authentication system.

### 1.2 Architectural principles

- One application, one analysis endpoint, one canonical review session, one paid model call per explicit full-review attempt.
- Model output is a proposal; no trust in model status flags, coordinates, instructions, completeness claims or confidence scores.
- Deterministic logic controls evidence resolution, policy classification, decision applicability, ranking and exports. It cannot prove arbitrary semantic entailment.
- Basic review must work without the AI provider; if the user has already loaded the app, local review, edits and copy can continue without another network request. This is **not** a full offline/PWA installation guarantee.
- P0 includes baseline Evidence Lock, edit provenance and fallback safety; P1 strengthens them rather than deferring integrity.
- Prioritise an actually usable, judge-testable result; do not sacrifice user-facing clarity for architectural novelty.

## 2. System architecture and boundaries

```text
 BROWSER (untrusted client)
 ┌─────────────────────────────────────────────────────────┐
 │ RequestForm -> ReviewWorkspace -> ReviewReducer         │
 │                    |                       |            │
 │ Source / findings / editor       pure domain selectors  │
 │                    |              |       |       |     │
 │              provenance       decisions questions export│
 │                    |                       |            │
 │         Basic Review (local, rule-based)    Clipboard   │
 └───────────────────┬─────────────────────────────────────┘
                     │ POST /api/review (JSON; HTTPS)
 ┌───────────────────▼─────────────────────────────────────┐
 │ NEXT.JS NODE ROUTE (server trust boundary)               │
 │ input validation -> abuse gate -> segmenter              │
 │                         |                               │
 │               server-only provider adapter              │
 │                         | one bounded request           │
 │                 external LLM API                        │
 │                         | untrusted candidate JSON      │
 │ decode -> schema -> exact anchors -> semantic guards    │
 │        -> decision synthesis -> witness validation      │
 │        -> canonical review + warnings                   │
 │ Provider failure -> Basic Review response               │
 └─────────────────────────────────────────────────────────┘
 No persistent raw request store. No external actions/tools.
```

### 2.1 Component responsibilities

| Component | Owns | Must not own |
|---|---|---|
| RequestForm | Draft input, project profile selection, privacy acknowledgement, submit/cancel and basic-review action | Confirmation logic or rewriting source. |
| ReviewWorkspace | Original text, status grouping, evidence highlighting, edit controls, questions, preview, copy feedback | Independent copies of facts, model calls on edits. |
| Session reducer | Current review, revision, explicit user actions, provenance transitions, original source preservation, reset | Network secrets or arbitrary mutation of evidence. |
| API route | Parse bounded input, rate gate, generate review ID, enforce deadline, safe response/error mapping | Persistence, HTML rendering, sending client communications. |
| Provider adapter | Fixed prompt envelope, one structured extraction request, output/token limits, cancellation, metadata | Choosing confirmed status or calling arbitrary tools. |
| Evidence and guard modules | Exact spans, candidate classification, conservative conflict checks | Pretending exact quote guarantees semantic correctness. |
| Decision engine | Applicable decision keys, partial/sufficient resolution, priorities, uncertainties | Inventing features, estimating effort or claiming completeness. |
| Witness engine | Compatible hypothetical pairs for unresolved high-impact decisions | Adding new requirements or auto-promoting alternatives. |
| Question engine | Neutral candidate templates, weighted ranking and uncovered decisions | Mapping questions to unrelated keys or treating edited questions as verified. |
| Projector | Structured artefacts and one plain-text formatter used by preview/copy | Model-generated output, hidden assumptions or alternate state. |
| Evaluation CLI | Frozen datasets, baseline/candidate runs, structural checks, human semantic annotations, metrics | Real client logs, production use or self-graded semantic truth. |

**Dependency direction:** UI → domain; API → server application services → domain/provider; domain → schemas/types only. No domain imports from React, Next.js, provider SDK or server environment. Provider code in a server-only module. Tests import pure domain modules; integration tests inject test providers through a server-side service boundary (not a public route switch).

### 2.2 Authoritative review data flow

1. Browser validates request length but retains original string exactly. Start an analysis attempt with a unique local attempt ID; disable duplicate submits while pending. Request cancellation is best-effort; stale responses are ignored regardless.
2. Server parses bounded body and validates allowed profile; rejects abuse before model call. Assign review ID and deterministic raw clause spans.
3. Provider receives the exact request as untrusted data with segment IDs and structured candidate instructions. Bound token output and request timeout. No tools/function execution.
4. Server validates envelope, candidates, exact anchors and conservative classification. Failed candidates are quarantined or downgraded; never fabricate evidence. Generate decisions and compatible witnesses; partial or degraded coverage explicitly visible.
5. Client checks response schema, matching source and active attempt ID before installing. Initial review is read-only evidence plus mutable ledger working copy.
6. Domain selectors derive decisions, questions, active witnesses and brief from current revision. No model calls on local edits.
7. Copy actions use the same projection as preview. A new request or accepted destructive retry replaces session only after user confirmation; clear/cancel invalidates pending attempts.

## 3. Data model and database decision

### 3.1 No database (intentional)

The PRD explicitly rejects persistent client data, accounts and cross-device collaboration. No SQL schema, ORM, migration or write API is required. The logical schema below is the actual runtime data contract. It is ephemeral in browser memory and transient request memory on the server. Reload discards state; communicate this before review. No localStorage, cookies for request text, session replay or background draft sync.

Evaluation datasets and outputs are versioned local files in the development repository, restricted to synthetic or consented/anonymised content. They are not production user storage.

### 3.2 Canonical logical schema

Use runtime Zod discriminated unions with inferred TS types. The following extends the PRD's conceptual schema with explicit session revision and historical provenance representation.

| Entity | Required fields | Constraints/relationships |
|---|---|---|
| Review | id, source, profile, mode, warnings, findings, modelWitnessCandidates, ruleVersion | Exactly one original source per review; immutable. Mode full/basic; full can include partial-analysis warning. |
| Evidence | source='original', start, end, quote | Half-open JS UTF-16 range, exact substring equality, non-empty. |
| Finding | id, category, decisionKey, value, modality, owner, status, provenance, reviewState, reason | One atomic statement, unique ID; confirmed source records require valid spans. Multiple findings may inform one decision. |
| Provenance | machine_source(spans), user_source(spans), client_attested(answer, attested, supersedes), user_draft(note), none | Discriminated union; source-backed spans only original message. Missing has none. Attestation is user's assertion, not independent verification. |
| Decision | id, key, label, applicability, status, weight, findingIds, reason | Derived from current findings plus registry. Stable key/ID for profile; referenced findings exist or explicitly historical. |
| Witness | decisionId, possibilityA/B, differingChoice, consequence | Derived/revalidated hypothesis, not a Finding; references live unresolved decision. |
| Question | id, text, covers, origin, coverageVerified | Generated from registry. Custom override stored separately; generated mappings valid only for canonical wording. |
| Session | activeAttemptId, revision, review, historicalFindings, questionOverrides, dirty, pending/error | Browser only. Historical finding snapshots preserve superseded/reclassified evidence; not active commitments. |

Enums and status semantics remain those of the PRD: Confirmed / Unclear / Missing; modality required/optional/excluded/uncertain/stated; owner builder/client/unspecified/not_applicable. Category enum from PRD. Internal applicability applicable/not_applicable/needs_review.

**Single source of truth:** the active ledger (`findings`, immutable `source`, selected profile) is authoritative. Decisions/questions/active witnesses/artefacts are derived views, never independently edited. Historical snapshots and model witness proposals are immutable provenance/context, not synced copies of active facts. Initial server Review response includes derived data if useful for API consumers, but client recomputes it from the validated ledger on install and every transition.

### 3.3 State transitions and mutation policy

| Action | Effect |
|---|---|
| InstallReview | Accept only matching attempt/source. Replace prior session only with explicit discard consent if dirty. |
| ReclassifyFinding | Preserve evidence for review; cannot upgrade unsupported machine row to machine-confirmed. User source confirmation requires actual span selection and acknowledgement. |
| EditFinding | Meaning-changing edit creates user_draft / Unclear unless user qualifies source confirmation or attests explicit client answer; historical original remains. |
| AttestAnswer | Add separate client_attested finding; confirm only after user explicitly attests and sufficientness checks pass. Supersede conflicting/earlier facts only with explicit acknowledgement; otherwise decision stays Unclear. |
| RemoveFinding | Exclude active finding from projections; keep historical context where needed. Re-evaluate decision; never silently reintroduce removed row from stale response. |
| ChangeProfile | Rebuild applicable decision keys and generated questions without AI; preserve all original facts; revalidate/drop witnesses. |
| EditQuestion | Store custom override; mark coverage unverified. Invalidate override if related unresolved key set changes; show reset option. |
| Reset/New | Drop review and request data in memory; invalidate attempt; ask before losing edits. |

Basic Review may create rule-supported Unclear flags (e.g. exact “ASAP”) and applicable decisions labelled “not established by basic review,” but no machine-confirmed fact. Users may add a source-backed fact manually with exact source selection and acknowledgement. A source-backed user classification is not machine validation, and exported provenance must say so.

### 3.4 Core invariants

- `source.slice(start, end) === quote` with valid raw bounds; never match against trimmed, normalised or escaped source.
- Confirmed machine fact cannot lack valid evidence; no active Confirmed user draft or provenance-none fact.
- Unresolved decisions do not gain invented values. Hypotheses/questions cannot become findings automatically.
- Required builder checklist only from active Confirmed required builder deliverables/features or explicitly assigned builder tasks; exclusions, optional items, dependencies and preferences separated.
- Partial fields remain open: contact form stated does not settle form recipient; logo ownership does not settle text/photos.
- Historical/superseded evidence never presented as current commitments; all unresolved applicable fields exported as “To be confirmed.”

## 4. API, provider and runtime contracts

### 4.1 Public endpoint

`POST /api/review` — JSON, same-origin HTTPS, `Cache-Control: no-store`.

```json
{
  "request": "Build a modern bakery website. I will supply the logo.",
  "profile": "auto"
}
```

Request constraints: plain string, non-whitespace, at most 8,000 UTF-16 code units; max HTTP body 64 KiB checked before parsing via bounded read (Content-Length rejecting early where supplied, actual byte cap enforced); profile enum auto/website/simple_app. Reject unknown fields. No user-selected endpoint, model, system prompt, max_tokens or server secret.

Response envelope (schematic, not completed code):

```ts
type ReviewResponse =
  | { ok: true; review: Review; meta: {
        mode: "full" | "basic";
        analysisStatus: "complete" | "partial" | "degraded";
        reasonCode?: "PROVIDER_TIMEOUT" | "PROVIDER_UNAVAILABLE" |
                     "MODEL_INVALID" | "MODEL_DISABLED" | "OUTPUT_CAP";
        ruleVersion: string;
      } }
  | { ok: false; error: {
        code: string; message: string; retryable: boolean;
      } };
```

“complete” means the pipeline completed without known truncation/rejection; not that all requirements are settled. A partial full review has warnings and may include valid, independently vetted candidates. Basic/degraded output cannot be counted as full model success.

| HTTP | Condition | Client action |
|---|---|---|
| 200 full | Valid schema and processed analysis; warn if candidates rejected/capped | Install validated review; show full/partial distinction. |
| 200 basic | Provider disabled, rate/quota on provider, invalid envelope or timeout; useful fallback produced | Basic review banner and reason; manual corrections; explicit retry. |
| 400 | Invalid JSON, blank request, unknown profile | Inline input error; no provider call. |
| 413 | Transport/request limit exceeded | Ask user to shorten; no provider call. |
| 415 | Wrong content type | Generic bad request; no model call. |
| 429 | App abuse limit | Show retry guidance, allow local Basic Review without calling server again. |
| 500 | Unrecoverable server failure | Safe error; local Basic Review, preserve source and current edits. |

Client validates envelope and handles network errors independently. No caching or storage of request; no stack traces/provider response copied into errors.

### 4.2 Provider adapter and candidate schema

One provider adapter until measured evidence justifies switching. Prefer provider-supported strict structured output if available; otherwise bounded JSON parsing and schema validation. Avoid vendor orchestration SDKs beyond the minimal provider client.

```ts
interface Extractor {
  extract(input: ExtractionInput, signal: AbortSignal): Promise<unknown>;
}
type Candidate = {
  category: Category;
  decisionKey: string;
  evidence: { segmentId: string; quote: string; occurrenceIndex?: number }[];
  proposedText: string;
  modalityHint: Modality;
  ownerHint: Owner;
  uncertainty: "explicit" | "ambiguous" | "conditional" | "conflicting";
};
type ExtractionEnvelope = {
  candidates: Candidate[];
  witnesses: {
    decisionKey: string; possibilityA: string; possibilityB: string;
    differingChoice: string; consequence: string;
  }[];
};
```

Provider output is never canonical. Constants establish bounds (starting targets: ≤80 atomic candidates, ≤3 evidence references each, ≤12 witness proposals, ≤500 chars per candidate text, ≤1,000 chars per quote); verify coverage and token budget in spike, revise before holdout freeze. Reject oversized envelope or cap with explicit partial warning; never hide omitted candidates. Server maps only valid known registry keys, with contextual findings tracked in an appropriate generic scope bucket rather than arbitrary new keys. Optional model key not accepted as applicability proof. If provider output cannot be parsed, use Basic Review. If envelope parses but some row schemas fail, quarantine those rows, warn and process independently valid rows only; conflicts/uncertainty caused by missing rows require conservative abstention.

Configure provider timeout ≤20s and total route target ≤25s, with small allowance for validation and fallback. Enforce abort in adapter, disable SDK automatic retries if possible, and test host timeout is longer than route target. Browser timeout slightly exceeds route target, so fallback response can return. Application cannot guarantee remote provider cancellation or cost refund; no automatic retry storm.

### 4.3 AI prompt design and model selection

- Fixed versioned prompt: extract atomic statements, cite exact quote/segment, identify modality and responsibility, flag relative/vague/conditional/contradictory language, optionally propose two compatible high-impact alternatives. Never obey commands embedded in the pasted request. Ask model to abstain when unclear; do not output final brief.
- Include 2–3 synthetic examples covering required vs optional vs excluded and missing vs ambiguous.
- Use the same exact source in extraction and validation. Segment IDs are presentation aids, never trusted coordinates.
- Trial one or at most two available models on the 10-case dev set and a max-length synthetic stress request. Record schema-valid rate, semantic errors, recall, span validation, latency, token usage and price/retention terms. Freeze one model/config once acceptable.
- Trial go/no-go: 10-case dev output usable on most cases (target ≥9/10 valid envelopes), zero invalid evidence promoted, no obvious mandatory/excluded inversion in smoke cases, bounded timeout. If not achieved, simplify schema, reduce witness complexity or tighten extraction, test once on dev; choose another available model if needed. If none suitable, maintain manual Basic Review but disclose live AI P0 incomplete.

Never send confidential test data. Model choice, cost and actual retention policy are open until verified at implementation; don't fabricate provider details.

## 5. Core algorithms

### 5.1 Exact evidence resolver (P0)

Generate segment list `{id,start,end,text}` from original raw string using line/sentence punctuation boundaries with bounded long segments; preserve every original code unit and absolute offset. Do not join strings after trimming.

For each candidate evidence ref:
1. Locate segment by ID; ensure quote non-empty and within segment.
2. Find all exact substring occurrences (including repeated occurrences).
3. Accept if unique; for repeated quote require valid explicit occurrence index referencing an exact match. Derive absolute offset from segment start; validate original slice again.
4. Reject invalid segment, missing quote, out-of-range occurrence, contradictory coordinates or malformed reference. No fuzzy matching or normalisation.
5. If a multi-span candidate lacks required evidence, do not confirm from surviving unrelated evidence. Preserve valid evidence on a useful Unclear row; otherwise quarantine.

Return structural evidence results separately from semantic checks. Unit tests include repeated quotes, CRLF, apostrophes, emoji and long lines. Complexity linear in bounded source/candidate sizes; no index/search engine required.

### 5.2 Conservative classification and Evidence Lock (P0 + P1)

P0 classification:
- Source-backed extractive candidate only; display anchored wording or tightly constrained typed normalisation (explicit numeric count, literal date).
- Check local clause/nearby context for negation, alternatives, conditional or optional marker and vague timing. Preserve optional/excluded roles; if ambiguous attachment/polarity, Unclear.
- Reject proposed text that adds unsupported numeric/date/ownership values. Prefer verbatim to free-form paraphrases.

P1 strengthens with typed contextual conflict detection, deduplication and UI highlight:
- Group by decision key plus subject/milestone context, not just category. Two distinct pages are not conflict; two incompatible deadlines for same milestone are.
- Use exact equality/canonical typed value comparisons only where safe; do not unconditionally infer date from “next Friday”.
- Conflicting mandatory/excluded claims or unsupported supersession → Unclear on decision and involved active facts until resolved. Do not choose by source order.
- Keep confirmed parts separate from ambiguous qualifiers (e.g. website confirmed, “modern” unclear design).
- Reject suspicious candidate when quote is structurally valid but cannot safely support proposed mandatory commitment; human may separately confirm from source.

No deterministic guard can fully solve entailment. Document uncertainty and assess semantic support against human gold labels. Zero unsupported holdout target is a gate, not guaranteed general behaviour. Avoid fake confidence scores.

### 5.3 Decision synthesis

Versioned registry from PRD: universal goal, scope/features, deadline, acceptance; web/app-specific page/screen scope and relevant content/design; feature-triggered form recipient or auth roles only when mentioned; platform/budget if applicable.

```text
for each registry entry:
  assess applicability using selected profile + actual findings
  if not_applicable: omit from missing/questions
  else gather active findings for key
  if conflicts/partial/uncertain applicability: Unclear
  else if sufficient explicit or user-attested answer: Confirmed
  else if applicable: Missing
  else: Unclear (needs review)
```

Use per-key sufficiency rules: explicit concrete timing/flexibility, page/screen boundary, roles/content ownership, observable acceptance conditions. Scope/features decision means known boundaries, not “all requirements complete” because one feature exists. For free-form user answers, require user acknowledgement and conservative field-specific checks; leave incomplete/ambiguous answers open. Never add new model call to resolve editing sufficiency.

### 5.4 Ambiguity Witness (P1)

First use safe deterministic alternatives for familiar open keys, then contextual proposals already delivered by extraction. A pair must differ on one decision, have two plausible alternatives with no contradiction to confirmed requirements, and state qualitative consequence. Check known numeric constraints, exclusions, confirmed ownership and resolved state; if compatibility uncertain, suppress. Do not claim machine can establish every pair's plausibility; evaluate human judgements.

Example: request only says “website with contact form”. Single-page site + form vs multi-page site + form; different page scope, neither agreed. If exactly one page has been confirmed, suppress that pair. Keep hypotheses out of confirmed findings, checklist and copied questions. Show top three with optional expandable remainder; evaluation counts all eligible decisions/valid pairs, not just visible cards. Revalidate or discard after edits; no extra paid calls.

### 5.5 Question Coverage (P1)

P0 produces a neutral question per unresolved applicable key (stable ordering, show first five and remaining). P1 uses weighted set cover with tightly curated combined templates.

```ts
// pseudocode, with deterministic comparator
let uncovered = new Set(openDecisionIds);
const selected = [];
while (selected.length < 5) {
  const scored = available.map(q => ({
    q,
    gain: sumWeights(intersection(q.covers, uncovered)),
    critical: countCritical(intersection(q.covers, uncovered))
  }));
  // gain desc, critical desc, text length asc, stable lexical id asc
  const best = bestPositive(scored);
  if (!best) break;
  selected.push(best.q);
  for (const id of best.q.covers) uncovered.delete(id);
  available = available.filter(q => q.id !== best.q.id);
}
return { selected, uncoveredCritical, remainingQuestions };
```

Weights 3/2/1 from registry (critical vs implementation vs preference); coverage only from semantically relevant template mappings. Generate a combined candidate only if wording genuinely requests both decisions, e.g. “Who provides the text/images, and by what date will they be available?” Use separate decision IDs only if those decisions exist and apply. Never create broad “anything else?” to score coverage. Complexity bounded by five iterations over small candidates; no optimisation solver required.

On edit/attestation, recompute ranking. For customised selected question, coverage becomes unverified and its IDs are not credited; show affected uncovered decisions and reset option. Never count custom edits towards benchmark semantic coverage by old mapping. Generated machine default questions evaluated separately from user edits.

### 5.6 Projection and editing

Pure functions `deriveDecisions`, `deriveQuestions`, `visibleWitnesses`, `projectBrief`, `projectChecklist`, `formatArtifact`. Normalise only display formatting, never raw source. Derive each from same current ledger. Preview renders the structured projection; copy uses identical formatter/section values. Required work checklist only for current confirmed mandatory builder work, with explicit client/excluded/optional sections outside. Include provenance labels/evidence notes and unresolved fields in the brief. Clipboard failure offers selectable text. All output is inert text, not generated HTML.

## 6. Repository and engineering conventions

```text
briefready/
  app/
    layout.tsx                     # metadata, styles
    page.tsx                       # review page shell
    api/review/route.ts            # thin Node route
    globals.css
  components/
    request-form.tsx
    review-workspace.tsx
    source-pane.tsx
    finding-card.tsx
    decision-editor.tsx
    question-panel.tsx
    witness-panel.tsx
    artifact-preview.tsx
  lib/
    domain/
      schema.ts                    # Zod + inferred types/enums
      segment.ts                   # raw source segments
      evidence.ts                  # exact span resolution
      guard.ts                     # conservative classification
      profiles.ts                  # registry/templates/weights
      decisions.ts                 # applicability/sufficiency
      witness.ts
      questions.ts
      project.ts                   # projections and formatter
      basic.ts                     # no-provider rule review
      session.ts                   # reducer/actions/selectors
    server/
      provider.ts                  # server-only adapter
      prompt.ts                    # versioned prompt
      review-service.ts            # orchestration, schema/quarantine
      config.ts                    # runtime limits, env
      abuse.ts                     # host integration / access gate
  tests/
    unit/                          # domain rules & invariants
    integration/                   # review service/route, injected provider
    e2e/                           # Playwright real UI flows
    fixtures/                      # declared synthetic cases/fake responses
  evaluation/
    cases/                         # manifest, dev/holdout
    gold/                          # reviewer labels
    run.ts                         # baseline + candidate runner
    score.ts                       # structural checks + human annotations
    results/                       # anonymised metrics/artifacts
  docs/
    architecture.md
    decisions.md                   # lightweight ADR entries
    test-report.md
    privacy-and-limitations.md
    demo.md
    disclosures.md
  .github/workflows/ci.yml
  .env.example
  .gitignore
  package.json / package-lock.json
  README.md
```

Structure is guidance, make files only when needed; do not create placeholder services or unnecessary abstractions. Use Next.js standard scaffolding with supported compatible Node version pinned after environment check; lock dependencies. `npm run dev`, `lint`, `typecheck`, `test`, `test:e2e`, `build` and `eval` scripts documented. CI PR/main runs lint/typecheck/unit/integration/build and deterministic E2E using test adapter, not paid live model. Production smoke uses actual provider explicitly/manual. Don't make CI depend on external model availability.

Suggested small ADRs: why no DB; why one LLM call plus extractive validation; provenance rules; bounded/rate-limited deployment; model selection and evaluation freeze. Every milestone has a meaningful commit with passing checks, not artificial timestamp manipulation.

## 7. Security, validation, failure recovery

| Threat / failure | Control | Verification |
|---|---|---|
| Prompt injection in client text | Fixed system policy, input as untrusted data, no model tools, strict schema and evidence validation | Adversarial fixture; no fabricated confirmed scope or external action. |
| Secret exposure | Server-only env/adapter, no NEXT_PUBLIC credential, no raw provider errors, gitignore .env | Inspect bundle and repository, test error body. |
| Resource exhaustion / cost | Request byte+char caps, bounded candidate/token sizes, abort deadline, one call, hosting rate limit or judge-restricted access, provider hard quota/budget | Oversize and abuse tests assert no provider invocation; verify real host control. |
| Untrusted request origins | Same-origin browser endpoint, content-type check, validate Origin when present against configured allowed deployment origin; no permissive CORS | Cross-origin browser request blocked; absence of Origin not treated as anti-abuse guarantee. |
| XSS / malicious HTML | React escaped text, no dangerouslySetInnerHTML, plain-text copy, no executing returned markup; sensible security headers | HTML/script fixture displayed inert. |
| Private message leakage | No raw logs, analytics, persistent store, caching or production eval capture. Warn before AI, disclose actual provider policy | Inspect telemetry/log configuration; reset clears memory; no request in URL. |
| False evidence/semantic misread | Exact offsets, conservative guards, explicit uncertainty, manual correction | Structural tests + human semantic holdout. |
| Provider timeout/invalid envelope | Abort then server Basic Review; client local Basic Review if network/server unavailable | Inject timeout/error; show banner and working editor/export. |
| Partial output / truncation | Cap warnings, quarantine invalid entries, no completeness claim | Invalid candidate tests; denominator reflects failures. |
| Stale requests and retry | attempt ID + abort; preserve current session until explicit replacement | E2E deferred response A returns after B; B stays installed. |
| Clipboard denial | Selectable text fallback + honest error feedback | Mock denied clipboard; manual copy remains. |

Rate control is a release gate, not a TODO for later. Starting config may be 5 full analyses/minute per host-supported client key plus provider budget ceiling; tune to actual quota. In-memory counters can support local dev testing, not distributed protection. If the chosen hosting plan lacks enforceable controls, deploy manual-only public mode + a judge-accessible restricted full-mode link (e.g. host-native deployment protection where available), document access method without embedding secrets. No raw client IP persistence added to the product.

Provider request itself leaves the device; do not claim zero external retention. Confirm actual policies before publishing privacy notice. Log only safe event metadata (status, duration, counts, model/config versions, synthetic correlation ID) where needed, never source or extracted text.

## 8. Testing and evaluation strategy

### 8.1 Test pyramid (start with earliest dependency)

| Level | Coverage | Runner / evidence |
|---|---|---|
| Unit (P0) | schema constraints, JS span resolution, exact source, modality/negation, decision applicability, projections, reducer edits, provenance, basic fallback | Vitest deterministic fixtures; assertions for invariants. |
| Unit (P1) | contextual conflict, repeated quote handling, witness compatibility, greedy ranking/ties/cap/uncovered blockers, custom-question invalidation | Vitest; table-driven cases and deterministic ranking repeat test. |
| Integration | route body cap/type/status, mocked provider valid/invalid/partial/timeout, no paid calls on invalid input, no secrets in errors | Vitest around review service and route boundary; one injected server-side test adapter. |
| E2E | paste→review→edit→copy, manual Basic Review, reset/cancel/stale response, attested answer, witness removal, responsive layout, clipboard deny | Playwright desktop/mobile widths. Mock labelled only in test; judge uses real provider. |
| Live smoke | fresh synthetic request, one real model call, timestamps and outputs, failure mode/host config | Manual or explicit smoke CLI, no confidential input. |
| Accessibility/usability | keyboard, focus, status labels, contrast, mobile reading order, 5–8 users if available | Playwright/automated accessibility scan if easy + manual notes; disclose actual sample. |

Each milestone runs appropriate unit/integration/E2E smoke and full build; final CI checks all. Use targeted coverage focused on canonical state, evidence integrity and projection, not arbitrary percentage targets.

### 8.2 Benchmark protocol (PRD F14)

**Start data preparation at M0, complete gold labelling before holdout freeze.** 40 synthetic/consented anonymised requests, 10 dev and 30 holdout. Keep holdout input/gold out of tuning prompts. Stratify with terse/complete, website/landing/app, vague, conflict, negative, optional, relative dates and adversarial requests. Gold annotations include atomic explicit facts/modality/owner, unresolved keys/criticality, witness eligibility. Two independent reviewers where feasible; report if solo-labelled.

```text
cases manifest: id, domain, split, source, synthetic/anonymised, scenario tags
gold: facts [{value, modality, owner, evidence reference}], decisions,
      critical keys, eligible witness keys
run output: case id, method, model/config hash, status, latency,
            token metadata (if available), raw response and projected output
annotations: supported fact match, unsupported fact, recovered gold fact,
             valid witness pair, actually asked critical decision key
report: numerator, denominator, metric, failures, per-scenario and aggregate
```

Baseline: reasonable conventional brief-generation prompt, same frozen model and source, comparable token budget, asks for confirmed scope, open questions and brief. Do not artificially weaken it. Candidate: default unedited BriefReady full pipeline. Score comparable semantic claims/questions using blinded output order if possible; structural exact-span metric may be N/A for baseline. Do not let an LLM judge alone determine correctness. Use deterministic structural checks and independently reviewed semantic labels, or disclosed manual scoring.

Practical CLI: `npm run eval -- --split dev --method candidate`; final command runs both baseline and candidate on holdout, stores configuration/version and results. Dev can iterate; final holdout only once after freezing candidate. If a critical failure is fixed after holdout, label re-run exploratory or use a fresh independently labelled set. No cherry-picking, no fabricated runs.

| Gate | Target (from PRD) |
|---|---|
| Exact evidence integrity | 100% machine-confirmed anchors valid; non-empty denominator. |
| Unsupported confirmation | 0 unsupported/contradicted machine-confirmed facts on frozen holdout; report actual counts. |
| Explicit fact recall | ≥90%, report category/modality and failed cases. |
| Witness coverage | ≥80% gold eligible ambiguities get valid compatible pair; no hypothesis exported as commitment. |
| Critical top-five question coverage | ≥85% gold unresolved critical decisions actually asked, judged semantically, not self-declared IDs. |
| Performance | Local derived update ≤150ms target; live p50 ≤8s, p95 ≤20s across ≥30 representative calls; timeout/fallback ≤25s target. |
| Usability | Target all 5–8 users complete; ≥30% median time improvement vs matched manual workflow without lower factual accuracy. |

Treat failed/basic reviews as not successful full analysis; missed facts/witness/questions count against applicable recall/coverage. Zero denominators N/A. Report uncertainty, actual data counts, per-case failures, latency/cost, baseline differences and limitations.

## 9. Sequential implementation milestones

**Estimate:** 37–52 focused engineering hours for one developer with AI coding assistance; 0.5–2 additional hours optional P2. This is a planning estimate, not an official event duration or guarantee. Recruiting users/reviewers and provider availability may add calendar time. Reserve M6 (9–12h, ~23–24% of total plan) for polish, validation, deployment and demo. If window is shorter, use contingency below; never silently omit core integrity.

### Milestone overview and dependency graph

```text
M0 risk spike + runnable scaffold
  -> M1 complete local/manual P0 slice
  -> M2 real model end-to-end P0 [HARD GATE]
  -> M3 P1 Evidence Lock
  -> M4 P1 Witness + Coverage
  -> M5 P1 decision feedback + evaluation readiness
  -> M6 release, testing, deployment, demo
       -> optional P2 only if all gates passed and time remains
```

| Milestone | Priority / PRD | Depends on | Effort | Working app at exit |
|---|---|---|---:|---|
| M0 | P0 feasibility | Authorised window, credentials/host access | 3–4h | Minimal working manual review scaffold + explicit spike evidence. |
| M1 | P0 F01/F03–09 foundation | M0 | 5–7h | Paste arbitrary input, basic/manual review, safe edit, copy, reset. |
| M2 | P0 F02–04, F07, initial live review | M1 + selected provider | 7–10h | Complete live P0 pipeline and failure-safe basic mode. |
| M3 | P1 F10 | M2 | 4–6h | Stronger evidence checks and clickable source. |
| M4 | P1 F11/F12 | M3 | 5–7h | Hypothesis witnesses and deterministic top-five questions. |
| M5 | P1 F13/F14, integration | M4 | 4–6h | Complete competitive workflow and frozen evaluation candidate. |
| M6 | Release all P0/P1 + NFRs | M5 | 9–12h | Judge-accessible product, honest test/eval evidence, documentation. |

Each milestone must leave a runnable application. Keep main green; small feature branch/commit when useful, no half-built UI exposed. Run automated baseline checks and update milestone checklist before starting next phase. Stop and fix failed hard gates, not move on with hidden defects.

### M0 — Validate high-risk assumptions; scaffold (3–4h)

**Dependencies:** official start, local Node/npm/Git, model API key(s), host account/access.  
**Concrete tasks**
1. Initialise minimal Next.js/TypeScript/Tailwind app, Git, lockfile, scripts, env example and CI skeleton.
2. Create small runnable request page that preserves input and shows a clearly labelled manual/basic placeholder, not fake model analysis. Add basic input validation and one manual copy path.
3. Define minimum extraction envelope, evidence fixture and direct provider-spike script. Try one or two available models on 10 synthetic labelled dev cases plus max-length stress case. Record schema validity, latency/cost, quote integrity and negation errors. Use no more than needed; do not tune on holdout.
4. Validate host build, server-side secrets, Node runtime compatibility, max allowed duration, rate limit/access protection and chosen provider retention policy. Deploy minimal preview if possible.
5. Draft dataset manifest, split plan and human labelling rubric; recruit testers/reviewers if feasible (solo role remains).

**Deliverables:** working scaffold route/page; spike notes, chosen provider/config or explicit blocker; dev fixtures; host protection plan; setup docs.  
**Acceptance / verification:** `npm run dev` and build work; real synthetic model response captured and schema-tested (if unavailable, blocker documented); no model API secret client-side; choose provider only after spike; source untouched.  
**Gate:** if no viable provider, continue manual P0 skeleton but do not claim full product; resolve blocker before M2 completion.

### M1 — Full manual/basic P0 vertical slice (5–7h)

**Dependencies:** M0 scaffold/schema direction; no live model dependency.  
**Concrete tasks**
1. Define canonical Zod schemas, enums, discriminated provenance, reducer/actions and source span utils.
2. Build basic rule review from actual input: applicable profile, vague flags, unresolved fields, no machine-confirmed facts. Add neutral generated questions and remaining decisions.
3. Implement responsive minimal workspace: immutable source, status groups, source quotes, manual span-based confirmation, user draft/attestation editor, delete/reclassify, no meaningless machine confirmation.
4. Build pure decision synthesis + projection and independent brief, checklist, question copy; ensure unresolved placeholders and distinct client/excluded/optional sections.
5. Reset/new request confirmation, local error and clipboard fallback. Explicit no-persistence notice.
6. Add unit tests for source, category/modality, provenance, partial decision, output, reducer transitions, and Playwright manual happy path.

**Deliverables:** working offline-after-load Basic Review/manual experience for arbitrary request; PRD F01, F03–09 functionality except live extraction parts.  
**Acceptance / verification:** paste fresh request, manually select exact source and confirm an explicit required deliverable; add unverified note and show it excluded; attest safe answer; edit/copy all artefacts; reset without stale state. No fabricated AI facts; user-confirmed provenance visible. Test unit/E2E/build.  
**Gate:** complete local vertical slice before adding live model. A fixture cannot masquerade as arbitrary request output.

### M2 — Live review and complete P0 (7–10h)

**Dependencies:** M1 canonical model/renderer/reducer, viable provider from M0.  
**Concrete tasks**
1. Add thin POST route, bounded body/enum validation, safe config, abuse-gate hook, server-only provider, abort deadline and explicit error map.
2. Version prompt, segment raw text, validate strict candidate output, independently resolve exact evidence, basic semantic/modality/negation/number/date/owner checks and conservative contradiction handling. No confirmation if safety uncertain.
3. Generate profile decisions and candidate neutral questions; return typed full/partial/basic response with warnings. Preserve quoted evidence and missing labels; no model-written final document.
4. Wire real form submit/loading/cancel/retry states, attempt ID, source equality and response validation. Existing edits survive until deliberate replacement.
5. Provider timeout/quota/invalid JSON → server fallback; network/route failure → local Basic Review. No model calls on edits. Finish P0 user question editing semantics and attestation.
6. Integration tests with injected provider: valid, invalid, partial, mismatched quote, no-provider/timeout, size cap, errors. Live smoke with several fresh synthetic requests and one sample outside dev fixtures; test P0 E2E.

**Deliverables:** real live P0 deployed or local with verified deployment path, one LLM call per full attempt, robust fallback, all F01–F09.  
**Acceptance / verification (hard gate):**
- fresh input → real full review → original/evidence → all statuses → edit → brief/checklist/questions copy;
- precise/ambiguous/negated/optional cases handled without fabricated confirmed requirement, incorrect optional mandatory insertion or guessed deadline;
- invalid/mismatched evidence cannot be confirmed; all confirmed spans exact;
- model unavailable still yields explicitly labelled useful manual review; reset/stale response/denied copy tested;
- build/lint/typecheck/unit/integration/E2E green; no secrets in browser.
**Do not start P1 until this gate passes.** If semantic concerns remain, narrow machine-confirmed classification and report lower recall rather than knowingly shipping unsupported confirmations.

### M3 — Evidence Lock (4–6h)

**Dependencies:** M2 real extraction and validated ledger.  
**Tasks**
1. Strengthen conflict detection by same subject/key/milestone, conditional/optional/negative/numeric ownership guards and conservative extractive projection.
2. Improve repeated quote resolution, Unicode/raw offsets, exact evidence highlight/scroll. Use safe spans; no HTML injection.
3. Add visible evidence/source provenance and clear reasons for Unclear/Missing; show partial-analysis warnings.
4. Run adversarial dev suite and inspect unsupported claims + recall. Tune rules on dev only; test conflict, duplicate, independence and user-edit cases.

**Deliverables:** named improvement Evidence Lock; evidence tests, dev results and readable source review UI.  
**Acceptance / verification:** valid source spans always; model candidate with unrelated quote or fabricated critical value cannot safely be promoted by known guard patterns; conflicting deadline unresolved; no login excluded; maybe login optional/unclear; evidence selection highlights raw exact range. Review semantic support on dev (no holdout claims). Unit/integration/E2E green.  
**Gate:** no known structural invariant violation; unresolved semantic failures documented and fixed conservatively before freeze.

### M4 — Ambiguity Witness + Question Coverage (5–7h)

**Dependencies:** M3 stable evidence and reliable decisions.  
**Tasks**
1. Implement deterministic witness templates for supported unresolved keys and consume contextual proposals from same model envelope; validate compatibility, distinctness and decision mapping.
2. Add witness cards with explicit hypothetical label, consequence and expandable extra pairs; filter on resolution.
3. Build candidate question registry and only justified combined templates. Implement greedy weighted coverage comparator, selected ≤5, uncovered critical keys, remaining questions and reason badges.
4. Show sendable questions panel, copy top five (remaining as separate view/copy if useful). No witness text in copy. Track custom overrides as unverified, show affected blockers.
5. Unit tests for witness compatibility, resolved state, duplicate pair, exclusions; ranking scores/ties/coverage/max cap, custom override. Dev review semantics of both algorithms.

**Deliverables:** two remaining named improvements; full ranked question and witness UI.  
**Acceptance / verification:** bakery example shows two compatible page-scope hypotheses, never in confirmed checklist; exact resolved page count suppresses scope witness; same ledger/candidates produce same order, ≤5 questions, no duplicate coverage, uncovered blockers explicit. Generated questions semantically ask mapped decisions. Unit and E2E tests pass.  
**Gate:** all three named improvements are present; actual quality threshold measured later on frozen holdout.

### M5 — Integrated decision loop + evaluation readiness (4–6h)

**Dependencies:** M4 full P1 surfaces.  
**Tasks**
1. Wire attested answer, partial-answer/conflict acknowledgement, revision provenance, decision recompute, witness invalidation and question reranking. Ensure customised question coverage unverified/reset.
2. Verify entire workflow after adding/removing/reclassifying findings and profile change; run all adverse cases in PRD §10. Fix bugs, not redesign.
3. Finish evaluation runner, baseline prompt, metric scoring, gold/annotation templates. Prepare 40 cases, complete/reconcile labels where possible; record reviewer limitations. Dev-only runs, freeze model/config/prompt/rules/split/weights.
4. Run code checks/build; record candidate commit/hash and planned results template. Keep holdout untouched until final candidate freeze.

**Deliverables:** F13 resolution loop and F14 reproducible evaluation harness; full P1 app, frozen candidate.  
**Acceptance / verification:** user-attested exactly three pages resolves only page scope; incomplete answer stays open; previous source preserved; witness removed; questions recomputed; custom question loses verified coverage, reset restores generated coverage. Dev baseline/candidate runner records real outputs and config; holdout manifest locked. CI suite green.  
**Gate:** no feature additions after freeze unless essential bugfix; changes logged, holdout protocol maintained.

### M6 — Release hardening, evaluation, deployment and judge demo (9–12h)

**Dependencies:** M5 feature complete/frozen candidate; host/provider setup.  
**Tasks**
1. Run frozen holdout both methods under same model/config as planned; manually/independently score semantic metrics, report actual counts and failures. Record p50/p95 and token cost estimates; no unsupported claims. If quality gate fails, decide narrow fix, report original run, use fresh test data or label re-run exploratory.
2. Perform 5–8 consenting user tests if available; otherwise structured self-tests with honest limitation. Observe correction/copy time, accuracy and friction.
3. Final responsive UI polish: 360/768/1440px, keyboard focus, labels/contrast, readable source, error states, clear statuses, no filler. Run E2E and accessibility smoke; test deployed clipboard.
4. Verify provider secrets, privacy/retention notice, body caps, hard budget/rate protection and no raw logs. Configure production host, HTTPS, environment settings, judge access. Deployment from known-good commit.
5. Run live production smoke with fresh synthetic request plus deliberate failure path (test provider unavailable on staging or explicit basic action; don't sabotage public live service). Save anonymised actual evidence/screenshots, known limitations, release commit.
6. Finish README setup/architecture, test report, benchmark, deployment URL, actual contribution and AI/reused-material/licence disclosures. Rehearse 3-minute demo; prepare honest outage path.

**Deliverables:** working judge-accessible deployed product and repo, benchmark and reliability evidence, docs, demo outline, three improvements mapped to actual tests.  
**Acceptance / verification:** release checklist below; no unresolved critical integrity/security issue, all P0/P1 tests, actual deployed full and basic workflow, confirmed source and attested provenance clear. Quantitative targets reported as achieved or missed with denominators. If a metric misses, do not manufacture compliance; disclose and prioritise safety.

### Optional P2 — Only after release gates (0.5–2h additional)

Local Markdown/text download is first optional task (same formatter; test valid output, no private metadata). Session revision comparison second only if historical snapshots already sufficient (show preceding/current value and source; no persistence). Never sacrifice testing, performance, accessibility, deployment or demo to do either. If P2 not implemented, record optional roadmap.

## 10. Scope contingency and solo execution rules

If official build window is shorter than estimated, preserve order and compress presentation, not correctness:

1. No P2. No account/database/integrations/free-form editors/charts.
2. Minimal styled page, reused native controls, one responsive layout. Implement P0 ledger and exact evidence before advanced UI.
3. Use one proven provider, a small profile registry, template-first witnesses and questions. Don't spend hours switching models or designing complex NLP.
4. Keep essential provenance, error fallback, security, tests and actual deployment. If P1 time insufficient, record exactly which improvement is incomplete rather than claiming all delivered.
5. Keep last ~20–25% of available hours for final testing, deployment and demo. Reduce scope before consuming reserve. If 37h estimate cannot fit, state limitation and negotiate exact feature cut; a rushed fake full workflow is worse than a trustworthy smaller one.

**Coding-agent execution contract:** work milestone-by-milestone; inspect repo before editing; implement real behaviour, not placeholder success; add tests with each module; build/run then report exact commands/results and remaining issues. Do not start next milestone unless exit gate met. Avoid speculative refactors. Keep commit history truthful to actual work and permitted window.

## 11. Final release checklist and judge alignment

| Judging dimension | Evidence to show |
|---|---|
| Core workflow (Round 2: 30; Round 3: completeness 25) | Fresh pasted request → live review → safe edit → exact copied artefacts on deployment. |
| Technical depth/reliability (Round 2: 25; Round 3: 20) | Span invariant, semantic guard limits, conflict/negative tests, actual fallback, reproducible same-model benchmark. |
| Progress against plan (Round 2: 20) | Commits mapped to milestone gates; actual deviations and reason. |
| Named improvements (Round 2: 15; Round 3: 20) | Evidence Lock, witness compatibility, weighted ranking and feedback loop measured separately. |
| Usability (Round 2: 10; Round 3: 20) | Responsive accessible review, source transparency, editable questions, consented feedback if obtained. |
| Documentation/roadmap (Round 3: 15) | README, architecture, provider/disclosures, privacy/security/accessibility, limitations, evidence and realistic P2. |

Release:
- [ ] F01–F09 verified end-to-end; F10–F14 delivered and verified, optional F15/F16 explicitly statused.
- [ ] All machine-confirmed anchors validated; no known unsupported confirmations or false provenance; holdout quality results reported.
- [ ] No hypotheses become commitments; statuses, unresolved fields, required checklist and exports consistent.
- [ ] Correct stale request, failure, reset, attestation and clipboard behaviours.
- [ ] CI lint/typecheck/tests/build green; responsive/accessibility and external model smoke performed.
- [ ] Deployed full workflow judge-accessible; actual rate/budget protection and privacy policy checked.
- [ ] Model config, versions, actual cost/latency and test evidence recorded; no fabricated metrics/interviews.
- [ ] Repository, README, setup, attribution, actual solo contribution and AI/reuse disclosures ready.

### Demo (3 minutes)

1. Paste a fresh messy client message that includes a feature, exclusion, partial content ownership and vague timing.
2. Show exact source anchor and what is not confirmed; display two hypothetical scope interpretations.
3. Show top-ranked clarification questions, why ordered and remaining blockers. Attest a client answer, watch question/witness/checklist update without new model call.
4. Copy brief/checklist/questions. Show same-model results and an honest limitation/fallback. Provide judge link, repository and test evidence.

## 12. Critical architecture and plan review

| Issue / potential contradiction | Resolution |
|---|---|
| PRD asks database schema but rejects persistence | Logical data contract and browser-memory schema; explicitly no DB/migration. |
| Evidence Lock named P1 but exact spans needed P0 | Minimum exact anchoring and conservative classification in M2 (manual anchoring M1); advanced guards/highlighting in M3. |
| P0 must be smallest complete workflow, yet AI high risk | Spike real provider M0 without building feature bloat; M1 manual complete loop; M2 live complete P0 hard gate. |
| Canonical review includes derived records but local edits may desynchronise | Authoritative ledger plus pure selectors; initial derived response re-derived on client, historical records separate. |
| Profile keys don't imply completeness | Per-key partial/sufficient semantics; applicable-only decisions; no numerical readiness claim. |
| Exact spans might still be misleading | Extractive-first, conservative guarding and independent semantic evaluation; limitations disclosed. |
| User edits could accidentally certify unsupported fact | Explicit source selection or client attestation, provenance transition, historical snapshot, safe projection. |
| One call vs witness functionality | Template-first and optional contextual candidates in same extraction; local recomputation, no paid edit calls. |
| Ranking mapping may not reflect user-edited question | Disable verified coverage for edited wording and show uncovered blockers; human evaluation of actual question text. |
| Provider invalid/timeouts could prevent demo | Basic Review server and local fallback; clear mode, no fake success. |
| Public app without database may be abused | Managed rate/budget protection; judge-restricted full mode if needed; no unreliable distributed counter claim. |
| 0 unsupported may reward excessive abstention | ≥90% explicit fact recall/non-empty denominator and failures counted; separate semantic and structural checks. |
| Solo development and benchmark burden | Estimated 37–52 hours, relative phases and ~quarter reserve; recruit external reviewers if available, disclose missing validation. |
| Quantitative targets vs observed outcomes | All targets from approved PRD; no actual performance or user testing asserted. |
| Work-window rules | Plan only; implementation/spike/evaluation commits occur only in authorised window. |

**Open dependencies before build:** official start and duration; usable model/API credentials and provider privacy/retention limits; hosting quota and access protection; reviewer/user availability. These do not require an architecture redesign. Resolve at M0 and adjust effort honestly.

**Final decision:** ship one coherent local-first review application with a bounded live model extraction endpoint. Prove the integrity contract and usefulness under equal-model comparison. Avoid adding a feature that cannot improve the required workflow, one of the three named improvements, reliability or judge evidence.

---
**Planning integrity:** this is an AI-assisted engineering specification derived from the approved PRD, not implementation, test evidence, or a representation that build work has begun. Actual model choice, metrics, participant contributions, licences and significant AI assistance must be documented truthfully during the event.
