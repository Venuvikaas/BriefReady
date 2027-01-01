# BriefReady verification

## Local checks

| Command | Observed result |
|---|---|
| `npm install` | Installed from the registry, generated the npm lockfile, and reported zero known vulnerabilities at install time. |
| `npm run lint` and `npm run typecheck` | Passed. |
| `npm test` | 36 passed. Checks cover exact UTF-16 evidence, repeated occurrences, bounded schemas, baseline decision and polarity guards, provider errors, one-call behavior and the ten development fixtures. |
| `npm run build` | Passed. The production build generated the manual preview as a static route. |
| `npm run test:e2e -- --workers=1` | 5 passed against the production build on Microsoft Edge. Covered blank and oversized input, CRLF through preview and copy, clipboard denial, escaped markup, and viewports at 360, 768 and 1440 pixels. |

The UTF-16 boundary test caught a library length check that counted Unicode code points. The request contract now checks the JavaScript string length explicitly. The browser tests scope error assertions to the workspace so the framework’s route announcer stays independent.

## M0 dependencies

The starter code and development labels were prepared with AI assistance. The approved PRD is present in the project folder and was reviewed. Independent label review and official event dates remain pending. Timed calls use synthetic fixtures. The protected manual preview makes zero model calls.

## Local live model spike

I ran two passes on the same 10 synthetic development fixtures and a separate 8,000 UTF-16 code-unit stress fixture. Both used Qwen3-4B-Instruct-2507 Q4_K_M through llama.cpp b13880 with Vulkan on the RTX 5060 Laptop GPU. The downloaded runtime and model passed SHA-256 verification. The model server listened only on loopback, and the evaluation incurred no provider charges. [Model card](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF), [runtime release](https://github.com/ggml-org/llama.cpp/releases/tag/b13880)

| Local run | Valid dev envelopes | Full / partial / failure | Full p50 / p95 | Stress result | Matching citations and fields |
|---|---:|---:|---:|---|---:|
| dev-2 prompt, m0-1 guards | 9/10 | 7 / 2 / 1 | 8.301 s / 13.452 s | Partial in 11.574 s, 0/4 matching explicit labels | 0/40 |
| dev-3 prompt, m0-1 guards | 10/10 | 10 / 0 / 0 | 7.543 s / 9.610 s | Full in 7.644 s, 1/4 matching explicit labels | 8/40 |
| dev-3 envelope replay, m0-2 guards | Same recorded envelopes | No provider calls | N/A | 3/4 matching explicit labels | 20/40 |

The first run timed out on dev-01 after 20.012 seconds. The second run captured all envelopes within the deadline, but marked a website-or-dashboard alternative as required scope. The m0-2 guard now keeps that alternative Unclear, derives fixed goal and exclusion fields from the source, and recognizes an explicitly named sole page or screen. The replay had 22/22 development confirmations with exact evidence. The 20/40 figure counts a covering exact citation plus matching key, modality, owner and required milestone. Independent semantic recall and precision remain unmeasured. The local model has not passed the M0 quality gate.

Raw synthetic runs and the replay are in the ignored `evaluation/results/` directory. The calibrated artifact can be replayed with `npm run eval -- --method replay --artifact evaluation/results/m0-2027-01-01T12-07-54-541Z.json`. No holdout cases were run.

## Hosted provider

The Vercel project issued a short-lived OIDC credential and AI Gateway reported a zero credit balance. Vercel requires a valid payment method for its included credits. The hosted spike used GroqCloud Free with GPT-OSS 120B. Groq documents strict structured output, free-tier limits of 10 requests per minute and 100 per day for this model, and limited retention exceptions for reliability or abuse monitoring. The runner paces hosted calls and stops on quota or authorization failures. The dedicated 30-day key expires January 31, 2027 and is stored in the Git-ignored local environment. [Vercel setup](https://vercel.com/docs/ai-gateway/getting-started), [Groq structured outputs](https://console.groq.com/docs/structured-outputs), [rate limits](https://console.groq.com/docs/rate-limits), [data handling](https://console.groq.com/docs/your-data)

| Hosted run | Valid dev envelopes | Full p50 / p95 | Matching citations and fields | Stress result |
|---|---:|---:|---:|---|
| First smoke | 1/1 | 2.701 s | 5/5 | Separate run |
| Initial development | 10/10 | 1.518 s / 2.803 s | 27/40 | HTTP 400 |
| Calibrated development and stress | 10/10 | 1.552 s / 2.358 s | 38/40 | Full in 1.220 s, 4/4 |
| Calibrated envelope replay with `m0-4` guards | Same recorded envelopes | No provider calls | 38/40 | 4/4 |

The calibrated development calls used 16,661 input tokens and 10,643 completion tokens. The separate stress request used 3,511 input tokens and 624 completion tokens. The input stress case has 8,000 UTF-16 code units. Compact source tuples and a smaller completion budget for long inputs bring that case within the free-tier token budget.

In the calibrated run, the model missed a competing launch date and marked the other date Confirmed. The guard now checks the original text for competing dates for the same milestone. A regression test covers the missed candidate, and replay kept the date Unclear. All 40 Confirmed findings in the replay had exact source evidence. An AI-assisted review judged 39 of 40 explicit facts recovered semantically. The strict diagnostic counted 38 of 40 because one source span omitted the gold span’s introductory wording. Independent label review and holdout evaluation are pending.

The measured development runs meet the M0 gate for taking the hosted provider into M1. The recorded envelopes are local under `evaluation/results/`. Replay using `npm run eval -- --method replay --artifact evaluation/results/m0-2027-01-01T13-31-24-893Z.json`.

## Hosting

The owner approved the first Vercel Production deployment of the manual preview. Vercel Authentication was set to All Deployments before publishing. The source manifest contained the app, configuration and npm lockfile. Vercel reported the deployment Ready in Production.

Signed-out requests to the [Production URL](https://briefready-rho-eight.vercel.app/), the deployment-specific URL and the team alias each returned HTTP 302 to Vercel sign-in. The project still reported All Deployments protection after publishing. The browser workflow was verified against the local production build.

The active Vercel firewall rule limits `POST /api/review` to five requests per minute per IP. Signed-out POST requests received HTTP 401. Repeated signed-in requests hit HTTP 429 and displayed the rate-limit message with Basic Review.

## M1 local verification

Typecheck, lint, the production build, 51 domain and integration tests, and nine browser tests passed. Integration tests covered exact evidence, one provider call, invalid inputs, and safe degradation. Browser tests covered the actual same-origin route, the existing manual preview, copying a live result, the network fallback, and cancelling stale work. A scan of 11 client assets found no Groq credential.

A real request through the local production build returned four exact confirmations in 2.894 seconds. The initial probe exposed a difference between the Next.js listener URL and the browser host. The route now checks the HTTP host and preserves the origin protocol check. A browser regression covers the actual same-origin POST.

The [protected M1 Preview](https://briefready-32bm63rnj-venuvikaas.vercel.app/) returned HTTP 302 when signed out. A signed-in florist request confirmed the goal and contact form, preserved the payment exclusion and optional gallery, kept ASAP Unclear, and marked acceptance criteria Missing. The visible draft copied successfully and the local Basic Review action worked from the deployed page. The Groq key is a sensitive Preview variable. M1 passed.

## M2 verification and P0 reference

The [protected M2 Preview](https://briefready-m4mmkr7gr-venuvikaas.vercel.app/) ran a fresh bike repair website request through Groq. The returned checklist contained the required contact form. The draft preserved the optional gallery, payments exclusion, and unresolved timing. I saved a synthetic attested launch answer in the deployed review. The previous request wording stayed in finding history, the draft identified the attestation, timing disappeared from open questions, and each of the three outputs copied separately.

The local production-build browser suite passed all 10 tests. The tests covered manually confirming an exact source segment in Basic Review, retrying a failed live review without losing edits, independent clipboard contents, and cancelling and accepting discard. The domain and integration suite passed 56 checks, including exact span integrity, unverified edits, excluding optional work from mandatory output, and skipping the provider for clearly out-of-scope scripts.

The P0 evaluation reference is commit `23f1f28bb5a0e0a3e045ae8e747b7e986cdd40cb` with extraction guard `p0-1`, prompt `dev-4`, GPT-OSS 120B, and singleton question ranking. Replaying the stored development envelopes produced 40/40 exact confirmations and 38/40 covering citation-and-field matches. This is the P0 reference for same-envelope P1 comparison. [M2 GitHub Actions](https://github.com/Venuvikaas/BriefReady/actions/runs/53150087258)

## M3 verification

The [protected P1 Preview](https://briefready-nyjrh8kyv-venuvikaas.vercel.app/) ran a fresh tool-library request. The contact form highlight selected the exact raw sentence, the witness cards used real source context, and a combined question asked for both pages and required features. The output preserved excluded payments, optional gallery and uncertain drafting time. The model omitted a vague mention of launch scheduling on this request. Tests passed for source highlighting, current and historical findings, explicit conflict handling, the coverage algorithm, and maintaining the existing copy and fallback flows.

On 10 stored development envelopes, P1 removed one duplicate dashboard finding and preserved all 38 strict citation-and-field matches out of 40. P1 kept 39/39 exact confirmed spans. Template witnesses mapped to 12/12 labelled eligible development decisions. Singleton, static, and greedy ranking each mapped to 33/33 labelled critical development decisions. These are structural diagnostics over development labels. In the six-blocker unit fixture, singleton ranking covered five, static ranking covered six in five questions, and greedy covered six in four questions. Greedy also left fewer uncovered blockers in the extended overlap fixture.

## E1 freeze

The frozen split contains 10 development requests and 30 separate supported-language holdout requests. Stress requests are outside the holdout. The 30 holdouts have 145 explicit fact labels, 81 critical open decision labels and 62 witness eligibility labels. Labels were prepared with AI assistance after the P1 development smoke. Independent adjudication had not been supplied at freeze.

| Setting | Frozen value |
|---|---|
| Holdout JSON SHA-256 | `a97ae864bc4dc23f7a4c9497b74370e13050cb1e5cbbfb27aaad183952858719` |
| Development registry and stress JSON SHA-256 | `c2a66fea4019fa289923f49aa99597fa8927b63af0c5d1a3db84477a2d777a9b` |
| Hosted model and budget | GroqCloud Free GPT-OSS 120B, low reasoning, 3,000 completion tokens, 20-second timeout for both methods |
| Conventional comparison | Direct structured brief `direct-brief-1` with facts, unresolved details, five questions and a draft |
| Candidate | Extraction prompt `dev-4`, Evidence Lock `p1-1`, template witnesses and greedy coverage |
| Replay comparison | P0 extraction guard `p0-1` and singleton ranking, with static and greedy comparison on the P1 pool |

Zero-call preflight validated the split and the gold spans. The baseline's development smoke returned valid structured output in 2.611 seconds. The holdout run uses the unchanged fixtures and writes one local checkpoint record per attempted case.

## Frozen candidate findings

The candidate attempted all 30 holdouts from commit `861f6d2e81ee4a676227c22e8ee6bdcf44a0cedf`. It returned 29 full reviews and one HTTP 400 structured-output failure. The failure counts as a miss. Full reviews took 1.649 s at p50 and 2.578 s at p95. All attempts took 1.649 s at p50 and 2.645 s at p95. The provider reported 48,524 input tokens and 33,966 completion tokens for successful calls.

All 114 Confirmed findings had exact spans, and 107 of 145 gold facts matched the strict citation-and-field diagnostic. Frozen P0 replay produced 116 confirmations and the same 107 strict matches. P1 recognized a notification versus alerts contradiction and removed one repeated candidate from the same span. The ranking methods each mapped 75/81 gold critical decisions. Witness templates mapped to 54/62 eligible decisions. The frozen candidate also confirmed a vague design instruction and returned several witness pairs that conflicted with decisions already stated in the raw request. Source exactness and template ID matches alone did not establish release readiness.

The separate post-freeze `p1-2` Preview guard keeps vague design and product-purpose statements routed as separate required features open, treats stated budgets as constraints, and suppresses alternatives that contradict an explicit scope boundary, content assignment, or acceptance condition. The `p1-1` implementation remains available in deterministic replay. These fixes are checked with distinct tests and a fresh smoke, and the frozen metric values stay attached to `p1-1`.

The post-freeze regression replay changed seven finding rows and removed eight witness pairs across 13 cases. It used zero new provider calls and provides a regression check on known cases. It is excluded from independent holdout performance claims.

## M4 same-model holdout comparison

All 60 frozen calls were attempted. The two methods used GroqCloud Free with the same GPT-OSS 120B model, completion budget and deadline. Each unsuccessful case counts as a miss in its method's denominator. Provider usage below is the usage Groq returned for successful responses. The exercise used no paid provider calls.

| Measure | Direct-brief baseline | BriefReady candidate `p1-1` |
|---|---:|---:|
| Full / partial / Basic / failure | 28 / 0 / 0 / 2 | 29 / 0 / 0 / 1 |
| Full latency p50 / p95 | 1.436 s / 2.530 s | 1.649 s / 2.578 s |
| All-attempt latency p50 / p95 | 1.416 s / 2.530 s | 1.649 s / 2.645 s |
| Input / completion tokens | 21,262 / 24,949 | 48,524 / 33,966 |
| Exact confirmed evidence | Inapplicable | 114/114 |
| Recovered explicit facts, AI-assisted review | 47/145 (32.4%) | 107/145 (73.8%) |
| Unsupported confirmations, AI-assisted review | 21/162 | 1/114 |
| Gold critical decisions covered in top five, AI-assisted review | 34/81 (42.0%) | 75/81 (92.6%) |
| Eligible decisions with a valid witness, AI-assisted review | Inapplicable | 54/62 (87.1%) |

The project review annotated all 60 outputs with explicit AI-assisted provenance. It checked the returned fact meaning, modality and owner against the gold labels. The observed candidate recall misses include explicit exclusions outside current keyword coverage, ownership and design mapping, and timing evidence that was rejected or omitted. The baseline often assigned stated goals and builder tasks to the client. Its output also contained assumed screen counts and conflicting dates in its confirmed list. Independent human review remains outstanding. The candidate's 90% recall and zero-unsupported targets did not pass. The witness and question percentages are exploratory without independent adjudication.

P0 replay confirmed 116 rows to P1's 114. P1 withheld an unsafe notification requirement when the source also excluded alerts, and removed a duplicate anchored row. Both recovered 107 strict gold matches. Singleton, static, and greedy question ranking each mapped 75/81 gold critical decisions in this split. The smaller synthetic fixture demonstrates a ranking gain, and the frozen split recorded no coverage gain. P0 provided no witnesses. P1 supplied witnesses for 54 gold-eligible keys, and the review identified eight incompatible extra pairs. The separate `p1-2` regression removed those eight pairs on the saved envelopes. Basic Review and both projections kept possibilities out of mandatory work.

To reproduce the comparison, use the commands in the README. Saved checkpoints, annotated case pairs, and the zero-call replay are stored locally under `evaluation/results/`. The initial results remain preserved.

## M5 release

The approved Production release uses the Basic Review editing workspace at [the existing project URL](https://briefready-rho-eight.vercel.app/). Deployment `dpl_HFvkUVvZQNv7oBa5PyWeTX1gjwe2` was Ready, and signed-out page and API probes returned HTTP 302 and HTTP 401. Vercel Authentication is enabled for all deployments and the review firewall limit was verified during M1. The signed-in Production check added a contact form from an exact source segment, labelled it user-selected, and included it in the builder checklist. Production uses no Groq key or model calls.

The [hardened `p1-2` Preview](https://briefready-lxojk2e0p-venuvikaas.vercel.app/) ran a fresh theatre website request. Four facts were Confirmed with exact evidence. Vague design and drafting time stayed Unclear, payments stayed excluded, and the gallery stayed optional. The builder checklist contained the contact form. The fix passed the observed smoke and regression checks. The frozen automated Production gate remains unmet.

The release checks passed typecheck, lint, build, 63 unit and route tests, and 11 browser tests on release commit `a5e469455f32d5293035dbeba19f6591467ada63`. The verified Windows package runs Basic Review offline with Node.js 24. A fresh ZIP extraction passed the no-credential scan, static asset checks, manual confirmation, and checklist projection with external browser requests blocked. The two-page submission PDF was checked visually and for working link annotations. Event filing is pending the qualified-team form. [Release GitHub Actions](https://github.com/Venuvikaas/BriefReady/actions/runs/53153902596) · [Usability verification](usability.md)
