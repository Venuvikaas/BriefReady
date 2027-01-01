# BriefReady release and demo guide

## Project and access

- [Source repository](https://github.com/Venuvikaas/BriefReady)
- [Protected live Preview](https://briefready-lxojk2e0p-venuvikaas.vercel.app/)
- [Protected Production](https://briefready-rho-eight.vercel.app/)
- [Test and evaluation record](test-report.md)

The live Preview requires Vercel project access. Without hosted access, run the editing workspace locally and choose Basic Review. Use Node.js 24, run `npm ci`, copy `.env.example` to `.env.local`, set `BRIEFREADY_BASIC=1`, keep `BRIEFREADY_LIVE=0` and leave `GROQ_API_KEY` empty, then run `npm run dev`. The review stays in the browser.

The frozen candidate missed the 90% explicit recall target and left one unsupported confirmed interpretation. Production therefore uses the editable Basic Review. The hardened live Preview is available for signed-in project reviewers. The post-freeze regression and smoke results are recorded in the test report.

An offline Windows reviewer ZIP built from `aae556d45a2b4f805f77203a5645b72ceb60044e` is available with the submission materials. With Node.js 24 installed, extract it and run `Start-BriefReady.cmd`, then open `http://127.0.0.1:3030`. The packaged server listens on loopback. I verified an extracted copy with external browser requests blocked and Basic Review fully editable.

## Three-minute walkthrough

Use this synthetic request so the audience can see exactly where the conclusions came from.

> Build a website so visitors can book tours of the greenhouse. Add a contact form. No online payments. An events calendar is optional. We will provide the logo. The draft is due soon. The launch date is TBD.

1. In the first 45 seconds, run a Live Review. Select the source highlight for the contact form and use Back to finding. Show where the exclusion, optional calendar, client logo, and unresolved timing appear.
2. In the next 45 seconds, open an Ambiguity Witness and the prioritized questions. Explain the two interpretations as possibilities and show that the combined scope question asks about both pages and required features.
3. In the next 45 seconds, record the synthetic client answer `Launch on 14 March`. Attest it, mark the decision settled, and acknowledge any superseded launch wording. Show the resulting question changes and the attested label in the brief. Copy the brief, checklist, or questions separately.
4. In the final 45 seconds, show the evaluation record and the limits of the evidence. If the model is unavailable, choose Basic Review, add a finding by selecting the contact-form source segment, and copy the checklist. The offline walkthrough uses the same editing path.

## Contributions and boundaries

Venuvikaas V owns the project and directed the scope and development workflow. Codex provided substantial assistance with implementation, tests, synthetic test drafting, analysis, and deployment. The running model for live analysis is GroqCloud GPT-OSS 120B. BriefReady uses Next.js, React, Tailwind CSS, Zod, Vitest, Playwright and Vercel. Third-party packages retain their respective terms.

The app accepts one English request up to 8,000 UTF-16 code units. Live reviews send the submitted text to GroqCloud. The app has no persistence for raw requests and makes no model calls during edits or Basic Review. Use synthetic or anonymized input. The free provider tier shares its quota across Preview and evaluations. [Groq data handling](https://console.groq.com/docs/your-data) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

## Event materials

The organizer’s Unstop page names an updated PDF, working project link, and source repository. It says qualified teams receive the form and detailed requirements through the official group. The partner’s published schedule lists a December 31 to January 2 final build period. The Unstop event listing gives an overall end date of January 8. The versioned implementation commits shown in the report were made on January 1. Confirm the qualified-team deadline and official submission form before filing. [BuildX Unstop listing](https://unstop.com/hackathons/meetandhack-hackathon-buildx-1847820/amp) · [We Code Coders event page](https://wecodecoders.in/events/meetandhack)

## Roadmap

The next product changes depend on the observed evaluation failures and consented usability feedback. Focus on recognizing explicit facts and their roles more consistently, inspecting ambiguity pairs with an independent reviewer, and making Basic Review easier to use on mobile. Session comparisons and downloadable artefacts remain outside the implemented v2 scope.
