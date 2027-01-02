# BriefReady · ScopeProof

BriefReady helps freelancers and developers turn a client request into **reviewed implementation scope**. It links requirements to exact quotes or attested client replies, flags decisions that still need an answer, and exports the approved scope as a versioned JSON manifest. The **Scope Firewall** checks a proposed coding plan against that manifest before implementation starts.

[Open the public demo](https://briefready-reviewer.vercel.app/) · [Three-minute walkthrough](docs/scope-compiler.md#three-minute-walkthrough) · [Evaluation results](docs/innovation-evaluation.md)

## Try it with the restaurant example

1. Open the public demo, choose **Restaurant scope** under the synthetic examples, and run **Basic Review**.
2. Inspect the quoted evidence and approve the contact form, gallery, and payment exclusion. Approve their proposed **Given/When/Then** acceptance criteria to include them in the scope manifest download.
3. Select **Load restaurant task plan** and **Validate task plan**. The validator explains each decision and shows its evidence.

| Proposed task | Result | Why |
| --- | --- | --- |
| Build contact form | Authorized | The form is required and approved. |
| Create gallery | Authorized | The gallery is required and approved. |
| Integrate Stripe payments | Blocked | The client explicitly excluded payments. |
| Implement user login | Blocked | The client explicitly excluded accounts. |
| Build admin dashboard | Needs approval | The client still needs to decide whether it belongs in scope. |

Now enter `Remove the gallery.` in **Scope Delta**, attest to the reply, and approve the change. BriefReady creates a new manifest revision. Revalidate the plan against it to see the gallery become **Blocked** while the contact form remains **Authorized**.

## How it works

- **Evidence and clarification.** Deterministic source rules extract features, exclusions, ownership, deadlines, and budget constraints. Findings point to exact source spans. The Scope Impact Simulator compares plausible interpretations, and the dependency graph shows which planning decisions a clarification can affect.
- **Scope Compiler.** Explicit approvals become requirements in `scope-manifest.json`, together with stable requirement IDs, source spans or labelled client attestations, approved acceptance specifications, and open decisions. A SHA-256 digest of the canonical manifest contents identifies the revision.
- **Scope Firewall.** The same validator runs in the browser and the CLI. It checks the plan revision, task descriptions, operations, and requirement IDs against approved scope, including explicit exclusions. Its outputs are **Authorized**, **Blocked**, **Needs approval**, **Unsupported**, and **Invalid**. The gate covers structured task plans. Code review and acceptance-test execution are separate steps.
- **Adversarial verification lab.** Run synthetic mutations in the browser to see how the extraction rules handle changes such as negation, conflicting dates, and shifts in ownership.

```mermaid
flowchart LR
    Request["Client request"] --> Rules["Deterministic source rules"]
    Request -->|Experimental Live Review| API["POST /api/review"]
    API -->|Validated suggestions| Review["Evidence review and approval"]
    Rules --> Review
    Review --> Compiler["Scope Compiler"]
    Compiler --> Manifest["Versioned scope manifest"]
    Manifest --> Firewall["Scope Firewall"]
    Plan["Proposed task plan"] --> Firewall
```

The app uses **Next.js App Router**, **React**, **TypeScript**, **Tailwind CSS**, and **Zod**. Vitest covers domain and integration behavior. Playwright exercises the production build.

## Run locally

Use **Node.js 24** and npm.

```sh
git clone https://github.com/Venuvikaas/BriefReady.git
cd BriefReady
npm ci
```

Create `.env.local` with `BRIEFREADY_PUBLIC_DEMO=1`, then run `npm run dev`. Open [localhost:3000](http://localhost:3000) and choose **Basic Review**.

Basic Review runs in the browser without a model or API key. It accepts English requests for websites and simple web apps up to **8,000 UTF-16 code units**. The workspace keeps the request, replies, and approvals in browser memory for the current session. Refreshing clears the workspace. [Offline Windows instructions](docs/release.md#offline-reviewer-package)

<details>
<summary>Enable experimental Live Review locally</summary>

Copy [`.env.example`](.env.example) to `.env.local` and use these settings.

```dotenv
BRIEFREADY_PUBLIC_DEMO=0
BRIEFREADY_LIVE=1
BRIEFREADY_GROQ_MODEL=openai/gpt-oss-20b
GROQ_API_KEY=your_groq_api_key
```

Restart the dev server. Live Review sends the submitted request to Groq through `POST /api/review`. Each review can make one bounded provider call. Model suggestions stay open for review, and source rules handle automatic confirmations. Keep the API key server-side in the ignored `.env.local` file. The hosted live Preview requires Vercel sign-in. [Deployment and data handling](docs/release.md)

</details>

## Validate a task plan from the CLI

Download `scope-manifest.json` from the compiler and save the proposed task plan as `task-plan.json`. The plan carries a `schemaVersion`, a `manifestRevision`, and a list of tasks. Each task has an `id`, `description`, `subject`, `operation`, and `requirementIds`. Use the current revision and the IDs from the export.

```sh
npm run scope:check -- scope-manifest.json task-plan.json
npm run --silent scope:check -- --json scope-manifest.json task-plan.json
```

The CLI runs offline. It exits `0` when every task is Authorized, `1` when any task needs review or the plan is stale, and `2` when the invocation or input files are invalid. The JSON output can be used in CI or agent tooling. [Task schema and CLI guide](docs/scope-compiler.md#manifest-and-structured-tasks)

## Evaluation

On a frozen holdout of **24 synthetic requests**, Basic Review and hosted hybrid review both recovered **141 of 144 labelled facts (97.9%)**. All **140 confirmations** in each mode had exact source citations, with **zero unsupported confirmations** under the benchmark rubric. AI-assisted review found useful context in 15 of 51 model suggestions. The generated questions added zero case-specific clarifications.

The fixtures and labels were AI-authored. The report records the missed facts, model latency, and scoring method. [Evaluation report](docs/innovation-evaluation.md) · [Case-level results](evaluation/innovation-release-results.json)

```sh
node evaluation/hybrid-gate.ts --fixtures evaluation/innovation-release-holdout.json
```

The hosted replay loads the key from `.env.local` and makes one paced Groq call per case.

```sh
node --env-file-if-exists=.env.local evaluation/hybrid-gate.ts --fixtures evaluation/innovation-release-holdout.json --live
```

<details>
<summary>Historical benchmarks and replay commands</summary>

The 12-case hackathon comparison recovered 51 of 61 explicit facts with the initial hybrid. The paired run uses the same Groq response for both methods, with one call per case. Replay reads a saved artifact locally. [Hackathon comparison](docs/hackathon-evaluation.md) · [Earlier hybrid gate](docs/hybrid-quality-gate.md)

```sh
node evaluation/hackathon.ts
node --env-file-if-exists=.env.local evaluation/hackathon.ts --paired
node evaluation/hackathon.ts --artifact evaluation/results/hackathon-RUN.json
```

```sh
npm run eval -- --dry-run
npm run eval -- --case dev-01-bakery
npm run eval -- --split holdout --method candidate
npm run eval -- --split holdout --method baseline
npm run eval -- --split holdout --method replay --artifact evaluation/results/CANDIDATE.json
node evaluation/score.ts --candidate evaluation/results/CANDIDATE.json --baseline evaluation/results/BASELINE.json
```

Use the artifact paths printed by the runner. Use `--resume` with a checkpoint to continue a historical run and `--annotations` to aggregate semantic adjudication. For the local model spike, run llama.cpp on loopback port `39171` with Qwen3-4B-Instruct-2507 Q4_K_M aliased as `qwen3-4b-instruct-2507-q4-k-m`, then run `npm run eval -- --provider local`. [Scoring rubric](evaluation/rubric.md) · [Milestone test report](docs/test-report.md)

</details>

## Verify the build

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

On Windows with Microsoft Edge installed, you can set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` before running the browser suite. [GitHub Actions](https://github.com/Venuvikaas/BriefReady/actions/workflows/ci.yml)

[Release guide](docs/release.md) · [v2 implementation plan](BriefReady_Architecture_Implementation_Plan_v2.md) · [Usability verification](docs/usability.md)
