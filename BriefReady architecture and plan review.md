# BriefReady architecture and plan review

Jan 1, 2027 · @Venu

## Verdict: Ready with Corrections, 6/10

The integrity design is strong, but the plan cannot yet be executed as written. The extraction contract cannot feed its own algorithms, and the evaluation workload is badly underestimated. Fix those before writing product code.

> ⚠️ The approved PRD was not attached. This review covers the architecture plan v1.0 only, so PRD wording, feature definitions and targets are unverified.

**Type** separates a *defect* (a gap or contradiction in the text), a *risk* (plausible failure, needs testing) and a *judgement* (my engineering preference, safe to reject).

| ID | Severity | Type | Finding |
| --- | --- | --- | --- |
| R5 | Critical | Defect | Extraction schema cannot support decisions or conflict detection |
| R12 | Critical | Risk | Evaluation labour is far larger than the time allowed |
| R1 | High | Defect | No requirement traceability |
| R2 | High | Defect | Decision registry and `auto` profile are unspecified |
| R3 | High | Defect | Named improvements are not measured separately |
| R6 | High | Defect | Editing rules assume code can judge meaning |
| R7 | High | Risk | Exact-quote matching may reject ordinary pasted messages |
| R9 | High | Risk | Live end-to-end flow arrives too late |
| R10 | High | Risk | Deployment is left too late |
| R13 | High | Risk | 20 s timeout conflicts with output limits |
| R14 | High | Defect | Model spike gate does not test the main risk |
| R15 | High | Risk | M1 and M2 are underestimated |
| R16 | High | Defect | No cut order if time runs short |
| R23 | High | Risk | Question Coverage may look like a priority sort |
| R24 | High | Risk | Ambiguity Witness is either canned or unverified |
| R25 | High | Risk | Round 2 timing versus improvements is not planned |
| R26 | High | Defect | Quality gates are self-graded with no clear fail rule |
| R4, R8, R11, R17–R19, R21, R22, R27 | Medium | Mixed | Language, duplication, ordering, testing, scope, demo |
| R20, R28 | Low | Judgement | Reload loss, export wording |

## Requirement coverage

### R1 · High · Defect: no requirement traceability

**Issue (§9, §11):** The plan cites F01–F16, but never defines several of them, including F02, F05, F06, F15 and F16. No table maps each requirement to a module, test and milestone.

**Consequence:** A requirement can be dropped without anyone noticing, and “F01–F09 verified” cannot be audited from this document.

**Correction:** Add one matrix: PRD ID, one-line requirement, priority, module, test, milestone. Include the non-functional targets. **Trade-off:** about an hour of writing.

### R2 · High · Defect: the product’s core rules are not specified

**Issue (§4.1, §5.3):** The registry is deferred to the PRD. Keys, weights and sufficiency rules get one line each. `profile: "auto"` is accepted, but nothing says who resolves it or how.

**Consequence:** Decisions, Missing labels, questions and witnesses all depend on these tables. A coding agent will invent them.

**Correction:** Write the full registry as a table: key, profiles, trigger, weight, what settles it, question text. Drop `auto` and make the user choose, unless the PRD requires it. **Trade-off:** one extra click; no classifier to build or test.

### R3 · High · Defect: the three improvements are not isolated

**Issue (§8.2, §11, M2–M3):** §11 says each improvement is measured separately, but §8.2 compares only a prompt baseline with the full product. M2 already includes negation, number, date, owner and conflict guards, so Evidence Lock (M3) has no clear “before”.

**Consequence:** You cannot show judges what any named improvement added.

**Correction:** Define the M2 guard set precisely and freeze its output. Then replay the same raw model responses with each deterministic feature on and off. **Trade-off:** small runner work, no extra model calls.

### R4 · Medium · Risk: no language scope

**Issue (§5.2):** The negation, condition and vague-timing guards depend on wording, but the plan never says English only.

**Consequence:** A mixed-language message could be marked Confirmed with its negation missed.

