# BriefReady · ScopeProof

BriefReady turns a website or simple web app request into an evidence-backed scope review. Review original wording, compare decisions and dependencies, approve acceptance criteria, and export a versioned scope manifest. The Scope Firewall checks a structured coding plan against that revision and shows which tasks are authorized, blocked or still need review. Use Scope Delta to approve follow-up changes and revalidate the plan.

Basic Review, the compiler, the task validator and the adversarial verification lab run in your browser. The validator checks structured tasks before work starts. Code review and execution of acceptance tests are separate tasks. [Public reviewer demo](https://briefready-reviewer.vercel.app/) · [Scope Compiler walkthrough](docs/scope-compiler.md) · [Release and offline Windows guide](docs/release.md)

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Set `BRIEFREADY_PUBLIC_DEMO=1` in `.env.local` and restart the server to enable Basic Review. Open the [local workspace](http://localhost:3000), paste a request or load a synthetic example, and choose **Basic Review**.

For experimental live review, copy `.env.example` to `.env.local`, set `BRIEFREADY_PUBLIC_DEMO=0` and `BRIEFREADY_LIVE=1`, and add a server-only `GROQ_API_KEY`. Set `BRIEFREADY_GROQ_MODEL=openai/gpt-oss-20b` to use the free Preview model. Restart the server. Live review sends the submitted request to Groq. Edits, client replies and Basic Review stay in browser memory.

The app supports English website and simple web app requests up to 8,000 UTF-16 code units. Refreshing clears the workspace.

## Check a task plan offline

Download `scope-manifest.json` from the compiler and save the proposed plan as `task-plan.json`.

```sh
npm run scope:check -- scope-manifest.json task-plan.json
```

The command returns success only when every task is authorized. Use `--json` with `npm run --silent scope:check` for automation. [CLI usage and exit codes](docs/scope-compiler.md#scope-firewall-cli)

## Architecture

```mermaid
flowchart LR
  Source[Original request] --> Rules[Source rules and exact spans]
  Source -->|Experimental live only| AI[One bounded Groq call]
  AI --> Gates[Validate evidence and merge suggestions]
  Rules --> Gates
  Rules --> Ledger[Reviewed findings]
  Gates --> Ledger
  Client[Source edits and attested client answers] --> Ledger
  Ledger --> Decisions[Dependencies, questions and impact cards]
  Ledger --> Outputs[Brief, checklist and Markdown or PDF]
  Ledger --> Compiler[Approved scope and acceptance criteria]
  Compiler --> Manifest[Versioned scope manifest]
  Manifest --> Firewall[Structured task validation]
  Plan[Proposed coding plan] --> Firewall
```

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright uses the production build. On Windows with Microsoft Edge installed, set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` before running the browser suite.

## Reproduce the evaluation

Run the frozen release split locally and through the live handler.

```sh
node evaluation/hybrid-gate.ts --fixtures evaluation/innovation-release-holdout.json
node --env-file-if-exists=.env.local evaluation/hybrid-gate.ts --fixtures evaluation/innovation-release-holdout.json --live
```

The live run uses the existing free Groq credential and makes one bounded call per case. The 24-case release recovered 141 of 144 facts (97.9%) with zero unsupported confirmations. [ScopeProof results and limitations](docs/innovation-evaluation.md) · [Historical hybrid results](docs/hybrid-quality-gate.md)

### Hackathon comparison

```sh
node evaluation/hackathon.ts
node --env-file-if-exists=.env.local evaluation/hackathon.ts --paired
node evaluation/hackathon.ts --artifact evaluation/results/hackathon-RUN.json
```

The first command exercises the source rules on 12 synthetic requests. The second compares the prior candidate and hybrid against the same Groq response for each case, at one request per case. The third replays a saved run without calling Groq. The original hybrid recovered 51 of 61 explicit facts, which was below the 90% recall target. [Scores, methods and limitations](docs/hackathon-evaluation.md)

### Historical benchmark

```sh
npm run eval -- --dry-run
npm run eval -- --case dev-01-bakery
npm run eval -- --split holdout --method candidate
npm run eval -- --split holdout --method baseline
npm run eval -- --split holdout --method replay --artifact evaluation/results/CANDIDATE.json
node evaluation/score.ts --candidate evaluation/results/CANDIDATE.json --baseline evaluation/results/BASELINE.json
```

Use the actual files printed by the runner. Add `--resume` with its checkpoint path to continue a historical run with the same settings. Use `--annotations` with the scorer to aggregate semantic adjudication. For a no-account local spike, start llama.cpp on loopback port 39171 with the Qwen3-4B-Instruct-2507 Q4_K_M model aliased as `qwen3-4b-instruct-2507-q4-k-m`, then run `npm run eval -- --provider local`. [Evaluation rubric](evaluation/rubric.md)

## Project notes

- [v2 implementation plan](BriefReady_Architecture_Implementation_Plan_v2.md)
- [Historical hosted spike and milestone verification](docs/test-report.md)
- [Usability verification](docs/usability.md)
