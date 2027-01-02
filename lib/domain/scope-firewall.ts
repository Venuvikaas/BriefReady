import { z } from "zod";
import { matchesManifestRevision, revisionSchema, scopeManifestSchema, type ManifestRequirement, type ScopeManifest } from "./scope-manifest.ts";
import { featureObjects, isTaskSubject, mentionedTaskSubjects, readTaskDescription, type TaskSubject } from "./scope-terms.ts";

const taskSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i),
  description: z.string().trim().min(3).max(280),
  subject: z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/).max(64),
  operation: z.enum(["implement", "remove", "verify"]),
  requirementIds: z.array(z.string().regex(/^req-[a-z0-9-]+-[a-f0-9]{20}$/).max(100)).max(12),
}).refine(({ requirementIds }) => new Set(requirementIds).size === requirementIds.length, "A task cannot repeat a requirement ID.");
export const taskPlanSchema = z.strictObject({
  schemaVersion: z.literal(1),
  manifestRevision: revisionSchema,
  tasks: z.array(taskSchema).min(1).max(40),
}).refine(({ tasks }) => new Set(tasks.map(({ id }) => id.toLowerCase())).size === tasks.length, "Task IDs must be unique.");
export type TaskPlan = z.infer<typeof taskPlanSchema>;
export type ProposedTask = TaskPlan["tasks"][number];

export const MAX_PLAN_LENGTH = 48_000;
export function parseTaskPlan(input: string): { error: string } | { plan: TaskPlan } {
  if (input.length > MAX_PLAN_LENGTH) return { error: "Keep the plan to 48,000 characters or fewer." } as const;
  let body: unknown;
  try {
    body = JSON.parse(input);
  } catch {
    return { error: "Paste a valid JSON task plan." } as const;
  }
  const parsed = taskPlanSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: (issue.path.length ? issue.path.join(".") + " · " : "") + issue.message } as const;
  }
  return { plan: parsed.data } as const;
}

type Status = "Authorized" | "Blocked" | "Needs approval" | "Unsupported" | "Invalid";
type Result = {
  task: ProposedTask;
  status: Status;
  reason: string;
  next: string;
  evidence: ManifestRequirement[];
  decision?: ScopeManifest["openDecisions"][number];
};

function underExclusion(row: ManifestRequirement, subject: TaskSubject) {
  return row.excludedSubjects.includes(subject)
    || row.excludedSubjects.includes("online-booking") && (["booking-form", "instant-booking", "reservation-approval"] as const).some((item) => item === subject);
}

