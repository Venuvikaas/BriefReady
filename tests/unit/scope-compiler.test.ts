import { describe, expect, it } from "vitest";
import { currentCriteria } from "../../lib/domain/acceptance";
import { createBasicReview } from "../../lib/domain/basic-review";
import { affectedPlanningNodes, buildDependencyGraph, dependencyImpact } from "../../lib/domain/dependency-graph";
import { planQuestions } from "../../lib/domain/question-coverage";
import { makeAttestedFinding, projectReview, reduceSession, startSession, type ReviewSession } from "../../lib/domain/review-session";
import { compileScopeManifest, formatAcceptanceChecklist, scopeManifestSchema, type ScopeManifest } from "../../lib/domain/scope-manifest";
import { parseTaskPlan, validateTaskPlan, type ProposedTask } from "../../lib/domain/scope-firewall";
import { compareScope } from "../../lib/domain/scope-delta";
import { extractSourceFindings } from "../../lib/domain/source-claims";
import { runVerificationLab } from "../../lib/domain/verification-lab";

const restaurant = "Build a 3-page restaurant website with a contact form and gallery. We will provide the images. No payments or user accounts. A blog is optional.";
const install = (source = restaurant) => startSession(createBasicReview(source, "website", "Local review fixture."));
const reduce = (session: ReviewSession, action: Parameters<typeof reduceSession>[1]) => reduceSession(session, action)!;
const approve = (session: ReviewSession) => session.findings.filter(({ status, provenance }) => status === "Confirmed" && provenance.kind === "rule_source")
  .reduce((next, finding) => reduce(next, { type: "scope_approval", id: finding.id }), session);
function task(manifest: ScopeManifest, id: string, subject: string, description: string, operation: ProposedTask["operation"] = "implement"): ProposedTask {
  return { id, description, operation, subject, requirementIds: manifest.requirements.filter((row) =>
    row.subjects.some((item) => item === subject)).map(({ id }) => id) };
}
const plan = (manifest: ScopeManifest, tasks: ProposedTask[]) => ({ schemaVersion: 1, manifestRevision: manifest.revisionId, tasks });

function applyReply(session: ReviewSession, source: string) {
  const changes = compareScope(session.findings, source);
  expect(changes).toHaveLength(1);
  expect(changes[0].approvable).toBe(true);
  return reduce(session, { type: "approve_delta", id: changes[0].finding.id, document: { id: crypto.randomUUID(), source },
    expected: changes[0].previous.map(({ id }) => id) });
}

