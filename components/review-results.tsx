import { useRef, useState } from "react";
import { formatDraft } from "@/lib/domain/basic-review";
import type { Review } from "@/lib/domain/review";

export function ReviewResults({ review }: { review: Review }) {
  const draft = formatDraft(review);
  const output = useRef<HTMLPreElement>(null);
  const [copyStatus, setCopyStatus] = useState("");

  async function copyDraft() {
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText(draft);
      setCopyStatus("Draft copied.");
    } catch {
      const element = output.current;
      if (element) {
        element.focus();
        const range = document.createRange();
        range.selectNodeContents(element);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      setCopyStatus("Clipboard unavailable. Copy the selected draft manually.");
    }
  }

  const missing = review.decisions.filter(({ status }) => status === "Missing");
  return (
    <section className="workspace-panel md:col-span-2" aria-labelledby="results-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold" id="results-heading">{review.mode === "basic" ? "Basic Review" : "Review findings"}</h2>
        <span className="rounded-full bg-canvas px-3 py-1 text-xs font-semibold">
          {review.profile === "simple_app" ? "Simple web app" : review.profile === "website" ? "Website" : "General"}
        </span>
      </div>
      {review.warnings.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 rounded-lg bg-amber-50 py-3 pr-4 pl-8 text-sm text-amber-950">
          {review.warnings.map((warning) => <li key={warning}>{warning}</li>)}
        </ul>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {(["Confirmed", "Unclear"] as const).map((status) => {
          const findings = review.findings.filter((finding) => finding.status === status);
          return (
            <section key={status} className="min-w-0 space-y-2">
              <h3 className="font-semibold">{status} <span className="text-sm font-normal text-muted">({findings.length})</span></h3>
              {findings.length === 0 && <p className="text-sm text-muted">No {status.toLowerCase()} findings.</p>}
              <ul className="space-y-2">
                {findings.map((finding) => (
                  <li key={finding.id} className="rounded-lg border border-line p-3">
                    <p className="text-xs font-semibold capitalize text-muted">{finding.category} · {finding.modality}</p>
                    <blockquote className="my-1 text-sm whitespace-pre-wrap wrap-anywhere">{finding.value}</blockquote>
                    <p className="text-xs text-muted">{finding.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <section className="min-w-0 space-y-2">
          <h3 className="font-semibold">Missing <span className="text-sm font-normal text-muted">({missing.length})</span></h3>
          {missing.length === 0 && <p className="text-sm text-muted">No missing decisions detected.</p>}
          <ul className="space-y-2">
            {missing.map((decision) => (
              <li key={decision.id} className="rounded-lg border border-line p-3 text-sm">
                <p className="font-medium">{decision.label}</p>
                <p className="text-xs text-muted">{decision.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="mt-6 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Draft brief</h3>
          <button type="button" className="action" onClick={copyDraft}>Copy draft</button>
        </div>
        <pre ref={output} tabIndex={0} aria-label="Draft brief" className="mt-2 rounded-lg bg-canvas p-4 font-sans text-sm whitespace-pre-wrap wrap-anywhere">{draft}</pre>
        <p role="status" className="mt-2 text-sm text-muted">{copyStatus}</p>
      </div>
    </section>
  );
}
