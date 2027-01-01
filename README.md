# BriefReady · ScopeProof

BriefReady turns a single website or simple web app request into an editable, evidence-linked scope review. It keeps the original text intact, labels what is confirmed or unclear, and produces a brief, builder checklist, and five or fewer prioritized client questions. Basic Review works locally without a model.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [the local preview](http://localhost:3000). You can load the synthetic bakery request or paste your own text.

For live mode, copy `.env.example` to `.env.local`, set `BRIEFREADY_LIVE=1`, and set `GROQ_API_KEY` to your GroqCloud key. Restart the server after updating the file. Live review sends the submitted request to the server and Groq. Basic Review runs in the browser.

For an offline walkthrough with the editing workspace, set `BRIEFREADY_BASIC=1`, keep `BRIEFREADY_LIVE=0`, leave `GROQ_API_KEY` empty, and choose **Basic Review**. Select a real source segment to confirm a finding manually. See the [release and demo guide](docs/release.md) for the protected deployment and a sample walkthrough.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The Playwright tests use the production build. On Windows with Microsoft Edge installed, set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` in PowerShell to run the suite with Edge.

## Reproduce the evaluation

Validate the ten development fixtures and the 8,000-code-unit stress fixture without calling a model.

```sh
npm run eval -- --dry-run
```

Use `GROQ_API_KEY` in the ignored `.env.local` file for GroqCloud, starting with one synthetic case to verify access. The spike uses the free-tier-eligible GPT-OSS 120B model, strict structured output, and a 20-second request deadline.

```sh
npm run eval -- --case dev-01-bakery
```

For a no-account local run, start llama.cpp on loopback at port 39171 with the Qwen3-4B-Instruct-2507 Q4_K_M model aliased as `qwen3-4b-instruct-2507-q4-k-m`, then run the same fixtures locally.

```sh
npm run eval -- --provider local
```

The runner uses synthetic fixtures and saves raw responses and diagnostics under the ignored `evaluation/results/` directory. Its citation checks are structural. Semantic support and recall need a separate review.

The comparison uses 30 frozen holdouts, one request per method and case, on the same Groq model and completion budget. Run the two methods separately within provider quota.

```sh
npm run eval -- --split holdout --method candidate --dry-run
npm run eval -- --split holdout --method candidate
npm run eval -- --split holdout --method baseline
npm run eval -- --split holdout --method replay --artifact evaluation/results/CANDIDATE.json
node evaluation/score.ts --candidate evaluation/results/CANDIDATE.json --baseline evaluation/results/BASELINE.json
```

Use the paths printed by the runner. It records each attempt in a checkpoint and stops on authorization, credit, or rate-limit errors. To continue with the same selection and settings, add `--resume` and the printed checkpoint path. Replay makes no provider calls. The scoring command generates a worksheet with method labels omitted. Use `--annotations` to aggregate adjudicated fact, unsupported confirmation, question coverage, and witness entries as described in the [evaluation rubric](evaluation/rubric.md).

## Implementation status

- The [v2 implementation plan](BriefReady_Architecture_Implementation_Plan_v2.md) defines the milestones.
- The [exact resolver](lib/domain/evidence.ts) preserves raw spans and requires an occurrence index for ambiguous repeated quotes. The [rubric](evaluation/rubric.md) and [10 synthetic development cases](evaluation/dev-cases.ts) support the provider spike.
- The [test report](docs/test-report.md) records the hosted spike results and milestone verification.
- The [usability record](docs/usability.md) describes the browser walkthrough and the participant research status.