**Correction:** State English only, and force non-English or mixed clauses to Unclear where detectable. Add two such cases to the dev set. **Trade-off:** lower recall on those messages.

## Architecture and contracts

Keep the single Next.js app, no database, one model call and derived state from one ledger. I found no reason to change them.

### R5 · Critical · Defect: the extraction contract cannot feed the algorithms

**Issue (§3.2, §4.2, §4.3, §5.2):**

- Conflict detection groups by subject and milestone. `Candidate` and `Finding` have neither field.
- “Canonical typed value comparison” has no typed value; `proposedText` is free text.
- `decisionKey` is a free string, and the prompt description never supplies the allowed keys. Unknown keys go to a generic bucket.

**Consequence:** A stated fact filed under the wrong key shows as Missing, and the product asks the client something already answered. Conflicting deadlines can both be Confirmed. Either failure can sink a demo.

**Correction:** Make `decisionKey` an enum in the structured-output schema, per profile, with a one-line definition each. Add optional `subject` and a small typed value for deadline and counts only. Otherwise mark two differing values under a single-valued key Unclear. **Trade-off:** the fallback rule over-flags some legitimate pairs, which is the safer error.

### R6 · High · Defect: code is asked to judge meaning

**Issue (§3.3, §5.3):** A “meaning-changing edit” downgrades a finding, and free-text answers pass “field-specific checks” for sufficiency. Neither is reliably decidable by rules.

**Consequence:** A changed fact can stay Confirmed, or a complete answer can stay open for no visible reason.

**Correction:** Any value edit becomes `user_draft`. The user re-attests in one click and ticks “this settles the decision”. **Trade-off:** typo fixes need a re-tick, and a user can attest an incomplete answer. The provenance label shows who decided.

### R7 · High · Risk: exact matching may reject ordinary messages

**Issue (§5.1):** Segments split on line boundaries and a quote must sit inside one segment. Hard-wrapped emails split sentences mid-clause. Models also often alter curly quotes, dashes and spacing.

**Consequence:** Correct findings get quarantined, and recall misses the 90% target.

**Correction:** Split on sentences and blank lines, not every newline. Allow a fixed, offset-preserving equivalence for whitespace, quotes and dashes, then store the raw slice. **Trade-off:** more resolver tests. The stored evidence is still exact.

### R8 · Medium · Judgement: duplicated paths

**Issue (§2, §3.3, §4.1):** Basic Review runs on both server and client. The server derives decisions that the client immediately recomputes, “for API consumers” that do not exist.

**Correction:** The server returns validated findings or a typed error. The client alone runs Basic Review and derivation. **Trade-off:** the API is less useful on its own. Check that the PRD does not require a server fallback.

## Implementation sequence

### R9 · High · Risk: the live core flow arrives too late

**Issue (M0–M2):** M1 builds span selection, attestation, reclassification, three exports and browser tests before any live review exists. The first complete AI flow lands at M2’s exit, 15–21 hours into a 37–52 hour plan.

**Consequence:** The highest risk is integrated last. If time or the provider fails, you hold a manual form tool.

**Correction:** After M0, build a thin live slice: paste, model, exact span, display, copy. Add editing and attestation next. **Trade-off:** some interface rework. M0’s provider spike alone does not prove integration.

### R10 · High · Risk: deployment is left too late

**Issue (M0, M2, M6):** M0 deploys “if possible”, M2 accepts a local run, and production setup waits for M6.

**Consequence:** Secrets, rate rules, runtime limits and build errors surface during release hardening.

**Correction:** Require a deployed preview at M0 exit and a deployed live review at the thin-slice gate. **Trade-off:** perhaps an hour early, repaid later.

### R11 · Medium · Defect: M0 uses things built later

**Issue (M0, M1):** Task 3 scores 10 labelled cases for quote integrity and negation. The labelling rubric is task 5, and the span resolver is built in M1.

**Correction:** Write the rubric, 10 labelled cases and the resolver first, then run the spike. **Trade-off:** M0 grows by about an hour, taken from M1.

## Feasibility and effort

