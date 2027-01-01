"use client";

import { useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { MAX_SOURCE_LENGTH, sourceSchema } from "@/lib/domain/schema";
import { applyTextareaEdit, normalizeTextareaValue, replaceTextareaRange } from "./request-text";

const example = "We need a website for our community bakery so people can ask about custom cakes. Please include a contact form. No online payments. A gallery would be nice. We’ll supply the logo. Can it go live ASAP?";

export function RequestWorkspace() {
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [clipboardStatus, setClipboardStatus] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLPreElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const copyAttempt = useRef(0);

  useLayoutEffect(() => {
    if (pendingCaret.current !== null) {
      inputRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
      pendingCaret.current = null;
    }
  }, [source]);

  function updateSource(next: string) {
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

  function previewSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = sourceSchema.safeParse(source);
    if (!result.success) {
      setError(result.error.issues[0].message);
      inputRef.current?.focus();
      return;
    }

    copyAttempt.current++;
    setPreview(result.data);
    setError("");
    setClipboardStatus("");
  }

  async function copySource() {
    if (preview === null) return;
    const attempt = ++copyAttempt.current;
    setClipboardStatus("");
    try {
      await navigator.clipboard.writeText(preview);
      if (attempt === copyAttempt.current) setClipboardStatus("Source copied.");
    } catch {
      if (attempt !== copyAttempt.current) return;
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
      <form className="workspace-panel" onSubmit={previewSource}>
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
          <span id="request-hint">Requests stay in this tab.</span>
          <span aria-label="Request length" className="tabular-nums">{source.length.toLocaleString("en")} / 8,000</span>
        </div>
        {error && <p id="request-error" role="alert" className="mt-3 text-sm font-medium text-red-800">{error}</p>}
        <button type="submit" className="action action-primary mt-5">Preview source</button>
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
          {preview !== null && preview !== source && "Preview reflects the previous request. Preview again to update it. "}
          {clipboardStatus || (preview !== null && preview === source && "Source ready to copy.")}
        </p>
      </section>
    </div>
  );
}
