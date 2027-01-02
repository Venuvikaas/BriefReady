"use client";

import { useEffect, useLayoutEffect, useReducer, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { createBasicReview } from "@/lib/domain/basic-review";
import type { Evidence } from "@/lib/domain/evidence";
import { reviewResponseSchema, type Review } from "@/lib/domain/review";
import { reduceSession } from "@/lib/domain/review-session";
import { MAX_SOURCE_LENGTH, requestedProfileSchema, sourceSchema, type RequestedProfile } from "@/lib/domain/schema";
import { applyTextareaEdit, normalizeTextareaValue, replaceTextareaRange } from "./request-text";
import { ReviewResults } from "./review-results";

const example = "We need a website for our community bakery so people can ask about custom cakes. Please include a contact form. No online payments. A gallery would be nice. We’ll supply the logo. Can it go live ASAP?";
const scenarios = [
  { label: "Restaurant scope", source: "Build a 3-page restaurant website with a contact form and gallery. We will provide the images. No payments or user accounts. Launch on 12 March." },
  { label: "Vague request", source: "Build a modern website quickly." },
  { label: "Conflicting dates", source: "Build a website for the community library. Launch on 12 March. Launch on 19 March." },
  { label: "Optional and excluded work", source: "Add a gallery. No online payments. A blog is optional." },
  { label: "Booking clarification", source: "Build a restaurant website with online booking." },
  { label: "Follow-up comparison", source: "No payments. Add a gallery. Add a contact form." },
];

export function RequestWorkspace({ liveReview = false, basicReview = false }: { liveReview?: boolean; basicReview?: boolean }) {
  const canReview = liveReview || basicReview;
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<Evidence | null>(null);
  const [session, dispatch] = useReducer(reduceSession, null);
  const sessionRef = useRef(session);
  const [profile, setProfile] = useState<RequestedProfile>("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [clipboardStatus, setClipboardStatus] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLPreElement>(null);
  const highlightRef = useRef<HTMLElement>(null);
  const highlightOrigin = useRef<HTMLButtonElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const copyAttempt = useRef(0);
  const attempt = useRef(0);
  const pendingRequest = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    if (pendingCaret.current !== null) {
      inputRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
      pendingCaret.current = null;
    }
  }, [source]);

  useLayoutEffect(() => { sessionRef.current = session; }, [session]);
  useLayoutEffect(() => {
    if (highlight) {
      highlightRef.current?.focus({ preventScroll: true });
      highlightRef.current?.scrollIntoView({ block: "center" });
    }
  }, [highlight]);

  useEffect(() => () => pendingRequest.current?.abort(), []);
  useEffect(() => {
    if (!session?.dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [session?.dirty]);

  function cancelReview() {
    if (!pendingRequest.current) return;
    attempt.current++;
    pendingRequest.current.abort();
    pendingRequest.current = null;
    setLoading(false);
  }

  function updateSource(next: string) {
    if (next !== source) cancelReview();
    setSource(next);
    setError("");
    setNotice("");
  }

  function pasteSource(event: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = event.clipboardData.getData("text/plain");
    if (pasted.length === 0) return;
    event.preventDefault();

    const { selectionStart, selectionEnd } = event.currentTarget;
    const next = replaceTextareaRange(source, selectionStart, selectionEnd, pasted);
    if (next.length > MAX_SOURCE_LENGTH) {
      setError("Keep the request to 8,000 characters or fewer.");
      return;
    }

    const caret = selectionStart + normalizeTextareaValue(pasted).length;
    if (next === source) event.currentTarget.setSelectionRange(caret, caret);
    else pendingCaret.current = caret;
    updateSource(next);
  }

  function acceptSource(value = source) {
    const result = sourceSchema.safeParse(value);
    if (!result.success) {
      setError(result.error.issues[0].message);
      inputRef.current?.focus();
      return null;
    }

    setError("");
    return result.data;
  }

  function showSource(raw: string | null) {
    copyAttempt.current++;
    setPreview(raw);
    setHighlight(null);
    highlightOrigin.current = null;
    setClipboardStatus("");
  }

  function showEvidence(span: Evidence, origin: HTMLButtonElement) {
    if (preview?.slice(span.start, span.end) !== span.quote) return;
    highlightOrigin.current = origin;
    setHighlight({ ...span });
  }

  function returnToFinding() {
    const origin = highlightOrigin.current;
    if (!origin?.isConnected) return;
    origin.focus({ preventScroll: true });
    origin.scrollIntoView({ block: "center" });
  }

  function install(next: Review, explicitBasic = false) {
    if (sessionRef.current?.dirty) {
      if (next.mode === "basic" && !explicitBasic) {
        setNotice(`${next.warnings[0] ?? "Automated review is unavailable."} Your previous edits are still here.`);
        return;
      }
      if (!window.confirm("Replace this review and discard your current edits?")) {
        setNotice("Kept your current review and edits.");
        return;
      }
    }
    showSource(next.source);
    dispatch({ type: "install", review: next });
  }

  function clearWorkspace() {
    if (sessionRef.current?.dirty && !window.confirm("Clear the workspace and discard your current edits?")) return;
    cancelReview();
    dispatch({ type: "clear" });
    showSource(null);
    updateSource("");
    inputRef.current?.focus();
  }

  function selectedEvidence(): Evidence | null {
    const selection = window.getSelection();
    const element = previewRef.current;
    const raw = sessionRef.current?.original.source;
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1 || !element || raw === undefined) return null;
    const range = selection.getRangeAt(0);
    if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) return null;
    const prefix = document.createRange();
    prefix.selectNodeContents(element);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    const quote = range.toString();
    const end = start + quote.length;
    return quote.trim() && raw.slice(start, end) === quote ? { source: "original", start, end, quote } : null;
  }

  async function reviewSource(useLocal: boolean, retry = false) {
    const current = sessionRef.current;
    const raw = acceptSource(retry ? current?.original.source : source);
    if (raw === null) return;
    cancelReview();
    setNotice("");
    if (!current) showSource(raw);
    const requested = retry && current && current.profile !== "general" ? current.profile : profile;
    if (useLocal) {
      install(createBasicReview(raw, requested, "Basic Review runs in your browser."), true);
      return;
    }
    const id = ++attempt.current;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setLoading(true);
    const timeout = window.setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: raw, profile: requested }),
        signal: controller.signal,
      });
      if (id !== attempt.current) return;
      if (response.status === 429) {
        install(createBasicReview(raw, requested, "The live review rate limit was reached. Wait before trying again."));
        return;
      }
      const parsed = reviewResponseSchema.safeParse(await response.json());
      if (id !== attempt.current) return;
      if (!response.ok || !parsed.success || !parsed.data.ok || parsed.data.review.source !== raw) {
        install(createBasicReview(raw, requested, "The live response could not be verified."));
        return;
      }
      install(parsed.data.review);
    } catch {
      if (id !== attempt.current) return;
      install(createBasicReview(raw, requested, "The live review did not finish. You can retry when ready."));
    } finally {
      window.clearTimeout(timeout);
      if (id === attempt.current) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canReview) void reviewSource(!liveReview);
    else {
      const raw = acceptSource();
      if (raw !== null) showSource(raw);
    }
  }

  async function copySource() {
    if (preview === null) return;
    const copyId = ++copyAttempt.current;
    setClipboardStatus("");
    try {
      await navigator.clipboard.writeText(preview);
      if (copyId === copyAttempt.current) setClipboardStatus("Source copied.");
    } catch {
      if (copyId !== copyAttempt.current) return;
      setClipboardStatus("Clipboard unavailable. Copy the selected text manually.");
      const output = previewRef.current;
      const selection = window.getSelection();
      if (output && selection) {
        const range = document.createRange();
        range.selectNodeContents(output);
        output.focus();
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }

  return (
    <div className="mt-8 grid items-start gap-4 md:grid-cols-2">
      <form className="workspace-panel" onSubmit={submit}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-lg font-semibold" htmlFor="client-request">Client request</label>
          <button type="button" className="action" disabled={source.length > 0} onClick={() => {
            updateSource(example);
            inputRef.current?.focus();
          }}>Load synthetic example</button>
        </div>
        {canReview && <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-medium">More synthetic examples</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {scenarios.map(({ label, source: exampleSource }) => <button className="action" type="button" key={label} disabled={source.length > 0}
              onClick={() => { updateSource(exampleSource); inputRef.current?.focus(); }}>{label}</button>)}
          </div>
        </details>}
        <textarea
          id="client-request"
          ref={inputRef}
          value={normalizeTextareaValue(source)}
          onChange={(event) => updateSource(applyTextareaEdit(source, event.currentTarget.value))}
          onPaste={pasteSource}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "request-hint request-error" : "request-hint"}
          placeholder="Paste the client’s original request here…"
          spellCheck={false}
          className="mt-4 min-h-60 w-full resize-y rounded-xl border border-line bg-canvas/50 p-4 text-base leading-relaxed placeholder:text-muted"
        />
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-muted">
          <span id="request-hint">{liveReview ? "Use synthetic or anonymized text." : "Requests stay in this tab."}</span>
          <span aria-label="Request length" className="tabular-nums">{source.length.toLocaleString("en")} / 8,000</span>
        </div>
        {canReview && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="text-sm font-medium" htmlFor="request-profile">Project type</label>
              <select id="request-profile" value={profile} className="rounded-lg border border-line bg-white p-2 text-sm" onChange={(event) => {
                cancelReview();
                setProfile(requestedProfileSchema.parse(event.currentTarget.value));
              }}>
                <option value="auto">Auto</option>
                <option value="website">Website or landing page</option>
                <option value="simple_app">Simple web app</option>
              </select>
            </div>
            {liveReview && <p className="mt-3 text-xs leading-relaxed text-muted">
              Live Review sends your request to GroqCloud. Its inference policy limits retention to exceptions such as reliability and abuse investigation.
              Basic Review stays in this tab. <a className="underline" href="https://console.groq.com/docs/your-data">GroqCloud data handling</a>
            </p>}
          </>
        )}
        {error && <p id="request-error" role="alert" className="mt-3 text-sm font-medium text-red-800">{error}</p>}
        {notice && <p role="status" className="mt-3 text-sm text-muted">{notice}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="submit" className="action action-primary" disabled={loading}>{liveReview ? "Review request" : basicReview ? "Basic Review" : "Preview source"}</button>
          {liveReview && <button type="button" className="action" onClick={() => void reviewSource(true)}>Basic Review</button>}
          {loading && <button type="button" className="action" onClick={cancelReview}>Cancel review</button>}
        </div>
      </form>

      <section className="workspace-panel" aria-labelledby="source-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="source-title" className="text-lg font-semibold">Source preview</h2>
          <div className="flex flex-wrap gap-2">
            {highlight && <button type="button" className="action" onClick={returnToFinding}>Back to finding</button>}
            <button type="button" className="action" disabled={preview === null} onClick={copySource}>Copy source</button>
          </div>
        </div>
        {preview === null ? (
          <div className="mt-4 grid min-h-60 place-items-center rounded-xl border border-dashed border-line p-5 text-center text-sm text-muted">
            <p>Your original request will appear here.</p>
          </div>
        ) : (
          <pre ref={previewRef} tabIndex={0} aria-label="Original request" className="mt-4 min-h-60 rounded-xl border border-line bg-canvas/50 p-4 font-sans text-base leading-relaxed whitespace-pre-wrap wrap-anywhere">{highlight
            ? <>{preview.slice(0, highlight.start)}<mark tabIndex={-1} ref={highlightRef} className="rounded bg-amber-200 text-ink">{highlight.quote}</mark>{preview.slice(highlight.end)}</>
            : preview}</pre>
        )}
        <p role="status" className="mt-2 min-h-5 text-sm text-muted">
          {loading ? "Reviewing your original request…" : preview !== null && preview !== source && "Preview reflects the previous request. Submit again to update it. "}
          {!loading && (clipboardStatus || (preview !== null && preview === source && "Source ready to copy."))}
        </p>
      </section>
      {session && <ReviewResults key={session.original.id} session={session} dispatch={dispatch} getSelection={selectedEvidence}
        showEvidence={showEvidence} retry={liveReview ? () => { if (!loading) void reviewSource(false, true); } : undefined} clear={clearWorkspace} />}
    </div>
  );
}
