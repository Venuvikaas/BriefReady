import { useEffect, useState, type Dispatch } from "react";
import { currentCriteria } from "@/lib/domain/acceptance";
import { findingSubjects, scopeApproval } from "@/lib/domain/scope-approval";
import { agentScopeInstructions, compileScopeManifest, formatAcceptanceChecklist, type ManifestRequirement, type ScopeManifest } from "@/lib/domain/scope-manifest";
import { MAX_PLAN_LENGTH, parseTaskPlan, validateTaskPlan, type TaskPlan } from "@/lib/domain/scope-firewall";
import { provenanceLabel } from "@/lib/domain/review-output";
import type { reduceSession, ReviewSession } from "@/lib/domain/review-session";
import { taskSubjectLabels } from "@/lib/domain/scope-terms";
import { downloadText } from "./download";

type DispatchReview = Dispatch<Parameters<typeof reduceSession>[1]>;
type Validation = Awaited<ReturnType<typeof validateTaskPlan>>;
type Criterion = ReturnType<typeof currentCriteria>[number];

const statusStyle = {
  Authorized: "text-green", Blocked: "text-red-800", "Needs approval": "text-amber-900", Unsupported: "text-muted", Invalid: "text-red-800",
};

const control = "mt-1 block w-full rounded-lg border border-line bg-white p-2 text-sm";

function CriterionEditor({ entry, dispatch }: { entry: Criterion; dispatch: DispatchReview }) {
  const [draft, setDraft] = useState(entry.text);
  const changed = Object.keys(draft).some((field) => draft[field as keyof typeof draft] !== entry.text[field as keyof typeof draft]);
  return (
    <li className="min-w-0 rounded-lg border border-line p-3">
      <h5 className="font-medium">{entry.title}</h5>
      <p className="text-sm capitalize text-muted">{entry.status === "approved" ? "Approved specification" : entry.status}</p>
      {entry.status === "stale" && <p className="mt-1 text-sm text-amber-900">The source or its approval changed. Review the current findings before approving this test again.</p>}
      {entry.question && <p className="mt-1 text-sm text-amber-900">{entry.question}</p>}
      {entry.current ? <form className="mt-2 space-y-2" aria-label={entry.title} onSubmit={(event) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const status = submitter?.getAttribute("value") === "rejected" ? "rejected" : "approved";
        dispatch({ type: "acceptance_criterion", id: entry.id, basis: entry.basis, status, text: status === "rejected" ? entry.text : draft });
      }}>
        {(["given", "when", "then"] as const).map((field) => (
          <label key={field} className="block text-sm capitalize">{field}
            <textarea className={control} name={field} rows={2} minLength={3} maxLength={400} required
              value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
          </label>
        ))}
        {!entry.canApprove && !entry.question && <p className="text-xs text-muted">Approve the supporting scope first.</p>}
        {changed && <p role="status" className="text-xs text-muted">Approve the edits to include them in the export.</p>}
        <div className="flex flex-wrap gap-2">
          <button className="action" type="submit" value="approved" disabled={!entry.canApprove}>{entry.status === "approved" ? "Approve edited test" : "Approve test"}</button>
          <button className="action" type="submit" value="rejected" formNoValidate>Reject test</button>
        </div>
      </form> : <p className="mt-2 text-sm text-muted">{entry.text.then}</p>}
    </li>
  );
}

function TaskEvidence({ item }: { item: ManifestRequirement }) {
  const evidence = item.evidence;
  return (
    <li className="rounded-md bg-canvas p-2 text-xs">
      <p className="font-medium capitalize">{item.state} · {item.owner.replaceAll("_", " ")} · {item.approval}</p>
      <blockquote className="mt-1 whitespace-pre-wrap wrap-anywhere">{item.statement}</blockquote>
      <p className="mt-1 text-muted wrap-anywhere">
        {evidence.kind === "source" ? "Original request · " + evidence.spans.map(({ start, end }) => start + "–" + end).join(", ")
          : evidence.kind === "attested" ? evidence.span ? "Client follow-up, attested by user · " + evidence.span.start + "–" + evidence.span.end
            : "Client answer, attested by user" : evidence.note}
      </p>
      <p className="mt-1 font-mono wrap-anywhere">{item.id}</p>
    </li>
  );
}

