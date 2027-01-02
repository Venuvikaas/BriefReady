# BriefReady usability verification

## Structured self-test

The v2 plan targets 5–8 consenting participants. This record covers a structured browser self-test with zero participant sessions. There are no participant timings, comparison group, consent records, or testimonials.

| Scenario | Task | Observed outcome |
|---|---|---|
| 360 px, synthetic running-club request | Open Basic Review with the keyboard, select an exact source segment, and confirm the route map. | The route map appeared in the builder checklist with a user-selected citation. The POST review endpoint received zero requests. |
| 360 px, clipboard access denied | Activate Copy checklist with the keyboard. | The output received focus and its complete current text was selected. The error announced that manual copying was available. The page fit the viewport. |
| Desktop, protected signed-in Preview | Review the synthetic bike repair request, correct vague timing with an attested 18 February answer, and copy each artefact. | The timing question and unresolved line disappeared. The brief labelled the attestation, the original wording remained in history, and all three outputs reported successful copying. |
| Desktop, protected P1 Preview | Review the synthetic tool library, open evidence, and inspect questions and witnesses. | The contact-form sentence highlighted exactly. The combined question mapped to pages and feature scope. Witnesses were displayed separately from confirmed work. |

The local Edge walkthrough measured 55 ms from Basic Review activation to the result heading and 26 ms from saving the selected segment to the updated checklist. These are one-browser automation samples that include UI assertion time. The plan's 30% median time benefit and participant task-completion targets remain unmeasured.

The deployed walkthrough exposed a navigation friction point. A source highlight moved back to the original text without a direct way back to the finding. The release adds a Back to finding action that restores scroll position and keyboard focus to the citation. The review editing and copy controls completed the scripted and deployed checks.

## Hackathon fix verification

The browser suite tests three decisions on fresh synthetic requests at 360 px. It captures exact source highlights, verifies keyboard focus return, checks that hypothetical work stays out of the checklist, and records attested answers for booking, sign-in roles and page scope. It also tests pending and approved scope changes, compares downloaded Markdown with the visible outputs, and generates a PDF via the browser print styles. The cases exercise Basic Review with browser networking turned off after initial load.

No consenting participants were available for the paired study. A future session can pair two similarly sized synthetic requests, alternate which is reviewed manually first, and record elapsed time, completion, missed critical decisions and unsupported assumptions. Ask participants for consent before collecting any personal data. Keep assisted browser timings separate from participant measurements.

## ScopeProof browser verification

The 375 px Edge walkthrough approved four scope rows and three test specifications. It rejected a fourth specification and checked that the export omitted it. It downloaded the manifest and acceptance checklist, classified the five restaurant tasks, approved a gallery removal and revalidated against the new revision. The gallery changed from Authorized to Blocked. The contact form remained Authorized. The content, booking and access-role tests checked dependency changes after attested answers. The verification lab ran all eight mutations in the browser.

One local scripted Edge run took 893 ms from Basic Review activation to the completed first validation, including clicks, downloads and assertions. It made zero model requests. This is an automation observation. Participant approval rates and assisted-versus-manual completion times remain unmeasured.
