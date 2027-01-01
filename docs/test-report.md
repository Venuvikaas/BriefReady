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

The P0 evaluation reference is this milestone's source with extraction guard `p0-1`, prompt `dev-4`, GPT-OSS 120B, and singleton question ranking. Replaying the stored development envelopes produced 40/40 exact confirmations and 38/40 covering citation-and-field matches. This is the P0 reference for same-envelope P1 comparison.
