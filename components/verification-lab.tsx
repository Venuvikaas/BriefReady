"use client";

import { useState } from "react";
import { runVerificationLab } from "@/lib/domain/verification-lab";

export function VerificationLab() {
  const [results, setResults] = useState<ReturnType<typeof runVerificationLab>>();
  return (
    <details className="workspace-panel mt-6">
      <summary className="cursor-pointer text-lg font-semibold">Adversarial verification lab</summary>
      <p className="mt-2 text-sm text-muted">Run known synthetic mutations through the local scope engine. The fresh holdout report measures performance on separate cases.</p>
      <button type="button" className="action mt-3" onClick={() => setResults(runVerificationLab())}>Run local verification</button>
      {results && <>
        <p role="status" className="mt-3 font-medium">{results.filter(({ passed }) => passed).length} of {results.length} passed</p>
        <ul className="mt-2 grid gap-2 md:grid-cols-2">
          {results.map((row) => (
            <li className="min-w-0 rounded-lg border border-line p-3 text-sm" key={row.label}>
              <h3 className="font-semibold">{row.label} <span className={row.passed ? "text-green" : "text-red-800"}>· {row.passed ? "Pass" : "Fail"}</span></h3>
              <p className="mt-2 text-xs font-medium text-muted">Original</p>
              <blockquote className="whitespace-pre-wrap wrap-anywhere">{row.original}</blockquote>
              <p className="mt-2 text-xs font-medium text-muted">Mutation</p>
              <blockquote className="whitespace-pre-wrap wrap-anywhere">{row.mutated}</blockquote>
              <p className="mt-2">Expected {row.expected.join(" → ")}{row.same ? " · unchanged scope" : ""}</p>
              <p>Observed {row.observed.join(" → ")}{row.same ? row.unchanged ? " · unchanged scope" : " · changed scope" : ""}</p>
            </li>
          ))}
        </ul>
      </>}
    </details>
  );
}
