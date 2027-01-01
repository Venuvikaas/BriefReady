# Hybrid review quality gate

## Method

The `hybrid-2.3` candidate was frozen in `dbd85d1fa4dfede45ac4f35a9e6613b2ee1a201c` before the 30 synthetic validation requests and 168 gold labels were authored. The validation split was frozen in `d54fe56f57bd86219d92d8d05ce10ea873a71417`. The normalized split hash is `3d9207637ba550d28d02798011a48f1419c3ae1165d01aa2837cd2cbd8207cb4`. The domain and server code hash is `19f097873964003ef0320e89cb8a10f098c26a66caa4a7876597621acdd6c460`.

The runner invokes the production review handler once for each synthetic English website or web app request. Each hosted attempt uses one free GroqCloud GPT-OSS 20B call, prompt `hybrid-suggestions-2`, medium reasoning, a 3,600 completion-token cap for these short requests, and a 20-second provider deadline. The independent source rules confirm facts. The model contributes clarification suggestions with verbatim quotes, and the handler checks each quote against its original span.

A recovery requires a citation covering the gold span and matching the decision, owner, modality and named milestone. Each confirmed row is checked for exact UTF-16 evidence, and all unmatched confirmations are reported. Basic, failed and unattempted cases count as misses in the hosted denominator. The goal is at least 90% recall and zero unsupported confirmations. The evidence comes from synthetic requests, AI-assisted labels and AI-assisted semantic inspection. The inspection checks whole statements, including compound scope, negation and ownership.

## Final result

**Passed.** Hybrid review recovered **157/168 explicit facts (93.5%)** with **0/155 unsupported confirmations** and **155/155 exact source citations**. Two compound confirmations covered more than one fact. The Basic Review ablation recovered the same 157 facts. The hosted result used the model for supplementary clarification and the source rules for all confirmations. All hosted confirmation rows matched the semantically inspected local rows.

| Measure | Hosted hybrid | Basic Review |
|---|---:|---:|
| Recall | 157/168 (93.5%) | 157/168 (93.5%) |
| Unsupported confirmations | 0/155 | 0/155 |
| Exact source citations | 155/155 | 155/155 |
| Full / partial / basic / failure | 28 / 2 / 0 / 0 | 0 / 0 / 30 / 0 |
| Provider calls | 30 | 0 |
| Prompt / completion tokens | 20,999 / 41,202 | 0 / 0 |
| All-attempt p50 / p95 | 1.695 / 3.273 s | — |
| Full-review p50 / p95 | 1.695 / 3.273 s | — |

Misses include combined form-routing wording, an unusual booking control, two content statements where shared subject terms triggered a conservative conflict, and the distinction between a booking form and instant booking. The report keeps those misses in the denominator.

[Machine-readable case results](../evaluation/hybrid-gate-validation-results.json)

## Development history

| Candidate | Frozen split later used for development | Deterministic ceiling | Hosted attempt |
|---|---|---:|---|
| `hybrid-2` | First 30 cases | 131/147 (89.1%) | Stopped after two complete calls because the ceiling missed the gate. |
| `hybrid-2.1` | Second 30 cases | 150/165 (90.9%) | Stopped after two calls. One returned Basic Review after Groq rejected the structured response, making 90% unattainable on the split. |

The development replays informed changes to actor and scope parsing, clause boundaries, named milestones and flexibility. The model contract changed to a smaller exact-span suggestion schema. A post-tuning local replay recovered 147/147 and 165/165 facts on the two development sets. The older 12-case and historical 30-case measurements remain in the [hackathon evaluation](hackathon-evaluation.md).

## Reproduce

Use Node.js 24. The first command runs the local ablation. The second makes one paced call per case using the existing free Groq credential from the ignored `.env.local` file. Reports are written to `evaluation/results/`.

```sh
node evaluation/hybrid-gate.ts --fixtures evaluation/hybrid-gate-validation.json
node --env-file-if-exists=.env.local evaluation/hybrid-gate.ts --fixtures evaluation/hybrid-gate-validation.json --live
```

[Frozen validation cases](../evaluation/hybrid-gate-validation.json) · [Runner](../evaluation/hybrid-gate.ts) · [Groq free-tier limits](https://console.groq.com/docs/rate-limits)