function restaurantPlan(manifest: ScopeManifest): TaskPlan {
  const tasks = [
    ["contact", "Build contact form", "contact-form"],
    ["gallery", "Create gallery", "gallery"],
    ["stripe", "Integrate Stripe payments", "payments"],
    ["login", "Implement user login", "sign-in"],
    ["admin", "Build admin dashboard", "admin-dashboard"],
  ] as const;
  return {
    schemaVersion: 1, manifestRevision: manifest.revisionId,
    tasks: tasks.map(([id, description, subject]) => ({
      id, description, subject, operation: "implement",
      requirementIds: manifest.requirements.filter((row) => row.subjects.some((item) => item === subject) && row.state !== "unresolved")
        .slice(0, 3).map(({ id }) => id),
    })),
  };
}

export function ScopeCompilerPanel({ session, dispatch }: { session: ReviewSession; dispatch: DispatchReview }) {
  const [snapshot, setSnapshot] = useState<{ session: ReviewSession; manifest?: ScopeManifest; error?: string }>();
  const [planInput, setPlanInput] = useState("");
  const [validation, setValidation] = useState<{ revision: string; input: string; result: Validation }>();
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const manifest = snapshot?.session === session ? snapshot.manifest : undefined;
  const approvals = session.findings.filter((row) => row.status === "Confirmed");
  const criteria = currentCriteria(session.findings, session.scopeApprovals, session.criterionEdits);
  const resultHere = validation && validation.input === planInput && validation.revision === manifest?.revisionId;
  const needsRevalidation = validation && validation.revision !== manifest?.revisionId && Boolean(manifest);

  useEffect(() => {
    let current = true;
    void compileScopeManifest(session).then((compiled) => {
      if (current) setSnapshot({ session, manifest: compiled });
    }, () => {
      if (current) setSnapshot({ session, error: "The current scope could not be compiled. Check the source review and approval limits." });
    });
    return () => { current = false; };
  }, [session]);

  function loadExample() {
    if (!manifest) return;
    setPlanInput(JSON.stringify(restaurantPlan(manifest), null, 2));
    setError("");
  }

  async function checkPlan() {
    if (!manifest) return;
    const parsed = parseTaskPlan(planInput);
    if ("error" in parsed) { setError(parsed.error); return; }
    setError("");
    setChecking(true);
    try {
      const result = await validateTaskPlan(manifest, parsed.plan);
      setValidation({ revision: manifest.revisionId, input: planInput, result });
    } catch {
      setError("The plan could not be checked. Try again with the current manifest.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <section aria-labelledby="scope-compiler-heading" className="mt-6 border-t border-line pt-4">
      <h3 id="scope-compiler-heading" className="font-semibold">Scope Compiler and Firewall</h3>
      <p className="mt-1 text-sm text-muted">Approve the current review, then check structured tasks against its scope revision.</p>
      <details className="mt-3 rounded-lg border border-line p-3" open>
        <summary className="cursor-pointer text-sm font-semibold">Scope approvals</summary>
        {approvals.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {approvals.map((finding) => {
            const approval = scopeApproval(finding, session.scopeApprovals);
            const subject = findingSubjects(finding).map((item) => taskSubjectLabels[item]).join(", ");
            return <li className="min-w-0 rounded-lg border border-line p-3 text-sm" key={finding.id}>
              <p className="capitalize font-medium">{subject || finding.category} · {finding.modality}</p>
              <blockquote className="my-1 whitespace-pre-wrap wrap-anywhere">{finding.value}</blockquote>
              <p className="text-xs text-muted">{provenanceLabel(finding)}</p>
              {finding.provenance.kind === "rule_source" ? <label className="mt-2 flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={approval === "reviewed"}
                  onChange={() => dispatch({ type: "scope_approval", id: finding.id })} />
                <span>Approve {subject || finding.category} for scope</span>
              </label> : <p className="mt-2 text-xs font-medium">Approval · {approval}</p>}
            </li>;
          })}
        </ul> : <p className="mt-2 text-sm text-muted">Resolve a finding to add it to approved scope.</p>}
      </details>
      <details className="mt-3 rounded-lg border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold">Acceptance criteria ({criteria.filter(({ status }) => status === "approved").length} approved)</summary>
        <p className="mt-2 text-sm text-muted">Approve test specifications here. Record execution results separately.</p>
        {criteria.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {criteria.map((entry) => <CriterionEditor key={entry.id + entry.status + entry.basis} entry={entry} dispatch={dispatch} />)}
        </ul> : <p className="mt-2 text-sm text-muted">Review a form, gallery, payment exclusion, staff-approved reservation or client-supplied images to get a supported test proposal.</p>}
      </details>
      {snapshot?.session === session && snapshot.error && <p role="alert" className="mt-3 text-sm text-red-800">{snapshot.error}</p>}
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Scope exports">
        <button type="button" className="action" disabled={!manifest} onClick={() => manifest && downloadText("scope-manifest.json", JSON.stringify(manifest, null, 2) + "\n", "application/json")}>Download scope manifest</button>
        <button type="button" className="action" disabled={!manifest} onClick={() => manifest && downloadText("scope-agent-instructions.txt", manifest.revisionId + "\n\n" + agentScopeInstructions)}>Download agent instructions</button>
        <button type="button" className="action" disabled={!manifest?.acceptanceCriteria.length} onClick={() => manifest && downloadText("scope-acceptance-checklist.txt", formatAcceptanceChecklist(manifest))}>Download acceptance checklist</button>
      </div>
      <p className="mt-2 text-xs text-muted">The manifest includes the original request and accepted follow-up documents. Review it before sharing.</p>
      {manifest && <details className="mt-3 min-w-0 rounded-lg border border-line p-3">
        <summary className="cursor-pointer text-sm font-medium">Current revision and requirement IDs</summary>
        <code className="mt-2 block text-xs wrap-anywhere" aria-label="Current scope revision">{manifest.revisionId}</code>
        <ul className="mt-2 space-y-1 text-xs">{manifest.requirements.map((item) => <li key={item.id} className="wrap-anywhere">
          {(item.subjects.map((subject) => taskSubjectLabels[subject]).join(", ") || item.decisionKey) + " · " + item.state} <code>{item.id}</code>
        </li>)}</ul>
      </details>}
      <div className="mt-4 rounded-lg border border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="task-plan-json" className="text-sm font-semibold">Proposed task plan JSON</label>
          <button className="action" type="button" disabled={!manifest} onClick={loadExample}>Load restaurant task plan</button>
        </div>
        <textarea id="task-plan-json" className="mt-2 w-full rounded-lg border border-line bg-canvas/50 p-3 font-mono text-sm" rows={7}
          value={planInput} maxLength={MAX_PLAN_LENGTH} spellCheck={false} onChange={(event) => { setPlanInput(event.target.value); setError(""); }} />
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="action action-primary" disabled={!manifest || !planInput.trim() || checking} onClick={() => void checkPlan()}>Validate task plan</button>
          <button type="button" className="action" disabled={!manifest || !planInput.trim()} onClick={() => {
            if (!manifest) return;
            const parsed = parseTaskPlan(planInput);
            if ("error" in parsed) { setError(parsed.error); return; }
            setPlanInput(JSON.stringify({ ...parsed.plan, manifestRevision: manifest.revisionId }, null, 2));
            setError("");
          }}>Use current revision</button>
        </div>
        {needsRevalidation && <p role="status" className="mt-2 text-sm text-amber-900">Scope changed. Use the current revision and validate the plan again.</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
        {resultHere && validation.result.error && <p role="alert" className="mt-2 text-sm text-red-800">{validation.result.error}</p>}
        {resultHere && validation.result.results.length > 0 && <ul aria-label="Task validation results" className="mt-3 grid gap-2 sm:grid-cols-2">
          {validation.result.results.map((row) => <li key={row.task.id} className="min-w-0 rounded-lg border border-line p-3 text-sm">
            <p className={"font-semibold " + statusStyle[row.status]}>{row.status}</p>
            <h5 className="mt-1 font-medium wrap-anywhere">{row.task.description}</h5>
            <p className="mt-1 text-muted">{row.reason}</p>
            <p className="mt-1">{row.next}</p>
            {row.decision && <p className="mt-1 text-xs text-muted">{row.decision.label} · {row.decision.reason}</p>}
            {row.evidence.length > 0 && <ul className="mt-2 space-y-1">{row.evidence.map((item) => <TaskEvidence item={item} key={item.id} />)}</ul>}
          </li>)}
        </ul>}
        <p className="mt-3 text-xs text-muted">Authorization applies to the submitted structured plan. Implementation and legal approval are outside this check.</p>
      </div>
    </section>
  );
}
