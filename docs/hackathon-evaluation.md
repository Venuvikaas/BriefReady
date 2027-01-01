# Hackathon fix evaluation

Later candidates and frozen splits are in the [hybrid quality gate record](hybrid-quality-gate.md).

## Fresh synthetic holdout

Twelve English website and simple web app requests, with 61 explicit facts, were authored after the initial extraction and impact rules were fixed. The fixture hash is `bc5aaff8cb2eaff33644d772d98e09bd5d2ee98f49fc48b0e682be54d980804f`. The source extractor and merge file hashes before fixture creation began were `524dd4df` and `feba909c`. The fixtures and initial scoring labels were AI-authored. There was no independent human adjudication.

The paired run requested one strict structured response per case from GroqCloud GPT-OSS 120B using prompt `dev-4`, a 3,000 completion-token cap, and a 20-second deadline. Both hosted methods received the same response. Basic Review used only the deterministic rules. The report uses source span, decision, owner and modality agreement as a proxy for semantic support. Failed calls count as fact misses for both hosted methods. The cases are synthetic and the sample is small.

| Measure | Previous p1-2 | Initial hybrid-1 | Initial basic-2 |
|---|---:|---:|---:|
| Exact citation and label recall | 42/61 (68.9%) | 51/61 (83.6%) | 51/61 (83.6%) |
| Confirmed rows with no matching label | 2/44 | 0/51 | 0/51 |
| Confirmed rows with exact source spans | 44/44 | 51/51 | 51/51 |
| Top-five questions cover labeled critical decisions | 47/47 | 47/47 | 47/47 |
| Eligible witnesses with exact quotes | 33/41 | 37/41 | 38/41 |
| Displayed witnesses matching the eligibility rubric | 33/35 | 37/39 | 38/41 |
| Outcomes, full / partial / basic / failure | 12 / 0 / 0 / 0 | 12 / 0 / 0 / 0 | 0 / 0 / 12 / 0 |
| All attempt p50 / p95 | 1.700 / 2.901 s | 1.700 / 2.901 s | Under 1 / 39 ms |
| Successful full review p50 / p95 | 1.700 / 2.901 s | 1.700 / 2.901 s | — |
| Question ranking weight, singleton / static / greedy | 159 / 152 / 167 | 157 / 147 / 162 | 155 / 147 / 160 |

The shared 12 provider calls took 1.699 s at p50 and 2.901 s at p95 and used 20,104 input and 14,952 output tokens in total. Local timing is Node projection time. Hosted timing includes the provider attempt and method projection.

A follow-up AI-assisted reading found one citation-boundary false miss in the prior candidate. The literal phrase “online booking” conveys the same requested feature as the gold label “with online booking.” The other unmatched prior item changed a delegated hosting choice into a builder requirement. With that reading the prior candidate recovered 43/61 facts with 1/44 unsupported confirmations. The reproducible table retains the original rubric scores.

The witness eligibility score measures label eligibility and exact citations. Several initial cards had inappropriate framing, such as offering acceptance choices where an acceptance condition was already present. The release adds conservative witness suppression and replays the same saved responses with rules `hybrid-1.1` and `basic-2.1`. On that regression replay, hybrid displayed 34/34 eligible, exact witnesses and local displayed 37/37. Their fact recall, exact spans and top-five decision coverage were unchanged. This replay reused the inspected cases.

The hybrid hit 83.6% recall and missed the 90% release threshold. Its model suggestions stayed Unclear and did not expand confirmed work. The public reviewer uses the validated local workflow. Live review remains a signed-in experiment. The question ranker improved weighted coverage on this set, while all three projections covered the same 47 critical gold decisions with their greedy lists. No user productivity or usability gain was measured.

- [Synthetic fixture definitions](../evaluation/hackathon-holdout.ts)
- [Machine-readable initial run](../evaluation/hackathon-fresh-results.json)
- [Machine-readable regression replay](../evaluation/hackathon-replay-results.json)
- [Runner and scoring rules](../evaluation/hackathon.ts)

## Frozen historical baseline

The original 30-case holdout remains separate. The p1-1 candidate recovered 107/145 labeled facts, had 1/114 unsupported confirmations and 114/114 exact citations, covered 75/81 critical decisions, and produced 54/62 valid eligible witnesses with eight additional incompatible witnesses. It returned 29/30 full results at 2.578 s p95. The original basic prompt baseline recovered 47/145 facts with 21/162 unsupported confirmations and covered 34/81 critical decisions. It returned 28/30 full results at 2.530 s p95. Those results used AI-assisted adjudication and predate the fix release. [Historical test report](test-report.md)
