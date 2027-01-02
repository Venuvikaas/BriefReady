import { useRef, useState, type Dispatch } from "react";
import { formatChecklist, formatDraft, formatMarkdown, formatQuestions, provenanceLabel } from "@/lib/domain/review-output";
import { decisionId, projectReview, reduceSession, type ReviewSession } from "@/lib/domain/review-session";
import type { Evidence } from "@/lib/domain/evidence";
import { reviewQuestions } from "@/lib/domain/impact-review";
import type { Question } from "@/lib/domain/review";
import { profileSchema } from "@/lib/domain/schema";
import { AnswerEditor, FindingEditor } from "./finding-editor";
import { ScopeDeltaEditor } from "./scope-delta-editor";
import { ScopeCompilerPanel } from "./scope-compiler-panel";
import { buildDependencyGraph } from "@/lib/domain/dependency-graph";
import { isTaskSubject, taskSubjectLabels } from "@/lib/domain/scope-terms";
import { DependencyGraphPanel } from "./dependency-graph-panel";
import { downloadText } from "./download";

const profiles = { general: "General", website: "Website", simple_app: "Simple web app" };

function CopyOutput({ label, button, copyLabel, value, fallback }: { label: string; button: string; copyLabel: string; value: string; fallback?: string }) {
  const output = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState("");

  async function copy() {
    setStatus("");
    try {
      await navigator.clipboard.writeText(value);
      setStatus(`${copyLabel} copied.`);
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
      setStatus(`Clipboard unavailable. Copy the selected ${copyLabel.toLowerCase()} manually.`);
    }
  }

  return (
    <section className="min-w-0 rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{label}</h3>
        <button type="button" className="action" disabled={!value} onClick={copy}>{button}</button>
      </div>
      <pre ref={output} tabIndex={0} aria-label={label} className="mt-2 rounded-lg bg-canvas p-3 font-sans text-sm whitespace-pre-wrap wrap-anywhere">{value || fallback}</pre>
      <p role="status" className="min-h-5 text-sm text-muted">{status}</p>
    </section>
  );
}

function QuestionForm({ question, index, coverage, dispatch }: {
  question: Question; index: number; coverage?: string; dispatch: Dispatch<Parameters<typeof reduceSession>[1]>;
}) {
  return (
    <li>
      <form key={question.text} className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
        event.preventDefault();
        const text = String(new FormData(event.currentTarget).get("question") ?? "").trim();
        if (text && text !== question.text) dispatch({ type: "question", id: question.id, text });
      }}>
        <label className="min-w-48 flex-1"><span className="sr-only">Question {index + 1}</span>
          <input className="w-full rounded-lg border border-line bg-white p-2" name="question" defaultValue={question.text} maxLength={300} required />
        </label>
        <button type="submit" className="action">Save question</button>
      </form>
      {question.origin === "custom" ? <p className="mt-1 text-xs text-muted">Custom wording · Coverage unverified <button type="button" className="underline" onClick={() => dispatch({ type: "question", id: question.id, text: "" })}>Reset question</button></p>
        : coverage && <p className="mt-1 text-xs text-muted">{coverage}</p>}
    </li>
  );
}

