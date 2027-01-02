import { z } from "zod";
import { criterionTextSchema, currentCriteria } from "./acceptance.ts";
import { moneyValueSchema } from "./money.ts";
import { findingSubjects, scopeApproval } from "./scope-approval.ts";
import { extractSourceFindings } from "./source-claims.ts";
import { featureObjects, mentionedTaskSubjects, taskSubjects, type TaskSubject } from "./scope-terms.ts";
import { reviewSchema, type Finding } from "./review.ts";
import { projectReview, type ReviewSession } from "./review-session.ts";
import { candidateSchema, decisionKeySchema, sourceSchema } from "./schema.ts";

const subjectSchema = z.enum(taskSubjects);
const requirementIdSchema = z.string().regex(/^req-[a-z0-9-]+-[a-f0-9]{20}$/).max(100);
const criterionIdSchema = z.string().regex(/^ac-[a-f0-9]{20}$/);
export const revisionSchema = z.string().regex(/^scope-v1-[a-f0-9]{64}$/);
const documentId = z.union([z.literal("original"), z.string().uuid()]);
const spanSchema = z.strictObject({
  documentId, start: z.int().nonnegative().max(7_999), end: z.int().min(1).max(8_000), quote: z.string().min(1).max(1_000),
});
const evidenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("source"), origin: z.enum(["rule_source", "user_source", "machine_source"]), spans: z.array(spanSchema).min(1).max(3) }),
  z.strictObject({ kind: z.literal("attested"), answer: z.string().min(1).max(1_000), span: spanSchema.optional() }),
  z.strictObject({ kind: z.literal("pending"), note: z.string().min(1).max(300) }),
]);

const requirementSchema = z.strictObject({
  id: requirementIdSchema,
  decisionKey: decisionKeySchema,
  context: candidateSchema.shape.contextHint,
  subjects: z.array(subjectSchema).max(taskSubjects.length),
  statement: z.string().min(1).max(1_000),
  state: z.enum(["required", "optional", "excluded", "unresolved", "stated"]),
  owner: z.enum(["builder", "client", "unspecified", "not_applicable"]),
  approval: z.enum(["unreviewed", "reviewed", "attested"]),
  evidence: evidenceSchema,
  reason: z.string().min(1).max(300),
  verifiableSubjects: z.array(subjectSchema).max(taskSubjects.length),
  excludedSubjects: z.array(subjectSchema).max(taskSubjects.length),
  acceptanceCriterionIds: z.array(criterionIdSchema).max(120),
  typedValue: candidateSchema.shape.valueHint.or(moneyValueSchema).optional(),
});
const criterionSchema = criterionTextSchema.extend({
  id: criterionIdSchema,
  requirementIds: z.array(requirementIdSchema).min(1).max(3),
  status: z.literal("approved_specification"),
});

const manifestBodySchema = z.strictObject({
  schemaVersion: z.literal(1),
  documents: z.array(z.strictObject({ id: documentId, source: sourceSchema })).min(1).max(9),
  requirements: z.array(requirementSchema).max(90),
  acceptanceCriteria: z.array(criterionSchema).max(120),
  openDecisions: z.array(z.strictObject({
    id: z.string().min(1).max(128), key: decisionKeySchema, label: z.string().min(1).max(100),
    status: z.enum(["Missing", "Unclear"]), reason: z.string().min(1).max(300),
  })).max(16),
});

const unique = (values: readonly string[]) => new Set(values).size === values.length;

