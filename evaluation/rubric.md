# BriefReady evaluation rubric

The 10 synthetic development cases are available for prompt and guard development. The three stress cases stay outside ordinary English aggregate metrics. Reserve 30 separate, independently authored or reviewed holdout cases where feasible. Keep their sources and labels out of tuning until the candidate, baseline, provider configuration and split are frozen.

## Gold labels

- Label atomic source-supported facts with an exact quote, key, modality, owner and milestone where applicable. Count repeated occurrences from zero in the raw case text. Use JavaScript UTF-16 offsets derived from the exact quote. Preserve hard wraps, CRLF and punctuation.
- Record ambiguous, relative, conditional and conflicting statements separately. A correct abstention on these is distinct from recovering an explicit fact. A stated optional or excluded fact remains optional or excluded. It earns no credit if presented as required. Distinct milestones can coexist. Competing dates for the same milestone remain open.
- List applicable decisions and their expected status. `Missing` means the relevant answer is absent. `Unclear` means an answer is partial, vague, conflicting or an unresolved alternative. Use weight 3 for critical decisions. Mark a decision witness-eligible only if two concrete, meaningfully different possibilities can coexist with the other stated requirements.

## Score sheet and M0 checks

Record one attempt per case and method with provider, model, prompt version, mode, duration, finish reason, usage, errors and warnings. For each explicit fact label, record the matching finding ID or a miss. A match must preserve meaning, modality and owner. Check key accuracy separately among recovered facts. Mark each emitted confirmation unsupported if the source fails to entail its interpretation, even when the anchor is exact. Check anchors automatically by comparing `source.slice(start, end)` with each quoted span. Mark refusals, timeouts and Basic Review outcomes as misses for extraction. Report partial and full latencies separately and retain all-attempt timings.

M0 requires at least 9 of 10 valid envelopes, at least 80% explicit-fact recall and 90% key accuracy on recovered facts, zero observed polarity inversions and invalid or unsupported confirmations, and a separately reported 8,000-unit stress attempt. Report actual numerators, denominators and timing. A reviewer must assess semantic matches. These draft gold labels were written with AI assistance and await independent review.

For later usability research, request consent before observing comparable manual and assisted tasks. Explain what is collected, avoid confidential requests, permit withdrawal, and record anonymised task time, completion, correctness and observed confusion. Recruitment and review are pending.

The M0 runner writes raw candidate envelopes and structural citation checks for synthetic cases. It records development and maximum-length stress results separately. A covering citation with matching key, modality and owner is a diagnostic proxy. Review each confirmation and gold match for meaning before entering semantic recall and unsupported-confirmation counts.

## Holdout score sheet

Generate the review sheet with `node evaluation/score.ts --candidate PATH --baseline PATH`. Each case shows the raw synthetic request, explicit gold labels with indexes, critical decision IDs, eligible witness IDs and both outputs in stable order. The file omits method labels. Exact spans and output shape can still reveal which method generated an item. Keep the evaluation split and outputs frozen during review.

Record one review entry for each output. Use `recoveredLabels` for gold indexes recovered with correct meaning, ownership and modality. Use `unsupportedConfirmations` for output fact IDs whose meaning is unsupported or contradicted by the original. Count a critical key in `coveredCritical` only if the actual question wording asks for that decision or milestone. In `validWitnesses`, include only eligible decision IDs whose pairs fit the known source and differ in a useful way. Record ambiguities and draft-only issues in `notes`.

The annotation JSON has `reviewer`, `provenance`, and `cases`. Each entry contains `reviewId`, `recoveredLabels`, `unsupportedConfirmations`, `coveredCritical`, `validWitnesses`, and `notes`. Set provenance to `independent_human`, `project_human`, or `ai_assisted_exploratory` according to the actual review. Add `--annotations PATH` to aggregate adjudicated entries. The command reports incomplete annotations. Treat unavailable methods as misses in denominator totals. Baseline exact citation and witness support are inapplicable by design.