export function ReviewResults({ session, dispatch, getSelection, showEvidence, retry, clear }: {
  session: ReviewSession;
  dispatch: Dispatch<Parameters<typeof reduceSession>[1]>;
  getSelection: () => Evidence | null;
  showEvidence: (span: Evidence, origin: HTMLButtonElement) => void;
  retry?: () => void;
  clear: () => void;
}) {
  const review = projectReview(session);
  const [editor, setEditor] = useState<string | null>(null);
  const [answerFor, setAnswerFor] = useState<string | null>(null);
  const editedFinding = review.findings.find(({ id }) => id === editor);
  const open = review.decisions.filter(({ status, applicability }) => status !== "Confirmed" && applicability !== "not_applicable");
  const blockers = open.filter(({ weight }) => weight === 3).length;
  const ignored = review.decisions.filter(({ applicability }) => applicability === "not_applicable");
  const questionPlan = reviewQuestions(review, session.questionEdits);
  const graph = buildDependencyGraph(review, session.scopeApprovals);
  const selectedQuestions = questionPlan.selected.map(({ question }) => question);
  const decisionLabels = new Map(review.decisions.map(({ id, label }) => [id, label]));
  const settled = review.decisions.filter((decision) => decision.status === "Confirmed"
    && session.original.decisions.some(({ id, status }) => id === decision.id && status !== "Confirmed")
    && review.findings.some((finding) => finding.provenance.kind === "client_attested" && finding.provenance.settlesDecision
      && decisionId(finding.key, finding.context) === decision.id));
  const draft = formatDraft(review);
  const checklist = formatChecklist(review);
  const questions = formatQuestions(review, selectedQuestions);

  function download() {
    downloadText("briefready-scope-review.md", formatMarkdown(review, selectedQuestions), "text/markdown;charset=utf-8");
  }

  return (
    <section className="workspace-panel md:col-span-2" aria-labelledby="results-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold" id="results-heading">{review.mode === "basic" ? "Basic Review" : "Review findings"}</h2>
          <p className="mt-1 text-sm text-muted" role="status">{open.length} open decisions · <strong className={blockers ? "text-amber-900" : undefined}>{blockers} blockers</strong></p>
          {review.meta.analysisStatus === "partial" && <p className="text-sm font-semibold text-amber-900">Partial automated review</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm">Review project type <select className="ml-1 rounded-lg border border-line bg-white p-2" value={session.profile}
            onChange={(event) => dispatch({ type: "profile", profile: profileSchema.parse(event.currentTarget.value) })}>
            {profileSchema.options.map((profile) => <option key={profile} value={profile}>{profiles[profile]}</option>)}
          </select></label>
          {review.mode === "basic" && retry && <button type="button" className="action" onClick={retry}>Retry live review</button>}
          <button type="button" className="action" onClick={clear}>Clear workspace</button>
        </div>
      </div>
      {review.warnings.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 rounded-lg bg-amber-50 py-3 pr-4 pl-8 text-sm text-amber-950">
          {review.warnings.map((warning) => <li key={warning}>{warning}</li>)}
        </ul>
      )}
      {settled.length > 0 && <section className="mt-3 rounded-lg border border-line bg-green/5 p-3 text-sm" aria-label="Resolved after client answer">
        <h3 className="font-semibold">Decisions settled after client answers</h3>
        <ul>{settled.map((decision) => <li key={decision.id}>
          {decision.label} · The clarification is closed. The outputs reflect the attested answer.
        </li>)}</ul>
      </section>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <h3 className="font-semibold">Findings</h3>
        <button type="button" className="action" disabled={review.findings.length >= 60} onClick={() => setEditor("new")}>Add finding</button>
      </div>
      {editor && (editedFinding || editor === "new") && <div className="mt-2">
        <FindingEditor key={editor} source={review.source} finding={editedFinding} getSelection={getSelection}
          save={(finding, replaces) => { dispatch({ type: "save", finding, replaces }); setEditor(null); }} cancel={() => setEditor(null)} />
      </div>}
      <div className="mt-3 grid gap-5 lg:grid-cols-3">
        {(["Confirmed", "Unclear"] as const).map((status) => {
          const findings = review.findings.filter((finding) => finding.status === status);
          return (
            <section key={status} className="min-w-0 space-y-2">
              <h4 className="font-semibold">{status} <span className="text-sm font-normal text-muted">({findings.length})</span></h4>
              {findings.length === 0 && <p className="text-sm text-muted">No {status.toLowerCase()} findings.</p>}
              <ul className="space-y-2">
                {findings.map((finding) => (
                  <li key={finding.id} className="rounded-lg border border-line p-3">
                    <p className="text-xs font-semibold capitalize text-muted">{finding.context.subject && isTaskSubject(finding.context.subject)
                      ? taskSubjectLabels[finding.context.subject] : finding.category} · {finding.modality}</p>
                    <blockquote className="my-1 text-sm whitespace-pre-wrap wrap-anywhere">{finding.value}</blockquote>
                    <p className="text-xs font-medium">{provenanceLabel(finding)}</p>
                    <p className="mt-1 text-xs text-muted">{finding.reason}</p>
                    {"spans" in finding.provenance && (
                      <ul className="mt-2 space-y-1">{finding.provenance.spans.map((span, index) => <li key={`${span.start}-${span.end}-${index}`}>
                        <button type="button" className="text-left text-sm text-green underline" onClick={(event) => showEvidence(span, event.currentTarget)}>
                          {index === 0 ? "Highlight source" : `Highlight context ${index}`}
                        </button>
                      </li>)}</ul>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" className="action" onClick={() => setEditor(finding.id)}>Edit finding</button>
                      <button type="button" className="action" onClick={() => dispatch({ type: "remove", id: finding.id })}>Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <section className="min-w-0 space-y-2">
          <h4 className="font-semibold">Missing <span className="text-sm font-normal text-muted">({open.filter(({ status }) => status === "Missing").length})</span></h4>
          <ul className="space-y-2">
            {open.filter(({ status }) => status === "Missing").map((decision) => (
              <li key={decision.id} className="rounded-lg border border-line p-3 text-sm">
                <p className="font-medium">{decision.label}</p>
                <p className="text-xs text-muted">{decision.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="mt-6 border-t border-line pt-4" aria-label="Open decisions">
        <h3 className="font-semibold">Open decisions</h3>
        {open.length === 0 && <p className="mt-2 text-sm text-muted">There are no open decisions in this review.</p>}
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {open.map((decision) => <li id={`decision-${decision.id}`} key={decision.id} className="min-w-0 scroll-mt-6 rounded-lg border border-line p-3">
            <h4 className="text-sm font-semibold">{decision.label}</h4>
            <p className="mt-1 text-xs text-muted">{decision.status} · {decision.reason}</p>
            {answerFor === decision.id ? <AnswerEditor key={decision.id} decision={decision} cancel={() => setAnswerFor(null)}
              save={(finding) => { dispatch({ type: "answer", finding }); setAnswerFor(null); }} /> : (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="action" onClick={() => setAnswerFor(decision.id)}>Record client answer</button>
                <button type="button" className="action" onClick={() => dispatch({ type: "ignore", id: decision.id })}>Mark not applicable</button>
              </div>
            )}
          </li>)}
        </ul>
        {ignored.length > 0 && <ul className="mt-3 space-y-2 text-sm">{ignored.map(({ id, label }) => <li key={id}>
          {label} · Not applicable <button type="button" className="action ml-2" onClick={() => dispatch({ type: "ignore", id })}>Reopen</button>
        </li>)}</ul>}
      </section>
      <ScopeDeltaEditor session={session} dispatch={dispatch} />
      <ScopeCompilerPanel session={session} dispatch={dispatch} />
      {session.history.length > 0 && <details className="mt-4 rounded-lg border border-line p-3 text-sm">
        <summary className="cursor-pointer font-medium">Previous findings ({session.history.length})</summary>
        <ul className="mt-2 space-y-2">{session.history.map(({ finding, reason }) => <li key={finding.id}>
          <span className="capitalize">{reason}</span> · {provenanceLabel(finding)}<blockquote className="whitespace-pre-wrap wrap-anywhere">{finding.value}</blockquote>
        </li>)}</ul>
      </details>}
      {review.witnesses.length > 0 && <section className="mt-6 border-t border-line pt-4" aria-label="Ambiguity witnesses">
        <h3 className="font-semibold">Scope Impact Simulator</h3>
        <p className="mt-1 text-sm text-muted">Possible interpretations to discuss with the client.</p>
        {review.witnesses.map((witness, index) => <details key={witness.decisionId} open={index < 3} className="mt-2 rounded-lg border border-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{decisionLabels.get(witness.decisionId)} · {witness.differingChoice}</summary>
          <blockquote className="mt-2 border-l-2 border-green pl-2 whitespace-pre-wrap wrap-anywhere">{witness.context.quote}</blockquote>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            <li className="rounded-lg bg-canvas p-3"><strong>Possibility A</strong> · {witness.possibilityA}{witness.impact && <p className="mt-2 text-muted">{witness.impact.first}</p>}</li>
            <li className="rounded-lg bg-canvas p-3"><strong>Possibility B</strong> · {witness.possibilityB}{witness.impact && <p className="mt-2 text-muted">{witness.impact.second}</p>}</li>
          </ul>
          <p className="mt-2">{witness.consequence}</p>
          {witness.impact && <p className="mt-2 font-semibold">{witness.impact.question}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" className="text-green underline" onClick={(event) => showEvidence(witness.context, event.currentTarget)}>Highlight context</button>
            <button type="button" className="action" onClick={() => {
              setAnswerFor(witness.decisionId);
              document.getElementById(`decision-${witness.decisionId}`)?.scrollIntoView({ block: "start" });
            }}>Resolve this decision</button>
          </div>
        </details>)}
      </section>}
      <DependencyGraphPanel graph={graph} />
      <section className="mt-6 border-t border-line pt-4" aria-label="Edit clarification questions">
        <h3 className="font-semibold">Clarification questions</h3>
        {questionPlan.uncoveredCritical.length > 0 && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><strong>Blockers still uncovered</strong> · {questionPlan.uncoveredCritical.map((id) => decisionLabels.get(id)).join(", ")}</p>}
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
          {questionPlan.selected.map(({ question, newCoverage, gain, downstream }, index) => <QuestionForm key={question.id} question={question} index={index} dispatch={dispatch}
            coverage={newCoverage.length ? ["Clarifies " + newCoverage.map((id) => decisionLabels.get(id)).join(", ") + ".", "Priority weight " + gain + ".",
              downstream ? "Affects " + downstream + " planning concerns." : ""].filter(Boolean).join(" ") : undefined} />)}
        </ol>
        {questionPlan.remaining.length > 0 && <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium">More questions ({questionPlan.remaining.length})</summary>
          <ol className="mt-2 list-decimal space-y-2 pl-5" start={questionPlan.selected.length + 1}>
            {questionPlan.remaining.map((question, index) => <QuestionForm key={question.id} question={question} index={questionPlan.selected.length + index} dispatch={dispatch} />)}
          </ol>
        </details>}
      </section>
      <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4" aria-label="Export review">
        <button type="button" className="action" onClick={download}>Download Markdown</button>
        <button type="button" className="action" onClick={() => window.print()}>Print or save PDF</button>
      </div>
      <div className="mt-6 grid gap-3 border-t border-line pt-4 lg:grid-cols-2">
        <CopyOutput label="Draft brief" button="Copy draft" copyLabel="Draft" value={draft} />
        <CopyOutput label="Builder checklist" button="Copy checklist" copyLabel="Checklist" value={checklist} />
        <CopyOutput label="Questions to send" button="Copy questions" copyLabel="Questions" value={questions} fallback="No clarification questions to copy." />
      </div>
      <div className="print-report">
        <h1>BriefReady scope review</h1>
        {[draft, checklist, questions || "No clarification questions."].map((value, index) => <pre key={index}>{value}</pre>)}
      </div>
    </section>
  );
}
