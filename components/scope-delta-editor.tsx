import { useLayoutEffect, useRef, useState, type Dispatch } from "react";
import { provenanceLabel } from "@/lib/domain/review-output";
import type { reduceSession, ReviewSession } from "@/lib/domain/review-session";
import { MAX_SOURCE_LENGTH, sourceSchema } from "@/lib/domain/schema";
import { compareScope, type Delta } from "@/lib/domain/scope-delta";
import { applyTextareaEdit, normalizeTextareaValue, replaceTextareaRange } from "./request-text";

type Comparison = { document: { id: string; source: string }; changes: Delta[] };

export function ScopeDeltaEditor({ session, dispatch }: {
  session: ReviewSession;
  dispatch: Dispatch<Parameters<typeof reduceSession>[1]>;
}) {
  const [reply, setReply] = useState("");
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const editsPending = comparison !== null && comparison.document.source !== reply;
  const atLimit = session.followUps.length >= 8
    && !session.followUps.some(({ id }) => id === comparison?.document.id);

  useLayoutEffect(() => {
    if (caret.current === null) return;
    input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [reply]);

  function editReply(next: string) {
    if (next.length > MAX_SOURCE_LENGTH) {
      setError("Keep the follow-up to 8,000 UTF-16 code units or fewer.");
      return;
    }
    setReply(next);
    setApproved(false);
    setError("");
  }

  function compare() {
    const source = sourceSchema.safeParse(reply);
    if (!source.success) {
      setError("Enter a client follow-up within the text limit.");
      return;
    }
    setError("");
    setApproved(false);
    setComparison({
      document: { id: crypto.randomUUID(), source: source.data },
      changes: compareScope(session.findings, source.data),
    });
  }

  return (
    <section className="mt-6 border-t border-line pt-4" aria-labelledby="delta-heading">
      <h3 id="delta-heading" className="font-semibold">Scope Delta</h3>
      <p className="mt-1 text-sm text-muted">Compare a client reply with the current findings. Refreshing clears unsaved work.</p>
      <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); compare(); }}>
        <label className="block text-sm font-medium" htmlFor="client-follow-up">Client follow-up</label>
        <textarea id="client-follow-up" ref={input} rows={3} maxLength={MAX_SOURCE_LENGTH} value={normalizeTextareaValue(reply)}
          className="block w-full resize-y rounded-lg border border-line p-3 text-sm"
          onChange={(event) => editReply(applyTextareaEdit(reply, event.currentTarget.value))}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text/plain");
            if (!text) return;
            event.preventDefault();
            const { selectionStart, selectionEnd } = event.currentTarget;
            const next = replaceTextareaRange(reply, selectionStart, selectionEnd, text);
            if (next.length <= MAX_SOURCE_LENGTH) {
              const position = selectionStart + normalizeTextareaValue(text).length;
              if (next === reply) event.currentTarget.setSelectionRange(position, position);
              else caret.current = position;
            }
            editReply(next);
          }} />
        <button type="submit" className="action" disabled={!reply.trim() || session.followUps.length >= 8}>Compare scope</button>
      </form>
      {error && <p className="mt-2 text-sm text-red-800" role="alert">{error}</p>}
      {session.followUps.length >= 8 && <p className="mt-2 text-sm text-muted">This review can keep evidence from up to eight approved replies.</p>}
      {comparison && <div className="mt-3 space-y-3">
        {editsPending && <p className="text-sm text-amber-900" role="status">Compare again to include your edits.</p>}
        {!comparison.changes.length && <p className="text-sm text-muted" role="status">No comparable statements found. Record a client answer on an open decision if you have a clarification.</p>}
        {comparison.changes.some(({ approvable }) => approvable) &&
          <label className="flex items-start gap-2 text-sm">
            <input className="mt-1" type="checkbox" checked={approved} disabled={editsPending || atLimit}
              onChange={(event) => setApproved(event.currentTarget.checked)} />
            I attest that this is wording from the client. I will approve changes individually.
          </label>}
        <ul className="grid gap-2 sm:grid-cols-2">{comparison.changes.map(({ finding, previous, change, approvable }) => {
          const active = session.findings.some(({ id }) => id === `reply-${comparison.document.id}-${finding.id}`);
          const changed = previous.some(({ id }) => !session.findings.some((current) => current.id === id));
          return <li key={finding.id} className="min-w-0 rounded-lg border border-line p-3 text-sm">
            <p className="font-semibold">{change}{active ? " · Approved" : approvable && !changed ? " · Pending approval" : ""}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="min-w-0"><p className="text-xs font-semibold text-muted">Previous scope</p>
                {previous.length ? previous.map((prior) => <div key={prior.id} className="mt-1">
                  <blockquote className="whitespace-pre-wrap wrap-anywhere">{prior.value}</blockquote>
                  <p className="text-xs text-muted">{provenanceLabel(prior)}</p>
                </div>) : <p className="text-xs text-muted">No matching prior finding</p>}
              </div>
              <div className="min-w-0"><p className="text-xs font-semibold text-muted">Client follow-up</p>
                <blockquote className="mt-1 whitespace-pre-wrap wrap-anywhere">{finding.value}</blockquote>
                <p className="text-xs capitalize text-muted">{finding.modality}</p>
              </div>
            </div>
            {approvable && !active && !changed && <button type="button" className="action mt-2"
              disabled={!approved || editsPending || atLimit} onClick={() => dispatch({
                type: "approve_delta", id: finding.id, document: comparison.document, expected: previous.map(({ id }) => id),
              })}>Approve this change</button>}
            {!active && changed && <p className="mt-2 text-xs text-muted">Compare again against the updated findings.</p>}
            {!approvable && change === "Conflict" && <p className="mt-2 text-xs text-muted">Ask the client to clarify this change before approval.</p>}
          </li>;
        })}</ul>
      </div>}
    </section>
  );
}