describe("versioned scope and task validation", () => {
  it("keeps automatic evidence unreviewed and authorizes only the approved bounded task", async () => {
    const first = install();
    const draft = await compileScopeManifest(first);
    expect((await validateTaskPlan(draft, plan(draft, [task(draft, "form", "contact-form", "Build contact form")]))).results[0].status).toBe("Needs approval");
    const session = approve(first);
    const manifest = await compileScopeManifest(session);
    const support = manifest.requirements.find(({ subjects }) => subjects.includes("contact-form"))!;
    const tasks = [
      task(manifest, "form", "contact-form", "Build contact form"),
      task(manifest, "gallery", "gallery", "Create gallery"),
      { ...task(manifest, "stripe", "payments", "Integrate Stripe payments"), requirementIds: [support.id] },
      task(manifest, "login", "sign-in", "Implement user login"),
      task(manifest, "admin", "admin-dashboard", "Build admin dashboard"),
      task(manifest, "blog", "blog", "Add a blog"),
      task(manifest, "client", "client-images", "Provide images"),
      task(manifest, "alien", "coffee-bot", "Build a coffee bot"),
      { ...task(manifest, "compound", "contact-form", "Build contact form and user login"), requirementIds: [support.id] },
      { ...task(manifest, "fabricated", "contact-form", "Build contact form"), requirementIds: ["req-made-up-" + "0".repeat(20)] },
      { ...task(manifest, "mismatch", "gallery", "Create gallery"), requirementIds: [support.id] },
      { ...task(manifest, "expanded", "contact-form", "Build contact form with automatic summaries") },
    ];
    const result = await validateTaskPlan(manifest, plan(manifest, tasks));
    expect(result.results.map(({ status }) => status)).toEqual([
      "Authorized", "Authorized", "Blocked", "Blocked", "Needs approval", "Needs approval", "Needs approval",
      "Unsupported", "Blocked", "Invalid", "Invalid", "Needs approval",
    ]);
    expect(result.results[2].evidence.some(({ state }) => state === "excluded")).toBe(true);
    expect(support.evidence).toMatchObject({ kind: "source", spans: [{ documentId: "original", start: 0, quote: restaurant.split(".")[0] + "." }] });
    expect(manifest.revisionId).not.toEqual(draft.revisionId);
    expect(manifest.requirements.map(({ id }) => id)).toEqual(draft.requirements.map(({ id }) => id));
  });

  it("checks malformed and duplicate payloads, forged offsets and tampered scope", async () => {
    const manifest = await compileScopeManifest(approve(install()));
    const form = task(manifest, "form", "contact-form", "Build contact form");
    expect(parseTaskPlan("{broken")).toHaveProperty("error");
    expect(parseTaskPlan(" ".repeat(48_001))).toHaveProperty("error");
    expect(parseTaskPlan(JSON.stringify(plan(manifest, [form, { ...form, id: "FORM" }])))).toHaveProperty("error");
    expect(parseTaskPlan(JSON.stringify(plan(manifest, [{ ...form, requirementIds: [...form.requirementIds, ...form.requirementIds] }])))).toHaveProperty("error");
    expect((await validateTaskPlan(manifest, { ...plan(manifest, [form]), canBypass: true })).error).toBeTruthy();
    const forged = structuredClone(manifest);
    const evidence = forged.requirements.find(({ id }) => id === form.requirementIds[0])!.evidence;
    if (evidence.kind !== "source") throw new Error("Fixture needs source evidence.");
    evidence.spans[0].end += 1;
    expect(scopeManifestSchema.safeParse(forged).success).toBe(false);
    const tampered = { ...manifest, openDecisions: [] };
    expect(scopeManifestSchema.safeParse(tampered).success).toBe(true);
    expect((await validateTaskPlan(tampered, plan(manifest, [form]))).error).toMatch(/revision/);
  });

  it("changes revisions on approved Delta, keeps independent IDs and forces plan revalidation", async () => {
    const initial = approve(install());
    const before = await compileScopeManifest(initial);
    const form = task(before, "form", "contact-form", "Build contact form");
    const payments = task(before, "stripe", "payments", "Integrate Stripe payments");
    const formerPlan = plan(before, [form, payments]);
    const amended = applyReply(initial, "Actually add online payments.");
    const after = await compileScopeManifest(amended);
    const finding = after.requirements.find(({ subjects }) => subjects.includes("payments"))!;
    expect(finding).toMatchObject({ approval: "attested", state: "required", evidence: { kind: "attested", span: { quote: "Actually add online payments." } } });
    expect(finding.evidence.kind === "attested" && finding.evidence.span?.documentId).toBe(after.documents.find(({ id }) => id !== "original")?.id);
    expect(after.revisionId).not.toBe(before.revisionId);
    expect(task(after, "form", "contact-form", "Build contact form").requirementIds).toEqual(form.requirementIds);
    expect((await validateTaskPlan(after, formerPlan)).stale).toBe(true);
    expect((await validateTaskPlan(after, { ...formerPlan, manifestRevision: after.revisionId })).results.map(({ status }) => status)).toEqual(["Authorized", "Invalid"]);
    expect((await validateTaskPlan(after, plan(after, [task(after, "pay", "payments", "Add online payments")]))).results[0].status).toBe("Authorized");
  });

  it("does not let a manual removal or conflicting payment line weaken an exclusion", async () => {
    const session = approve(install());
    const id = session.findings.find((row) => row.context.subject === "payments")!.id;
    const afterRemoval = await compileScopeManifest(reduce(session, { type: "remove", id }));
    expect((await validateTaskPlan(afterRemoval, plan(afterRemoval, [task(afterRemoval, "pay", "payments", "Add online payments")]))).results[0].status).toBe("Blocked");
    const conflict = await compileScopeManifest(approve(install("Add payments. Do not add online payments. Add a gallery.")));
    const result = await validateTaskPlan(conflict, plan(conflict, [task(conflict, "pay", "payments", "Add online payments")]));
    expect(result.results[0].status).toBe("Blocked");
    expect(result.results[0].evidence[0].state).toBe("unresolved");
  });
});

