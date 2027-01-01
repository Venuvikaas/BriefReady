# M0 verification

## Local checks

| Command | Observed result |
|---|---|
| `npm install` | Installed from the registry, generated the npm lockfile, and reported zero known vulnerabilities at install time. |
| `npm run lint` and `npm run typecheck` | Passed. |
| `npm test` | 23 passed. Structural checks cover raw UTF-16 spans, CRLF, hard wraps, exact quotes, repeated occurrence indexes, bounded schemas and the ten development fixtures. |
| `npm run build` | Passed. The production build generated the manual preview as a static route. |
| `npm run test:e2e -- --workers=1` | 5 passed against the production build on Microsoft Edge. Covered blank and oversized input, CRLF through preview and copy, clipboard denial, escaped markup, and viewports at 360, 768 and 1440 pixels. |

The UTF-16 boundary test caught a library length check that counted Unicode code points. The request contract now checks the JavaScript string length explicitly. The browser tests scope error assertions to the workspace so the framework’s route announcer stays independent.

## M0 dependencies

The starter code and development labels were prepared with AI assistance. Independent label review and the approved PRD and event schedule are pending. A provider with verified access, privacy terms and quota is needed for timed extraction calls and the maximum-length stress run. Provider quality, latency, cost and benchmark targets are unmeasured. The manual preview has zero model invocations.

## Hosting

The owner approved the first Vercel Production deployment of the manual preview. Vercel Authentication was set to All Deployments before publishing. The source manifest contained the app, configuration and npm lockfile. Vercel reported the deployment Ready in Production.

Signed-out requests to the [Production URL](https://briefready-rho-eight.vercel.app/), the deployment-specific URL and the team alias each returned HTTP 302 to Vercel sign-in. The project still reported All Deployments protection after publishing. The browser workflow was verified against the local production build.