export const scopeManifestSchema = manifestBodySchema.extend({ revisionId: revisionSchema }).superRefine((manifest, context) => {
  const documents = new Map(manifest.documents.map(({ id, source }) => [id, source]));
  const requirements = new Map(manifest.requirements.map((requirement) => [requirement.id, requirement]));
  const criteria = new Map(manifest.acceptanceCriteria.map((criterion) => [criterion.id, criterion]));
  const exact = (span: z.infer<typeof spanSchema>) => {
    const source = documents.get(span.documentId);
    return source !== undefined && span.start < span.end && span.end <= source.length && source.slice(span.start, span.end) === span.quote;
  };
  function issue(path: (string | number)[], message: string) {
    context.addIssue({ code: "custom", path, message });
  }
  if (!documents.has("original") || documents.size !== manifest.documents.length) issue(["documents"], "Use unique source documents with an original request.");
  if (requirements.size !== manifest.requirements.length) issue(["requirements"], "Requirement IDs must be unique.");
  if (criteria.size !== manifest.acceptanceCriteria.length) issue(["acceptanceCriteria"], "Criterion IDs must be unique.");
  if (!unique(manifest.openDecisions.map(({ id }) => id))) issue(["openDecisions"], "Decision IDs must be unique.");
  manifest.requirements.forEach((row, index) => {
    const { evidence, approval, state, statement } = row;
    const trusted = evidence.kind === "source" && evidence.origin !== "machine_source" || evidence.kind === "attested";
    const shape = evidence.kind === "source" ? evidence.spans.every(exact) && evidence.spans[0].quote === statement
      : evidence.kind === "attested" ? evidence.answer === statement && (!evidence.span || exact(evidence.span) && evidence.span.quote === statement)
        : state === "unresolved";
    if (!shape || (approval !== "unreviewed" && (!trusted || state === "unresolved"))
      || ((approval === "attested") !== (evidence.kind === "attested" && state !== "unresolved"))) {
      issue(["requirements", index, "evidence"], "Approval and evidence must agree with the original wording.");
    }
    if (!unique(row.subjects) || !unique(row.verifiableSubjects) || row.verifiableSubjects.some((subject) => !row.subjects.includes(subject))
      || (row.verifiableSubjects.length && (row.state !== "required" || row.owner !== "builder" || row.approval === "unreviewed"))) {
      issue(["requirements", index, "verifiableSubjects"], "Verifiable work requires approved builder scope.");
    }
    if (!unique(row.excludedSubjects) || row.excludedSubjects.some((subject) => !row.subjects.includes(subject))
      || (row.excludedSubjects.length && (!trusted || !["excluded", "unresolved"].includes(row.state)))) {
      issue(["requirements", index, "excludedSubjects"], "An exclusion needs grounded source or an attested change.");
    }
    if (!unique(row.acceptanceCriterionIds) || row.acceptanceCriterionIds.some((id) => !criteria.get(id)?.requirementIds.includes(row.id))) {
      issue(["requirements", index, "acceptanceCriterionIds"], "Acceptance references must match an approved specification.");
    }
  });
  manifest.acceptanceCriteria.forEach(({ id, requirementIds }, index) => {
    if (!unique(requirementIds) || requirementIds.some((requirementId) => {
      const row = requirements.get(requirementId);
      return !row || row.approval === "unreviewed" || !row.acceptanceCriterionIds.includes(id);
    })) issue(["acceptanceCriteria", index], "An approved specification needs approved, linked requirements.");
  });
});

export type ScopeManifest = z.infer<typeof scopeManifestSchema>;
export type ManifestRequirement = z.infer<typeof requirementSchema>;
type ManifestBody = z.infer<typeof manifestBodySchema>;
type Evidence = z.infer<typeof evidenceSchema>;

export function canonicalJson(data: unknown): string {
  return JSON.stringify(data, (_, value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
  });
}

