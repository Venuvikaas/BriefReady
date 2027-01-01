import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { decisionKeys, decisionLabel } from "@/lib/domain/decisions";
import { resolveEvidence, segmentSource, type Evidence } from "@/lib/domain/evidence";
import type { Decision, Finding } from "@/lib/domain/review";
import { fieldsForDecision, makeAttestedFinding, makeManualFinding } from "@/lib/domain/review-session";
import { candidateSchema, decisionKeySchema } from "@/lib/domain/schema";

const control = "w-full rounded-lg border border-line bg-white p-2 text-sm";

export function FindingEditor({ source, finding, getSelection, save, cancel }: {
  source: string;
  finding?: Finding;
  getSelection: () => Evidence | null;
  save: (finding: Finding, replaces?: string) => void;
  cancel: () => void;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [fields, setFields] = useState(() => finding ?? fieldsForDecision({ key: "scope.features", context: { milestone: "unspecified" } }));
  const [note, setNote] = useState(finding?.value ?? "");
  const [segment, setSegment] = useState("");
  const [quote, setQuote] = useState("");
  const [occurrence, setOccurrence] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [pointerSpan, setPointerSpan] = useState<Evidence | null>(null);
  const [error, setError] = useState("");
  const segments = useMemo(() => segmentSource(source).filter(({ text }) => text.trim()), [source]);
  useEffect(() => { heading.current?.focus(); }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let evidence = pointerSpan ?? undefined;
    if (segment) {
      const selected = segments.find(({ id }) => id === segment);
      if (!selected) return;
      const value = quote || selected.text.trim();
      const result = resolveEvidence(source, segments, { segmentId: segment, quote: value,
        occurrenceIndex: occurrence ? Number(occurrence) - 1 : undefined });
      if (!result.ok) {
        setError(result.reason === "ambiguous_quote" ? "Enter the occurrence number of the repeated quote." : "Choose text that occurs exactly in the selected source segment.");
        return;
      }
      evidence = result.evidence;
    }
    if (evidence && !acknowledged) {
      setError("Acknowledge that the chosen quote supports this finding.");
      return;
    }
    const result = makeManualFinding(source, {
      key: fields.key, category: fields.category, modality: fields.modality, owner: fields.owner,
      context: { milestone: fields.key === "deadline" ? fields.context.milestone : "unspecified" },
    }, note, evidence);
    if (typeof result === "string") setError(result);
    else save(result, finding?.id);
  }

  return (
    <form className="space-y-3 rounded-lg border border-line bg-canvas/50 p-4" aria-label={finding ? "Edit finding" : "New finding"} onSubmit={submit}>
      <h3 ref={heading} tabIndex={-1} className="font-semibold">{finding ? "Edit finding" : "Add a finding"}</h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Decision
          <select className={control} value={fields.key} onChange={(event) => {
            const key = decisionKeySchema.parse(event.currentTarget.value);
            setFields(fieldsForDecision({ key, context: { milestone: "unspecified" } }));
          }}>{decisionKeys.map((key) => <option key={key} value={key}>{decisionLabel(key)}</option>)}</select>
        </label>
        <label className="text-sm">Category
          <select className={control} value={fields.category} onChange={(event) => setFields({ ...fields, category: candidateSchema.shape.category.parse(event.currentTarget.value) })}>
            {candidateSchema.shape.category.options.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-sm">Requirement
          <select className={control} value={fields.modality} onChange={(event) => setFields({ ...fields, modality: candidateSchema.shape.modalityHint.parse(event.currentTarget.value) })}>
            {candidateSchema.shape.modalityHint.options.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-sm">Owner
          <select className={control} value={fields.owner} onChange={(event) => setFields({ ...fields, owner: candidateSchema.shape.ownerHint.parse(event.currentTarget.value) })}>
            {candidateSchema.shape.ownerHint.options.map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}
          </select>
        </label>
      </div>
      {fields.key === "deadline" && <label className="block text-sm">Milestone
        <select className={control} value={fields.context.milestone} onChange={(event) => setFields({ ...fields,
          context: { milestone: candidateSchema.shape.contextHint.shape.milestone.parse(event.currentTarget.value) },
        })}>{candidateSchema.shape.contextHint.shape.milestone.options.map((value) => <option key={value}>{value}</option>)}</select>
      </label>}
      <label className="block text-sm">Draft wording
        <textarea className={control} value={note} maxLength={1_000} rows={2} onChange={(event) => setNote(event.currentTarget.value)} />
      </label>
      <fieldset className="space-y-2 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-medium">Confirm from source</legend>
        <label className="block text-sm">Original source segment
          <select className={control} value={segment} onChange={(event) => {
            setSegment(event.currentTarget.value); setPointerSpan(null); setQuote(""); setOccurrence(""); setAcknowledged(false);
          }}>
            <option value="">Choose a segment, or save a draft</option>
            {segments.map((part, index) => <option key={part.id} value={part.id}>{index + 1}. {part.text.trim().slice(0, 140)}</option>)}
          </select>
        </label>
        {segment && <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
          <label className="text-sm">Exact words within the segment (optional)
            <input className={control} value={quote} maxLength={1_000} onChange={(event) => { setQuote(event.currentTarget.value); setAcknowledged(false); }} />
          </label>
          <label className="text-sm">Occurrence (if repeated)
            <input className={control} type="number" min={1} value={occurrence} onChange={(event) => { setOccurrence(event.currentTarget.value); setAcknowledged(false); }} />
          </label>
        </div>}
        <button type="button" className="action" onPointerDown={(event) => event.preventDefault()} onClick={() => {
          const selected = getSelection();
          setError(selected ? "" : "Highlight some original request text first.");
          if (selected) { setPointerSpan(selected); setSegment(""); setAcknowledged(false); }
        }}>Use highlighted source</button>
        {pointerSpan && <blockquote className="whitespace-pre-wrap wrap-anywhere text-sm">{pointerSpan.quote}</blockquote>}
        {(segment || pointerSpan) && <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.currentTarget.checked)} />
          I verified that this exact quote supports my finding.
        </label>}
      </fieldset>
      {error && <p id={id} role="alert" className="text-sm text-red-800">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="action action-primary" aria-describedby={error ? id : undefined} type="submit">Save finding</button>
        <button className="action" type="button" onClick={cancel}>Cancel edit</button>
      </div>
    </form>
  );
}

const answerHints: Partial<Record<Decision["key"], string>> = {
  deadline: "Enter a calendar date such as 10 February, or state that timing is flexible.",
  "scope.pages_or_screens": "Enter a page or screen count, or give the complete list.",
  "scope.features": "Include the required scope and any options or exclusions the client specified.",
  "client.content": "Include who is supplying the copy and images and when they will be available.",
  acceptance: "Describe the observable condition the client will use to accept the work.",
};

export function AnswerEditor({ decision, save, cancel }: {
  decision: Decision;
  save: (finding: Finding) => void;
  cancel: () => void;
}) {
  const [error, setError] = useState("");
  const id = useId();
  return (
    <form className="mt-3 space-y-2 rounded-lg border border-line bg-canvas/50 p-3" aria-label="Attest client answer" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const finding = makeAttestedFinding(decision, {
        answer: String(form.get("answer") ?? ""), attested: form.has("attested"),
        settles: form.has("settles"), replace: form.has("replace"),
      });
      if (typeof finding === "string") setError(finding);
      else save(finding);
    }}>
      <label className="block text-sm">Client answer
        <textarea className={control} name="answer" maxLength={1_000} rows={2} aria-describedby={id} required />
      </label>
      <p id={id} className="text-xs text-muted">{answerHints[decision.key] ?? "Record the answer you received and include the decision details."}</p>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="attested" required />I received this answer from the client.</label>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="settles" />This answer settles the decision.</label>
      {decision.findingIds.length > 0 && <label className="flex gap-2 text-sm"><input type="checkbox" name="replace" />Use the answer in place of the prior findings for this decision. Keep those findings in history.</label>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="action action-primary">Save client answer</button>
        <button type="button" className="action" onClick={cancel}>Cancel answer</button>
      </div>
    </form>
  );
}
