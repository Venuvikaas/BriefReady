# Development evaluation rubric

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