describe("approval of acceptance specifications", () => {
  it("requires approved scope, exports four linked tests, and drops stale or rejected tests", async () => {
    const first = install();
    const proposal = currentCriteria(first.findings, first.scopeApprovals, first.criterionEdits)[0];
    const action = { type: "acceptance_criterion" as const, id: proposal.id, basis: proposal.basis, status: "approved" as const, text: proposal.text };
    expect(reduce(first, action)).toBe(first);
    let session = approve(first);
    const approvedTemplates = ["form-available", "gallery-visible", "agreed-images", "payments-excluded"];
    for (const entry of currentCriteria(session.findings, session.scopeApprovals, session.criterionEdits)) {
      session = reduce(session, { type: "acceptance_criterion", id: entry.id, basis: entry.basis,
        status: approvedTemplates.includes(entry.template) ? "approved" : "rejected", text: entry.text });
    }
    const manifest = await compileScopeManifest(session);
    expect(manifest.acceptanceCriteria).toHaveLength(4);
    expect(formatAcceptanceChecklist(manifest)).toContain("Then The visitor cannot initiate or complete an online payment.");
    expect(formatAcceptanceChecklist(manifest)).not.toContain("client-confirmed recipient");
    expect(manifest.requirements.filter(({ acceptanceCriterionIds }) => acceptanceCriterionIds.length)).toHaveLength(4);
    const verify = task(manifest, "check", "payments", "Verify no payments", "verify");
    expect((await validateTaskPlan(manifest, plan(manifest, [verify]))).results[0].status).toBe("Authorized");
    const changed = applyReply(session, "Remove the gallery.");
    expect(currentCriteria(changed.findings, changed.scopeApprovals, changed.criterionEdits).find(({ template }) => template === "gallery-visible")?.status).toBe("stale");
    expect((await compileScopeManifest(changed)).acceptanceCriteria).toHaveLength(3);
    const question = projectReview(session).questions[0];
    const unrelated = reduce(session, { type: "question", id: question.id, text: "When should we review the first draft?" });
    expect(await compileScopeManifest(unrelated)).toEqual(manifest);
  });
});

describe("dependency evidence and local mutations", () => {
  it.each([
    ["scope.features", "Build a restaurant website with online booking.", "Add staff-approved reservations."],
    ["feature.auth_roles", "Build a web app for staff. Add sign-in.", "Staff can edit records and guests have read-only access."],
    ["client.content", "Build a florist website. We will supply the logo.", "We will provide all copy and images by 18 April."],
  ])("updates %s's planning concerns after one attested answer", (key, source, answer) => {
    const initial = install(source);
    const review = projectReview(initial);
    const graph = buildDependencyGraph(review);
    const node = graph.nodes.find((item) => item.kind === "decision" && item.decisionId === key)!;
    expect(affectedPlanningNodes(graph, node.id)).toHaveLength(4);
    const cycle = { ...graph, edges: [...graph.edges, { from: affectedPlanningNodes(graph, node.id)[0], to: node.id, kind: "inferred" as const }] };
    expect(affectedPlanningNodes(cycle, node.id)).toHaveLength(4);
    expect(dependencyImpact(graph).get(key)).toHaveLength(4);
    const beforePlan = planQuestions(review.decisions);
    const afterPlan = planQuestions(review.decisions, "greedy", {}, undefined, dependencyImpact(graph));
    expect(afterPlan.selected.length).toBeLessThanOrEqual(5);
    expect(afterPlan.selected.reduce((total, row) => total + row.gain, 0)).toBeGreaterThanOrEqual(beforePlan.selected.reduce((total, row) => total + row.gain, 0));
    const decision = review.decisions.find(({ id }) => id === key)!;
    const finding = makeAttestedFinding(decision, { answer, attested: true, settles: true, replace: Boolean(decision.findingIds.length) });
    if (typeof finding === "string") throw new Error(finding);
    const next = reduce(initial, { type: "answer", finding });
    const settled = buildDependencyGraph(projectReview(next));
    expect(settled.nodes.find(({ id }) => id === node.id)?.state).toBe("settled");
    expect(settled.nodes.filter(({ kind, state }) => kind === "planning" && state === "reviewable")).toHaveLength(4);
    expect(projectReview(next).questions.some(({ covers }) => covers.includes(key))).toBe(false);
    expect(next.findings.some(({ value }) => /Permission map|Reservation data|Asset handover/.test(value))).toBe(false);
  });

  it("suppresses an excluded graph and detects an intentionally flipped mutation", () => {
    const excluded = buildDependencyGraph(projectReview(install("Build a restaurant website. No online booking. No sign-in.")));
    expect(excluded.nodes.filter(({ id }) => /^(?:booking|roles):/.test(id))).toHaveLength(0);
    expect(runVerificationLab().every(({ passed }) => passed)).toBe(true);
    const mutant = runVerificationLab((source) => extractSourceFindings(source.replace("Do not add", "Add")));
    expect(mutant.find(({ label }) => label === "Negation")?.passed).toBe(false);
  });
});