function validateTask(manifest: ScopeManifest, task: ProposedTask): Result {
  const { description, subject, requirementIds, operation } = task;
  const seen = new Set(mentionedTaskSubjects(description));
  if (isTaskSubject(subject)) seen.add(subject);
  const blocked = manifest.requirements.filter((row) => [...seen].some((item) => underExclusion(row, item)));
  const intent = readTaskDescription(description);
  const result = (status: Status, reason: string, next: string, evidence: ManifestRequirement[] = [], decision?: Result["decision"]): Result =>
    ({ task, status, reason, next, evidence, decision });
  if (blocked.length && operation !== "remove" && !(operation === "verify" && intent?.expectAbsent && intent.subject === subject)) {
    return result("Blocked", "The task touches an explicit exclusion.", "Remove the excluded work or record an approved client scope change.", blocked);
  }

  const ids = new Map(manifest.requirements.map((row) => [row.id, row]));
  const claimed = requirementIds.flatMap((id) => ids.has(id) ? [ids.get(id)!] : []);
  if (claimed.length !== requirementIds.length) {
    return result("Invalid", "A claimed requirement ID is missing from this revision.", "Copy the current IDs from the scope manifest.", claimed);
  }
  if (!isTaskSubject(subject)) return result("Unsupported", "The subject is outside this validator’s supported vocabulary.",
    "Ask the client to confirm the work and review it manually.", claimed);
  const related = manifest.requirements.filter((row) => row.subjects.includes(subject));
  const open = manifest.openDecisions.find(({ key }) => key === "scope.features");
  if (claimed.some((row) => !row.subjects.includes(subject))) {
    return result("Invalid", "A claimed requirement concerns a different subject.", "Use IDs that describe this exact task.", claimed);
  }
  if (!intent || intent.subject !== subject || intent.operation !== operation) {
    return result("Needs approval", "The description does not establish one matching action and subject.",
      "Split compound work and use a direct description such as “Build contact form”.", related, open);
  }
  if (!related.length) {
    return open ? result("Needs approval", "The client has not settled whether this work belongs in scope.", "Record the client’s decision before adding the task.", [], open)
      : result("Unsupported", "The current manifest provides no requirement for this work.", "Add an explicitly approved requirement before proceeding.");
  }
  if (related.some(({ state }) => state === "unresolved")
      || (operation === "implement" && related.some(({ state, owner }) => state === "required" && owner === "client"))) {
    return result("Needs approval", "The subject has unresolved scope or a client-owned dependency.", "Confirm the scope or owner before assigning builder work.", related, open);
  }
  const approved = claimed.filter(({ approval }) => approval !== "unreviewed");
  if (!claimed.length) return result("Needs approval", "The task has no claimed requirement.", "Reference an approved requirement for this exact action.", related, open);
  if (operation === "implement") {
    const work = approved.filter((row) => row.state === "required" && row.owner === "builder"
      && row.verifiableSubjects.includes(subject) && featureObjects(row.statement).includes(subject)
      && (subject !== "payments" || /\b(?:stripe|paypal)\b/i.exec(row.statement)?.[0].toLowerCase() === intent.vendor));
    if (work.length && approved.length === claimed.length && work.length === claimed.length) {
      return result("Authorized", "The task matches reviewed, required builder scope.", "Keep the requirement IDs with this task.", work);
    }
  }
  if (operation === "verify") {
    const work = approved.filter((row) => (intent.expectAbsent ? row.state === "excluded" : row.state === "required")
      && row.acceptanceCriterionIds.length > 0);
    if (work.length && work.length === claimed.length) return result("Authorized", "The task implements an approved test specification.",
      "Record actual test results separately.", work);
  }
  if (operation === "remove") {
    const required = related.filter((row) => row.state === "required");
    if (required.length) return result("Blocked", "The proposed removal conflicts with required scope.",
      "Record an approved client scope change first.", required);
    const removal = approved.filter((row) => row.state === "excluded" && /^(?:actually,?\s+)?(?:please\s+)?(?:remove|disable|omit)\b/i.test(row.statement));
    if (removal.length && removal.length === claimed.length) return result("Authorized", "The approved wording explicitly requests removal.",
      "Keep the removal scoped to this requirement.", removal);
  }
  return result("Needs approval", "The cited scope does not authorize the proposed action for this builder.",
    "Review the requirement, obligation, owner and any needed specification with the client.", related, open);
}

export async function validateTaskPlan(current: unknown, proposed: unknown): Promise<{ error?: string; stale?: boolean; results: Result[] }> {
  const manifest = scopeManifestSchema.safeParse(current);
  if (!manifest.success || !await matchesManifestRevision(manifest.data)) {
    return { error: "The current manifest is invalid or its revision does not match its contents.", results: [] };
  }
  const plan = taskPlanSchema.safeParse(proposed);
  if (!plan.success) return { error: plan.error.issues[0].message, results: [] };
  if (manifest.data.revisionId !== plan.data.manifestRevision) {
    const reason = "The proposed plan refers to a different scope revision.";
    return { stale: true, error: reason, results: plan.data.tasks.map((task) => ({
      task, status: "Invalid", reason, next: "Update the revision and revalidate the plan against the current manifest.", evidence: [],
    })) };
  }
  return { results: plan.data.tasks.map((task) => validateTask(manifest.data, task)) };
}
