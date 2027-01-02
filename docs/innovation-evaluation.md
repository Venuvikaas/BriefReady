# ScopeProof release evaluation

The hosted release gate passed on 24 fresh synthetic requests. Hybrid review recovered **141 of 144 explicit facts (97.9%)**, with **zero unsupported confirmations** and **140 of 140 exact citations**. Basic Review recovered the same facts locally with zero provider calls. Source rules produced every confirmation.

| Measure | Hosted hybrid | Local Basic Review |
|---|---:|---:|
| Exact-label recall | 141/144 (97.9%) | 141/144 (97.9%) |
| Unsupported confirmations | 0/140 | 0/140 |
| Exact citations | 140/140 | 140/140 |
| Full / partial / Basic / failed results | 23 / 1 / 0 / 0 | 0 / 0 / 24 / 0 |
| Provider calls | 24 | 0 |
| Prompt / completion tokens | 16,914 / 34,348 | 0 / 0 |
| All-attempt latency p50 / p95 | 1.808 s / 3.365 s | — |

The three missed labels cover two access-role assignments and a map acceptance condition. One compound citation recovered two role assignments. The partial result retained its source-backed findings. The previous 30-case hosted run remains recorded separately at 157/168 and 0/155. [Historical hybrid results](hybrid-quality-gate.md)

## What the model added

An AI-assisted comparison with the local review judged **15 of 51 model-only suggestions (29.4%)** to present a useful source detail or ambiguity the local review missed. A suggestion counted only if its exact quote added an actionable decision or test context and the suggested category fit the wording. Duplicate facts, generic gaps and misclassified details counted against precision. These suggestions stayed open for review.

| Case | Useful suggestion IDs | New source context |
|---|---|---|
| `harbour-weather` | `suggestion-6` | Clarify how forecast warnings should read on a shared display. |
| `quilt-lending` | `suggestion-4` | Resolve what happens when two people expect the same loan. |
| `caterer-diet` | `suggestion-5` | Clarify the handling of imminent events. |
| `community-translation` | `suggestion-6` | Clarify whether the enquiry language affects handling. |
| `pocket-observatory` | `suggestion-7` | Visitors need a way to tell which information applies after cancellation. |
| `sound-walks` | `suggestion-5`, `suggestion-6` | Load the route map and handle a visitor starting halfway through. |
| `allergy-cards` | `suggestion-3`, `suggestion-5` | Supervisors can edit records. Staff may need an earlier version. |
| `weaving-archive` | `suggestion-5` | A donor may still be checking a provisional description. |
| `recycling-stops` | `suggestion-4` | A temporary stop may be on the other side of the street. |
| `greenhouse-roster` | `suggestion-6` | Clarify shift reassignment across groups. |
| `filing-desk` | `suggestion-6` | Clarify what happens when a file is under discussion in two places. |
| `local-theatre-props` | `suggestion-4` | Visitors need to know if a listing applies to their dates. |
| `toy-lending` | `suggestion-5` | Clarify how overlapping age ranges apply to toys. |

The runner recorded 15 question candidates whose IDs or text differed from Basic Review. Manual inspection of the generated wording found **zero additional case-specific clarifications**. For example, the greenhouse review surfaced cross-group shift reassignment in its evidence, then asked a general access-roles question. The dependency tie-breaker matched the previous ranking at 316 covered decision weight, zero uncovered critical decisions and 64 downstream planning concerns counted once per case. This split showed no ranking gain.

The scripted reviewer approved three test specifications and rejected one. The first restaurant validation took 893 ms in one local Edge run, including clicks, exports and assertions. There were no consenting participant sessions. Participant approval rates, completion times and independent semantic adjudication remain unmeasured. [Browser verification](usability.md)

## Freeze and scoring

The first isolated split (`2f3aa5ecbf225aa1793b5fc5b46bdbbbfdb59df9`) returned 129/140 on Basic Review with 12 unmatched rows. The unmatched rows included label omissions, differing interpretations of budget and timing labels, and at least one confirmed exclusion from incidental negation. The code fix added scoped-negation and ownership regressions. That split is now development data. [First split](../evaluation/innovation-holdout.json)

The corrected domain and server code was frozen at `cf7a074687a37244c5f8e3475f9847a58449fdfe` before writing the release cases. The separate split was frozen in `c0634e174e3f600f70c87d03ec239270d31d4c2d`. Its normalized hash is `0e60469fb1e7d096302691e3b9d26ac24ce91fcf4ffa96dec0e9ac317a8ee695`. The domain and server hash is `88b7a616030c273b0691a3d0840b5bdfb5b9b1709ac53736ff124f992182fd76`.

Recall requires an exact source span covering the gold text, matching key, owner and modality, plus the named milestone or atomic subject when labelled. The full handler used one paced free GPT-OSS 20B call per case. A Basic fallback or failed case would count as a miss for hybrid recall. The 90% recall and zero unsupported thresholds apply to this frozen split. The cases and labels are AI-authored synthetic English inputs. Scores depend on label coverage and the exact-match rubric.

```sh
node evaluation/hybrid-gate.ts --fixtures evaluation/innovation-release-holdout.json
node --env-file-if-exists=.env.local evaluation/hybrid-gate.ts --fixtures evaluation/innovation-release-holdout.json --live
```

[Case results](../evaluation/innovation-release-results.json) · [Frozen requests and labels](../evaluation/innovation-release-holdout.json) · [Evaluation runner](../evaluation/hybrid-gate.ts)