### R12 · Critical · Risk: evaluation labour does not fit

**Issue (§8.2, M5–M6):** The plan wants 40 labelled cases, ideally two reviewers, 60 holdout outputs scored by hand and 5–8 user tests. M5 and M6 total 13–18 hours, which also cover integration, polish, deployment, documentation and the demo.

**Estimate:** At my assumed 15–30 minutes to label a case and 10–15 to score an output, labelling and scoring alone take 20–35 hours.

**Consequence:** The benchmark is rushed or skipped, or it consumes the release reserve.

**Correction:** Use 6 dev and 12 holdout cases, short messages, one scoring sheet and 2–3 user walkthroughs. Label before the build window only if the rules allow it. **Trade-off:** weaker statistics. Report raw counts and no percentages as general claims. Confirm the PRD permits the smaller set.

### R13 · High · Risk: the timeout and output limits conflict

**Issue (§4.2):** The caps allow 80 candidates and 12 witnesses, with a 20 second provider timeout and no streaming.

**Estimate:** 40 candidates at an assumed 120 tokens each is 4,800 tokens. At an assumed 150 tokens per second, that takes 32 seconds.

**Consequence:** Long requests, including a judge’s stress test, silently drop to Basic Review.

**Correction:** Measure first. Cut the candidate schema to essentials, cap near 30, and lower the 8,000-character input limit if needed. Vercel allows far more than 25 seconds, so this limit is your own choice. **Trade-off:** less coverage or a longer wait.

### R14 · High · Defect: the spike gate misses the main risk

**Issue (§4.3, M0):** The gate is 9 of 10 valid envelopes, no invalid evidence promoted and no obvious inversion. There is no recall, decision-key or latency threshold. Invalid evidence is blocked by code, not by model choice.

**Correction:** On the 10 dev cases, require a stated level of explicit-fact recall and correct keys, zero polarity inversions, and the maximum-length case inside the timeout. **Trade-off:** you may have to change model or scope on day one, which is the purpose.

### R15 · High · Risk: M1 and M2 are underestimated

**Issue (M1, M2):** M1 fits schemas, reducer, rules, a full responsive workspace, editors, exports and tests into 5–7 hours.

**Consequence:** Gates slip, which also costs “progress against plan” points.

**Correction:** Move reclassify, profile change and manual span selection after the live slice. Re-estimate after M0 from actual pace. **Trade-off:** manual mode is thinner for longer.

### R16 · High · Defect: no cut order

**Issue (§10):** It says to keep essentials and record which improvement is incomplete, but not which goes first.

**Correction:** Decide now. I would cut in this order: model-proposed witnesses, combined questions, manual span confirmation (if the PRD allows), then benchmark size. Never cut deployment, exact evidence or failure fallback. **Trade-off:** you commit before seeing what works.

## Engineering quality

Security design is proportionate: server-only key, bounded body, escaped text, no raw logs, no tools for the model. Rate limiting is feasible, since [Vercel Hobby allows one rate limit rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).

### R17 · Medium · Defect: browser tests have no way to use the fake model

**Issue (§6, §8.1):** The test provider is injected server-side with no public switch, yet Playwright drives a running server.

**Correction:** Intercept `/api/review` in Playwright, and test the route and service separately with the fake. **Trade-off:** browser tests skip the real route, so keep one live smoke test.

### R18 · Medium · Defect: the latency target is close to circular

**Issue (§8.2):** p95 ≤20 s can be met because calls are aborted at 20 s and fall back.

**Correction:** Report latency together with the share of runs that ended in full, partial and basic mode. **Trade-off:** none of substance.

### R19 · Medium · Risk: tests miss likely failures

**Issue (§8.1):** No listed test covers hard-wrapped email text, a fact filed under the wrong key, a model refusal or the deployed rate limit.

**Correction:** Add those four. Drop lower-value tests for cut features. **Trade-off:** about an hour or two.

### R20 · Low · Judgement: reload discards all work

**Issue (§3.1):** An accidental refresh during a demo loses the review.