async function digest(data: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(data)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function revision(body: ManifestBody) {
  return "scope-v1-" + await digest(body);
}

export async function matchesManifestRevision(manifest: ScopeManifest) {
  const { revisionId, ...body } = manifest;
  return revisionId === await revision(body);
}

function manifestEvidence(finding: Finding): Evidence {
  const { provenance } = finding;
  if ("spans" in provenance) {
    return { kind: "source", origin: provenance.kind,
      spans: provenance.spans.map(({ start, end, quote }) => ({ documentId: "original", start, end, quote })) };
  }
  if (provenance.kind === "client_attested") return { kind: "attested", answer: provenance.answer, span: provenance.followUp };
  return { kind: "pending", note: finding.reason };
}

function sourceProvesTask(finding: Finding, subject: TaskSubject, verified: Finding[]) {
  if (finding.key !== "scope.features" || !featureObjects(finding.value).includes(subject)) return false;
  if (finding.provenance.kind === "client_attested") {
    return extractSourceFindings(finding.value).findings.some((row) => row.status === "Confirmed" && row.key === finding.key
      && row.modality === "required" && row.owner === "builder" && row.context.subject === subject);
  }
  const { provenance } = finding;
  if (!("spans" in provenance)) return false;
  return verified.some((row) => row.status === "Confirmed" && row.key === finding.key
    && row.modality === "required" && row.owner === "builder" && row.context.subject === subject
    && "spans" in row.provenance && row.provenance.spans.some((span) =>
      provenance.spans.some((chosen) => chosen.start <= span.start && chosen.end >= span.end)));
}

function exclusionsFromHistory(session: ReviewSession, findings: Finding[]) {
  const known = [...findings, ...session.history.map(({ finding }) => finding)];
  const retained = new Set<TaskSubject>();
  return [...session.history].reverse().flatMap(({ finding }) => {
    if (finding.key !== "scope.features" || finding.status !== "Confirmed" || finding.modality !== "excluded") return [];
    const subjects = findingSubjects(finding);
    const relevant = subjects.length ? subjects : mentionedTaskSubjects(finding.value);
    const remaining = relevant.filter((subject) => !retained.has(subject) && !known.some((row) => row.status === "Confirmed"
      && row.modality === "required" && row.provenance.kind === "client_attested" && row.provenance.supersedes.includes(finding.id)
      && findingSubjects(row).includes(subject)));
    for (const subject of remaining) retained.add(subject);
    return remaining.length ? [finding] : [];
  });
}

function exclusionSubjects(finding: Finding, subjects: TaskSubject[]) {
  if (finding.key !== "scope.features" || ["machine_source", "user_draft", "none"].includes(finding.provenance.kind)) return [];
  if (finding.status === "Confirmed" && finding.modality === "excluded") return subjects;
  if (finding.provenance.kind !== "rule_source" || finding.status !== "Unclear") return [];
  const explicit = extractSourceFindings(finding.value).findings.flatMap((row) => row.status === "Confirmed" && row.modality === "excluded"
    ? findingSubjects(row) : []);
  return subjects.filter((subject) => explicit.includes(subject));
}

export async function compileScopeManifest(session: ReviewSession): Promise<ScopeManifest> {
  const review = reviewSchema.parse(projectReview(session));
  const documents = [{ id: "original", source: review.source }, ...[...(review.followUps ?? [])].sort((a, b) => a.id.localeCompare(b.id))];
  const sourceRules = extractSourceFindings(review.source).findings;
  const activeIds = new Set(review.findings.map(({ id }) => id));
  const all = [...review.findings, ...exclusionsFromHistory(session, review.findings)];
  const entries = await Promise.all(all.map(async (finding) => {
    const evidence = manifestEvidence(finding);
    const approval = scopeApproval(finding, session.scopeApprovals);
    const state = finding.status !== "Confirmed" ? "unresolved" as const
      : finding.modality === "uncertain" ? "unresolved" as const : finding.modality;
    const subjects = findingSubjects(finding);
    const safetySubjects = finding.key === "scope.features" && (state === "excluded" || state === "unresolved" || state === "optional")
      && !subjects.length ? mentionedTaskSubjects(finding.value) : subjects;
    const label = safetySubjects[0] ?? finding.key.replace(/[._]/g, "-");
    const identity = await digest([finding.key, finding.context, safetySubjects, finding.value, state, finding.owner, evidence]);
    const verifiableSubjects = state === "required" && finding.owner === "builder" && approval !== "unreviewed"
      ? safetySubjects.filter((subject) => sourceProvesTask(finding, subject, sourceRules)) : [];
    const row: ManifestRequirement = {
      id: "req-" + label + "-" + identity.slice(0, 20), decisionKey: finding.key, context: finding.context, subjects: safetySubjects,
      statement: finding.value, state, owner: finding.owner, approval, evidence, verifiableSubjects, reason: finding.reason,
      excludedSubjects: exclusionSubjects(finding, safetySubjects), acceptanceCriterionIds: [],
      typedValue: finding.typedValue,
    };
    return { row, findingId: finding.id };
  }));
  const requirements = new Map<string, ManifestRequirement>();
  const idByFinding = new Map<string, string>();
  for (const { row, findingId } of entries) {
    if (!requirements.has(row.id) || row.approval !== "unreviewed") requirements.set(row.id, row);
    if (activeIds.has(findingId)) idByFinding.set(findingId, row.id);
  }
  const approved = currentCriteria(review.findings, session.scopeApprovals, session.criterionEdits).filter(({ status }) => status === "approved");
  const acceptanceCriteria = await Promise.all(approved.map(async (entry) => {
    const requirementIds = [...new Set([entry.findingId, ...entry.dependencyIds].map((id) => idByFinding.get(id)!))];
    const id = "ac-" + (await digest([entry.template, requirementIds, entry.text])).slice(0, 20);
    return { id, requirementIds, status: "approved_specification" as const, ...entry.text };
  }));
  const criteria = [...new Map(acceptanceCriteria.map((item) => [item.id, item])).values()].sort((a, b) => a.id.localeCompare(b.id));
  for (const criterion of criteria) for (const id of criterion.requirementIds) requirements.get(id)!.acceptanceCriterionIds.push(criterion.id);
  const openDecisions = review.decisions.flatMap(({ id, key, label, reason, status, applicability }) =>
    status !== "Confirmed" && applicability !== "not_applicable" ? [{ id, key, label, reason, status }] : []).sort((a, b) => a.id.localeCompare(b.id));
  const body: ManifestBody = { schemaVersion: 1, documents, requirements: [...requirements.values()].sort((a, b) => a.id.localeCompare(b.id)),
    acceptanceCriteria: criteria, openDecisions };
  return scopeManifestSchema.parse({ ...body, revisionId: await revision(body) });
}

export const agentScopeInstructions = [
  "Use the supplied scope manifest revision and name the supporting requirement IDs for every task.",
  "Use one operation and one subject per task. Keep the description to the operation and subject.",
  "Work only from tasks marked Authorized by the structured plan gate.",
  "Stop and ask about optional, unreviewed, excluded, conflicting or unsupported work before changing scope.",
  "When the revision changes, update the plan and validate it again against the current manifest.",
  "Acceptance criteria are approved test specifications. Record execution evidence separately.",
].join("\n");

export function formatAcceptanceChecklist(manifest: ScopeManifest) {
  return ["BriefReady approved acceptance specifications", "Revision " + manifest.revisionId, "Record actual test results separately.", "",
    ...manifest.acceptanceCriteria.flatMap(({ id, requirementIds, given, when, then }) => [
      "[ ] " + id + " · " + requirementIds.join(", "), "    Given " + given, "    When " + when, "    Then " + then, "",
    ])].join("\n");
}
