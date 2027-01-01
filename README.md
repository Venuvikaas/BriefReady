# BriefReady · ScopeProof

BriefReady turns a website or simple web app request into an editable scope review with exact source evidence. It produces a brief, a builder checklist, and up to five prioritized client questions. Use the Scope Impact Simulator to discuss a decision, approve changes from a client reply in Scope Delta, and download Markdown or print the reviewed result.

Try the [public reviewer demo](https://briefready-reviewer.vercel.app/) without signing in. Basic Review runs in your browser. The [release guide](docs/release.md) includes a three-minute walkthrough and offline Windows instructions.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Set `BRIEFREADY_PUBLIC_DEMO=1` in `.env.local` and restart the server to enable Basic Review. Open the [local workspace](http://localhost:3000), paste a request or load a synthetic example, and choose **Basic Review**.

For experimental live review, copy `.env.example` to `.env.local`, set `BRIEFREADY_PUBLIC_DEMO=0` and `BRIEFREADY_LIVE=1`, and add a server-only `GROQ_API_KEY`. Set `BRIEFREADY_GROQ_MODEL=openai/gpt-oss-20b` to use the free Preview model. Restart the server. Live review sends the submitted request to Groq. Edits, client replies and Basic Review stay in browser memory.

The app supports English website and simple web app requests up to 8,000 UTF-16 code units. Refreshing clears the workspace.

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
  Ledger --> Outputs[Impact cards, questions, brief and checklist]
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

Run the current validation split locally and through the live handler.

```sh
node evaluation/hybrid-gate.ts --fixtures evaluation/hybrid-gate-validation.json
node --env-file-if-exists=.env.local evaluation/hybrid-gate.ts --fixtures evaluation/hybrid-gate-validation.json --live
```

The live run uses the existing free Groq credential and makes one bounded call per case. The frozen 30-case run recovered 157 of 168 facts with 0 unsupported confirmations. [Hybrid evaluation results, rubric, and revision history](docs/hybrid-quality-gate.md)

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
