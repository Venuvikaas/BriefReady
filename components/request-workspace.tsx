"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { createBasicReview } from "@/lib/domain/basic-review";
import { reviewResponseSchema, type Review } from "@/lib/domain/review";
import { MAX_SOURCE_LENGTH, requestedProfileSchema, sourceSchema, type RequestedProfile } from "@/lib/domain/schema";
import { applyTextareaEdit, normalizeTextareaValue, replaceTextareaRange } from "./request-text";
import { ReviewResults } from "./review-results";

const example = "We need a website for our community bakery so people can ask about custom cakes. Please include a contact form. No online payments. A gallery would be nice. We’ll supply the logo. Can it go live ASAP?";

export function RequestWorkspace({ liveReview = false }: { liveReview?: boolean }) {
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [profile, setProfile] = useState<RequestedProfile>("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [clipboardStatus, setClipboardStatus] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLPreElement>(null);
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

  useEffect(() => () => pendingRequest.current?.abort(), []);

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

  function acceptSource() {
    const result = sourceSchema.safeParse(source);
    if (!result.success) {
      setError(result.error.issues[0].message);
      inputRef.current?.focus();
      return null;
    }

    copyAttempt.current++;
    setPreview(result.data);
    setError("");
    setClipboardStatus("");
    return result.data;
  }

  async function reviewSource(useLocal: boolean) {
    const raw = acceptSource();
    if (raw === null) return;
    cancelReview();
    setReview(null);
    if (useLocal) {
      setReview(createBasicReview(raw, profile, "You selected Basic Review. This request stayed in your browser."));
      return;
    }
    const id = ++attempt.current;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setLoading(true);
    const timeout = window.setTimeout(() => controller.abort(), 26_000);
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: raw, profile }),
        signal: controller.signal,
      });
      if (id !== attempt.current) return;
      if (response.status === 429) {
        setReview(createBasicReview(raw, profile, "The live review rate limit was reached. Wait before trying again."));
        return;
      }
      const parsed = reviewResponseSchema.safeParse(await response.json());
      if (id !== attempt.current) return;
      if (!response.ok || !parsed.success || !parsed.data.ok || parsed.data.review.source !== raw) {
        setReview(createBasicReview(raw, profile, "The live response could not be verified."));
        return;
      }
      setReview(parsed.data.review);
    } catch {
      if (id !== attempt.current) return;
      setReview(createBasicReview(raw, profile, "The live review did not finish. You can retry when ready."));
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
    if (liveReview) void reviewSource(false);
    else acceptSource();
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
        {liveReview && (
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
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Live Review sends your request to GroqCloud. Its inference policy limits retention to exceptions such as reliability and abuse investigation.
              Basic Review stays in this tab. <a className="underline" href="https://console.groq.com/docs/your-data">GroqCloud data handling</a>
            </p>
          </>
        )}
        {error && <p id="request-error" role="alert" className="mt-3 text-sm font-medium text-red-800">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="submit" className="action action-primary" disabled={loading}>{liveReview ? "Review request" : "Preview source"}</button>
          {liveReview && <button type="button" className="action" onClick={() => void reviewSource(true)}>Basic Review</button>}
          {loading && <button type="button" className="action" onClick={cancelReview}>Cancel review</button>}
        </div>
      </form>

      <section className="workspace-panel" aria-labelledby="source-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="source-title" className="text-lg font-semibold">Source preview</h2>
          <button type="button" className="action" disabled={preview === null} onClick={copySource}>Copy source</button>
        </div>
        {preview === null ? (
          <div className="mt-4 grid min-h-60 place-items-center rounded-xl border border-dashed border-line p-5 text-center text-sm text-muted">
            <p>Your original request will appear here.</p>
          </div>
        ) : (
          <pre ref={previewRef} tabIndex={0} aria-label="Original request" className="mt-4 min-h-60 rounded-xl border border-line bg-canvas/50 p-4 font-sans text-base leading-relaxed whitespace-pre-wrap wrap-anywhere">{preview}</pre>
        )}
        <p role="status" className="mt-2 min-h-5 text-sm text-muted">
          {loading ? "Reviewing your original request…" : preview !== null && preview !== source && "Preview reflects the previous request. Submit again to update it. "}
          {!loading && (clipboardStatus || (preview !== null && preview === source && "Source ready to copy."))}
        </p>
      </section>
      {review && <ReviewResults key={review.id} review={review} />}
    </div>
  );
}
