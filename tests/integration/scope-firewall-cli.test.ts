import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBasicReview } from "../../lib/domain/basic-review.ts";
import { reduceSession, startSession, type ReviewSession } from "../../lib/domain/review-session.ts";
import { compareScope } from "../../lib/domain/scope-delta.ts";
import { MAX_PLAN_LENGTH, validateTaskPlan, type ProposedTask, type TaskPlan } from "../../lib/domain/scope-firewall.ts";
import { compileScopeManifest, type ScopeManifest } from "../../lib/domain/scope-manifest.ts";

const command = fileURLToPath(new URL("../../scripts/scope-firewall.ts", import.meta.url));
const source = "Add a contact form. Add a gallery. No online payments.";
const invoke = (...args: string[]) => spawnSync(process.execPath, [command, ...args], { encoding: "utf8", timeout: 5_000 });

describe("Scope Firewall CLI", () => {
  let session: ReviewSession;
  let manifest: ScopeManifest;
  let form: ProposedTask;
  let folder: string;
  let manifestPath: string;
  let planPath: string;

  const plan = (tasks: ProposedTask[]): TaskPlan => ({ schemaVersion: 1, manifestRevision: manifest.revisionId, tasks });

  beforeAll(async () => {
    const initial = startSession(createBasicReview(source, "website", "CLI integration fixture."));
    const approved = initial.findings.find(({ context }) => context.subject === "contact-form")!;
    session = reduceSession(initial, { type: "scope_approval", id: approved.id })!;
    manifest = await compileScopeManifest(session);
    const requirement = manifest.requirements.find(({ subjects }) => subjects.includes("contact-form"))!;
    form = { id: "contact", description: "Build contact form", subject: "contact-form", operation: "implement", requirementIds: [requirement.id] };
  });

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "briefready scope firewall "));
    manifestPath = join(folder, "signed off scope.json");
    planPath = join(folder, "proposed tasks.json");
    await Promise.all([writeFile(manifestPath, JSON.stringify(manifest)), writeFile(planPath, JSON.stringify(plan([form])))]);
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it("documents usage and rejects an incomplete invocation", () => {
    const help = invoke("--help");
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("npm run scope:check");
    const missingArgument = invoke(manifestPath);
    expect(missingArgument.status).toBe(2);
    expect(missingArgument.stderr).toContain("Provide a scope manifest and a task plan");
  });

  it("accepts UTF-8 files with a BOM and reports approved source evidence", async () => {
    await writeFile(manifestPath, "\uFEFF" + JSON.stringify(manifest));
    const result = invoke(manifestPath, planPath);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain('Authorized  contact  "Build contact form"');
    expect(result.stdout).toContain('original[0..19]  "Add a contact form."');
    expect(result.stdout).toContain(form.requirementIds[0]);
  });

  it("returns the shared validator's report and fails a plan with any unresolved task", async () => {
    const tasks: ProposedTask[] = [form,
      { ...form, id: "payment", description: "Integrate Stripe payments", subject: "payments" },
      { ...form, id: "gallery", description: "Build gallery", subject: "gallery", requirementIds: [] },
      { ...form, id: "coffee", description: "Build coffee bot", subject: "coffee-bot", requirementIds: [] },
      { ...form, id: "forged", requirementIds: ["req-forged-" + "0".repeat(20)] },
    ];
    const proposed = plan(tasks);
    await writeFile(planPath, JSON.stringify(proposed));
    const result = invoke("--json", manifestPath, planPath);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    const actual = JSON.parse(result.stdout);
    expect(actual).toEqual(await validateTaskPlan(manifest, proposed));
    expect(actual.results.map(({ status }: { status: string }) => status)).toEqual([
      "Authorized", "Blocked", "Needs approval", "Unsupported", "Invalid",
    ]);

    await writeFile(planPath, JSON.stringify(plan([tasks[2]])));
    expect(invoke(manifestPath, planPath).status).toBe(1);
  });

  it("fails a stale plan after an approved Scope Delta and accepts the updated revision", async () => {
    const reply = "Remove the gallery.";
    const [change] = compareScope(session.findings, reply);
    const updated = reduceSession(session, { type: "approve_delta", id: change.finding.id,
      document: { id: crypto.randomUUID(), source: reply }, expected: change.previous.map(({ id }) => id) })!;
    const revised = await compileScopeManifest(updated);
    await writeFile(manifestPath, JSON.stringify(revised));

    const stale = invoke("--json", manifestPath, planPath);
    expect(stale.status).toBe(1);
    expect(JSON.parse(stale.stdout)).toMatchObject({ stale: true, results: [{ status: "Invalid" }] });

    await writeFile(planPath, JSON.stringify({ ...plan([form]), manifestRevision: revised.revisionId }));
    expect(invoke(manifestPath, planPath).status).toBe(0);
  });

  it("rejects tampered or malformed manifests", async () => {
    await writeFile(manifestPath, JSON.stringify({ ...manifest, openDecisions: [] }));
    const result = invoke("--json", manifestPath, planPath);
    expect(result.status).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: expect.stringContaining("revision"), results: [] });

    await writeFile(manifestPath, "{");
    const malformed = invoke(manifestPath, planPath);
    expect(malformed.status).toBe(2);
    expect(malformed.stderr).toContain("does not contain valid JSON");
  });

  it.each([
    ["malformed JSON", () => "{not a task plan", /valid JSON task plan/],
    ["case-insensitive duplicate IDs", (plan: TaskPlan) => JSON.stringify({ ...plan, tasks: [...plan.tasks, { ...plan.tasks[0], id: "CONTACT" }] }), /Task IDs must be unique/],
    ["oversized text", () => " ".repeat(MAX_PLAN_LENGTH + 1), /48,000 characters/],
    ["invalid UTF-8", () => Buffer.from([0xc3, 0x28]), /valid UTF-8/],
  ])("rejects file input with %s", async (_, input, message) => {
    await writeFile(planPath, input(plan([form])));
    const result = invoke("--json", manifestPath, planPath);
    expect(result.status).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: expect.stringMatching(message), results: [] });
  });

  it("reports a missing input file and rejects oversized manifests", async () => {
    const missing = invoke(manifestPath, join(folder, "missing.json"));
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain("missing.json");

    await writeFile(manifestPath, Buffer.alloc(4 * 1024 * 1024 + 1));
    const large = invoke("--json", manifestPath, planPath);
    expect(large.status).toBe(2);
    expect(JSON.parse(large.stdout)).toMatchObject({ error: expect.stringContaining("input limit"), results: [] });
  });
});
