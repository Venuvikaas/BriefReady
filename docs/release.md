# BriefReady release and demo guide

## Access

- [Public reviewer demo](https://briefready-reviewer.vercel.app/)
- [Source repository](https://github.com/Venuvikaas/BriefReady)
- [Scope Compiler and Firewall guide](scope-compiler.md)
- [ScopeProof holdout and model comparison](innovation-evaluation.md)
- [Protected experimental live Preview](https://briefready-asdp4uqxr-venuvikaas.vercel.app/)
- [Protected Production](https://briefready-rho-eight.vercel.app/)

The reviewer demo opens without a Vercel account. It runs Basic Review in the browser and disables the model endpoint. The existing Vercel project requires sign-in. Its experimental live Preview limits `POST /api/review` to five requests per minute per IP, with an 8,000 UTF-16 code-unit text limit and a 20-second provider deadline. Live sends the original request to GroqCloud. Edits and follow-up comparisons stay in memory.

The protected hybrid Preview uses the free GPT-OSS 20B model. The ScopeProof release recovered 141 of 144 explicit facts (97.9%) with zero unsupported confirmations on a fresh 24-case synthetic holdout. Source rules control automated confirmations and AI suggestions remain open for clarification.

## ScopeProof release verification

Public reviewer Production `dpl_6NB6PbAtAPWqXhJhFRFMwgfTk4Ww` and authenticated Preview `dpl_CsW3nuqBkAjEtyvhtu2vreAYZh2S` reached Ready from source revision `c0634e174e3f600f70c87d03ec239270d31d4c2d`. The public URL returned HTTP 200 and its model endpoint returned no-store HTTP 404. The protected Preview and protected Production returned HTTP 302 for the page and HTTP 401 for model calls in a signed-out session. Vercel Authentication covers all deployments on the live project. Vercel Hobby and Groq's existing free tier provided the release resources.

Lint, type checking, 102 unit and integration tests, the production build and 18 local Edge browser tests passed. All seven reviewer browser checks also passed against the public deployment in fresh signed-out contexts and against the extracted Windows package. The package was scanned for environment files and credentials. The updated two-page submission PDF was rendered and its five link annotations were checked.

The source checkout also ships the Scope Firewall CLI. It uses the browser validator on exported files, supports JSON output, and fails the check when any task needs review. The integration suite checks stale revisions, malformed files and blocked tasks. The reviewer suite feeds its downloaded manifest and browser task plan into the CLI and verifies the same decisions. The Basic Review replay matched all 24 release cases and made zero model calls. [CLI usage](scope-compiler.md#scope-firewall-cli)

## Historical hybrid Preview verification

Preview deployment `dpl_JaGTuuozgaLPH2pj1nKqfkn5isc3` reached Ready at source revision `d54fe56f57bd86219d92d8d05ce10ea873a71417`, which contains the evaluated candidate `dbd85d1fa4dfede45ac4f35a9e6613b2ee1a201c`. Signed-out page and model requests returned HTTP 302 and 401. Vercel Authentication covers all deployments in the live project. The public Basic Review URL returned HTTP 200.

The production build completed a separate synthetic request with the hosted 20B model on loopback. It returned four source-backed confirmations and one open model suggestion with a no-store response. Lint, typechecking, 85 unit and integration tests, the production build, and 16 browser tests passed. The model attempts used Groq's free quota and the Vercel team uses Hobby. [Validation record](hybrid-quality-gate.md)

## Hackathon reviewer release verification

The reviewer Production deployment `dpl_5vHWfa85PZxzy3m1ogaZDRk5iFkK` and authenticated Preview `dpl_99AmLgpZNrmzotAu5EyN1UyVWGAf` both reached Ready from revision `4b506103fc0d25c9d221924bb42c5dabe37cef99`. The original Production deployment retained its sign-in requirement.

- Fresh signed-out Edge contexts passed all five public reviewer checks, including 360 px review, evidence highlighting, deliberate client attestation, scope change approval, Markdown and browser PDF. The public POST endpoint returned no-store HTTP 404. The public project contained only the local demo setting.
- Signed-out requests to the original Production and the experimental Preview received HTTP 302 for the page and HTTP 401 for the API. The active project firewall targets only `POST /api/review`, with a five-request limit per IP in a 60-second window. The original rate-limit smoke is in the [historical test report](test-report.md).
- The release build completed a real Groq hybrid review on loopback using a synthetic request. Timeout, refusal, malformed results and quota fallback were exercised separately in the integration or browser tests.
- The extracted Windows ZIP ran at 360 px with external browser requests blocked and zero model calls. It passed a scan for environment files and the local Groq credential. The two-page submission PDF was checked for layout and its five link annotations.
- Lint, types, 81 unit and integration tests, the production build and 16 local browser tests passed. [GitHub Actions verification](https://github.com/Venuvikaas/BriefReady/actions/runs/53178591184)

## Offline reviewer package

Extract `BriefReady-ScopeProof-offline-Windows.zip` from the submission materials. Install Node.js 24 if needed, run `Start-BriefReady.cmd`, and open `http://127.0.0.1:3030`. The server listens on loopback. The package contains its runtime dependencies. With a source checkout, run `npm ci`, set `BRIEFREADY_PUBLIC_DEMO=1`, and run `npm run dev`.

## Three-minute walkthrough

1. **0:00–0:45.** Load **Restaurant scope** in the public reviewer and choose **Basic Review**. Inspect the exact evidence. Approve the contact form, gallery and payment exclusion under **Scope approvals**.
2. **0:45–1:30.** Approve **Form availability**, **Gallery contents** and **Payments exclusion** in **Acceptance criteria**. Download the manifest and acceptance checklist. Load the restaurant task plan and check all five tasks.
3. **1:30–2:15.** Compare, attest and approve `Remove the gallery.` in **Scope Delta**. The original plan is stale. Revalidate with the current revision to see the gallery blocked and the contact form authorized.
4. **2:15–3:00.** Run the **Adversarial verification lab** locally and compare the hybrid and Basic results in the evaluation report. Use **Booking clarification** to compare staff-approved requests and instant confirmation, with the affected planning concerns in the dependency graph.

## Contributions and data

Venuvikaas Vasudevan is the solo entrant and project owner. Codex provided substantial assistance with planning, implementation, tests, synthetic fixtures, analysis, deployment, and documentation. BriefReady uses Next.js, React, Tailwind CSS, Zod, Vitest, Playwright and Vercel. The current experimental Preview uses GroqCloud GPT-OSS 20B. Third-party packages retain their respective terms.

Use synthetic or anonymized input. The browser clears in-memory requests, replies and edits on refresh. Live requests are subject to the provider’s data-handling terms and free-tier quota. [Groq data handling](https://console.groq.com/docs/your-data) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

## Event materials

The public BuildX listing requests an updated PDF, working project link and source repository. Qualified teams receive the filing instructions in the official group. The partner calendar lists the final build ending on January 2, 2027 at 10:00 a.m. IST. The BuildX listing gives January 8 as the overall event end date. [BuildX listing](https://unstop.com/hackathons/meetandhack-hackathon-buildx-1847820/amp) · [We Code Coders schedule](https://wecodecoders.in/events/meetandhack)

The [usability record](usability.md) describes automated walkthroughs and participant research status. Additional languages, uploads, accounts and team collaboration remain outside this release.