**Correction:** Add a browser leave-page warning when there are edits. Keep the no-storage rule. **Trade-off:** one extra prompt for users.

## Complexity

### R21 · Medium · Judgement: too much surface for one person

**Issue (§3, §6, M6):** The plan carries historical finding snapshots, profile switching, custom-question coverage tracking, about a dozen domain modules, decision records and six documents.

**Consequence:** Each adds states to test without helping the judged workflow.

**Correction, if the PRD allows:**

- Remove historical snapshots; keep only the original model finding beside an edit.
- Remove in-session profile switching; start a new review instead.
- Mark an edited question “coverage unverified”, with no invalidation or reset logic.
- Merge the documents into the README plus one test report.

**Trade-off:** less audit history and no revision comparison.

The dangerous simplifications are elsewhere: R5, R6 and R7.

### R22 · Medium · Risk: “Confirmed” can overstate what was checked

**Issue (§5.2):** An exact quote proves the words exist, not that the proposed wording, modality or owner follows from them. The plan admits this, but still allows constrained rewording under a Confirmed label.

**Correction:** Show the verbatim quote as the value of every machine-confirmed item. Keep any paraphrase visibly secondary, and say modality and owner are the system’s reading. **Trade-off:** checklists read less smoothly.

## Hackathon competitiveness

The differentiator is a visible chain: source text, open decision, question, client answer, updated scope. Spend effort there.

### R23 · High · Risk: Question Coverage may look like sorting

**Issue (§5.5):** With a handful of decision keys, mostly one question each, weighted set cover gives nearly the same result as sorting by priority.

**Consequence:** A technical judge sees a named algorithm with no visible effect.

**Correction:** Keep the greedy code, which is small. Write a few honest combined questions, and show one case where five slots cover more decisions than a plain sort. If you cannot, describe it as priority ranking. **Trade-off:** combined questions can be harder for a client to answer.

### R24 · High · Risk: Ambiguity Witness is canned or unverified

**Issue (§5.4):** Templates are safe but look like a lookup table. Model proposals are contextual, but compatibility cannot be established and they add output tokens.

**Correction:** Decide in M0 from real outputs. My default: templates filled with details from the request, with model proposals first to cut. **Trade-off:** less novelty, predictable demo.

### R25 · High · Risk: Round 2 timing is not planned

**Issue (§9, §11):** §11 scores named improvements in Round 2, yet Witness and Coverage arrive at M4. The plan gives no Round 2 date.

**Consequence:** If judging falls before M4, two of three improvements are absent.

**Correction:** Map each round’s date to a milestone exit. Ship a minimal version of each improvement before polishing any one. **Trade-off:** rougher first versions.

## Delivery readiness

### R26 · High · Defect: quality gates are weak evidence

**Issue (§8.2, M6):** The author writes the rules, the cases and possibly the only labels. A failed gate leads to “decide narrow fix”, with no rule for what blocks release. Zero unsupported facts on a small holdout does not show general reliability.

**Correction:** Make release blockers binary: exact anchors valid, no unsupported confirmation in the demo and smoke cases, full flow works deployed. Report other targets as measured, with counts and who labelled. Ask one other person to write a few holdout messages. **Trade-off:** fewer impressive headline numbers.

### R27 · Medium · Risk: the demo depends on one live call

**Issue (§11):** “Honest outage path” is not defined, and quota exhaustion during judging is not covered.

**Correction:** Reserve quota for judging, rehearse the Basic Review switch, and record a backup video of a real run, labelled as recorded. **Trade-off:** about an hour. Check the event rules on video.

### R28 · Low · Judgement: exports mix audiences

**Issue (§5.6):** The brief carries provenance labels and evidence notes that a client may not need to see.

**Correction:** Offer a clean client copy with notes off, if the PRD allows. Unresolved items stay marked in both. **Trade-off:** one more output to test.

## Milestone changes

Proposed order, each step ending in a gate:

