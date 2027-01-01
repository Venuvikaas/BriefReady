# BriefReady · ScopeProof

BriefReady is a request review workspace for website and simple web app projects. The current M0 preview lets you paste a request, preview the original text, and copy it. It keeps the request in browser memory and uses no model calls.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [the local preview](http://localhost:3000). You can load the synthetic bakery request or paste your own text.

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

## Implementation status

- The [v2 implementation plan](BriefReady_Architecture_Implementation_Plan_v2.md) defines the milestones.
- The [exact resolver](lib/domain/evidence.ts) preserves raw spans and requires an occurrence index for ambiguous repeated quotes. The [draft rubric](evaluation/rubric.md) and [10 synthetic cases](evaluation/dev-cases.ts) prepare the provider spike.
- The [test report](docs/test-report.md) records checks and the remaining M0 dependencies.