1. **Spec freeze (missing):** traceability matrix, decision registry, corrected schema, cut order, round dates. Documents only.
2. **M0:** rubric, 10 cases and resolver first, then the model spike with recall and latency thresholds. Deploy a preview with rate limiting on.
3. **Thin live slice (missing):** deployed paste, model, exact span, status, copy.
4. **P0 completion:** editing, attestation, three exports, fallback. Manual span selection comes here.
5. **All three improvements, minimal:** before polishing any one.
6. **Decision loop and replay:** re-ranking after answers, features on and off against saved responses.
7. **Small evaluation and user walkthroughs.**
8. **Release:** rehearsal, backup recording, submission form and disclosures (submission is not an explicit milestone now).

**Remove or defer:** P2 entirely, historical snapshots, profile switching, `auto` detection, server-side fallback, the 40-case benchmark.

## Assumptions to validate before implementation

| Assumption | How to test | If false |
| --- | --- | --- |
| Build window holds 37–52 focused hours plus evaluation | Read the official rules; count your own free hours | Apply the cut order now |
| Pre-window labelling and spec work are allowed | Check the rules or ask the organisers | Move them into M0 and cut scope |
| One model returns a usable result within 20 s at maximum length | Timed spike on the real schema | Smaller schema, lower caps or longer timeout |
| Provider terms suit client messages | Read retention and training terms for your exact tier | Change tier or provider; accept synthetic input only |
| Provider quota covers testing, judging and demo | Check per-minute and daily limits | Reserve a second key or paid budget, if terms allow |
| Hosting supports your abuse controls | Configure the rule on the real project | Use restricted full mode |
| The PRD permits the cuts above | Check each against the PRD | Keep the feature and cut elsewhere |

Two hosting points already check out. Vercel functions on Hobby can run up to [300 seconds](https://vercel.com/docs/functions/configuring-functions/duration) with Fluid compute. Hobby also includes [one rate limit rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting), with counters kept per region, so keep a provider spend cap too.

## Conclusions

### Most consequential weaknesses

1. The extraction output lacks what conflict detection and decision mapping need (R5).
2. Evaluation work is unbudgeted and will eat the release reserve (R12).
3. The live AI flow and deployment come late (R9, R10).
4. Core product rules are deferred to another document or left to code judgement (R2, R6).
5. The named improvements cannot yet be shown to add anything (R3, R23, R24).

### Mandatory before development

- [ ] Fix the extraction schema and constrain decision keys (R5).
- [ ] Write the registry, sufficiency rules and profile choice (R2, R6).
- [ ] Add the PRD traceability matrix and check it against the PRD (R1).
- [ ] Resize the evaluation and set binary release blockers (R12, R26).
- [ ] Reorder around a deployed thin slice (R9, R10).
- [ ] Set real spike thresholds, including latency at maximum length (R13, R14).
- [ ] Fix the cut order and map round dates to milestones (R16, R25).

### Recommended

Make exact matching tolerate ordinary formatting (R7). Define the Evidence Lock baseline (R3). Show verbatim quotes for confirmed items (R22). State the language scope (R4). Fix the test seam and latency reporting (R17, R18). Add the missing tests and demo backup (R19, R27).

### Optional

Simplify duplicated paths and documents (R8, R21), add a leave-page warning (R20) and offer a clean client copy (R28).

### Implementation readiness: 6/10

These scores are my judgement, not a formula.

| Area | Score /10 | Reason |
| --- | --- | --- |
| Integrity and security design | 8 | Exact spans, provenance, safe fallback, proportionate controls |
| Architecture choices | 7 | Small and appropriate; some duplication |
| Contracts and core rules | 4 | Schema gaps and an unwritten registry |
| Sequencing | 5 | Good gates, late integration |
| Schedule feasibility | 4 | Evaluation and M1 are underestimated |
| Judging focus | 6 | Right ideas, weak proof of difference |

### Final verdict: Ready with Corrections

The architecture does not need a redesign. The M0 spike can start once the official window opens. Feature development should wait for the mandatory items. If the PRD contradicts a proposed cut, or the window is far below 37 hours, treat the plan as **Not Ready** and re-scope.
