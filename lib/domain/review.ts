import { z } from "zod";
import { moneyValueSchema } from "./money.ts";
import { candidateSchema, decisionKeySchema, profileSchema, sourceSchema, MAX_CANDIDATES, MAX_SOURCE_LENGTH } from "./schema.ts";

const evidenceSchema = z.strictObject({
  source: z.literal("original"),
  start: z.int().min(0).max(MAX_SOURCE_LENGTH - 1),
  end: z.int().min(1).max(MAX_SOURCE_LENGTH),
  quote: z.string().min(1).max(1_000),
});
const statusSchema = z.enum(["Confirmed", "Unclear", "Missing"]);
const provenanceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("machine_source"), spans: z.array(evidenceSchema).min(1).max(3) }),
  z.strictObject({ kind: z.literal("rule_source"), spans: z.array(evidenceSchema).min(1).max(3) }),
  z.strictObject({ kind: z.literal("user_source"), spans: z.array(evidenceSchema).min(1).max(3), acknowledged: z.literal(true) }),
  z.strictObject({ kind: z.literal("client_attested"), answer: z.string().min(1).max(1_000), attested: z.literal(true),
    supersedes: z.array(z.string()).max(MAX_CANDIDATES + 30), settlesDecision: z.boolean(),
    followUp: z.strictObject({ documentId: z.string().uuid(), start: z.int().nonnegative(), end: z.int().positive(), quote: z.string().min(1).max(1_000) }).optional() }),
  z.strictObject({ kind: z.literal("user_draft"), note: z.string().min(1).max(1_000) }),
  z.strictObject({ kind: z.literal("none") }),
]);
const findingSchema = z.strictObject({
  id: z.string().min(1).max(128),
  key: decisionKeySchema,
  category: candidateSchema.shape.category,
  context: candidateSchema.shape.contextHint,
  value: z.string().min(1).max(1_000),
  typedValue: candidateSchema.shape.valueHint.or(moneyValueSchema).optional(),
  modality: candidateSchema.shape.modalityHint,
  owner: candidateSchema.shape.ownerHint,
  status: statusSchema,
  provenance: provenanceSchema,
  reason: z.string().min(1).max(300),
  reviewState: z.enum(["needs_review", "reviewed"]),
});

const decisionSchema = z.strictObject({
  id: z.string().min(1).max(128),
  key: decisionKeySchema,
  context: candidateSchema.shape.contextHint,
  label: z.string().min(1).max(100),
  applicability: z.enum(["applicable", "needs_review", "not_applicable"]),
  status: statusSchema,
  weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  findingIds: z.array(z.string().min(1).max(128)).max(MAX_CANDIDATES + 30),
  reason: z.string().min(1).max(300),
});

const questionSchema = z.strictObject({
  id: z.string().min(1).max(128),
  text: z.string().min(1).max(300),
  covers: z.array(z.string().min(1).max(128)).max(3),
  origin: z.enum(["template", "custom"]),
  coverageVerified: z.boolean(),
});

const witnessSchema = z.strictObject({
  decisionId: z.string().min(1).max(128),
  possibilityA: z.string().min(1).max(300),
  possibilityB: z.string().min(1).max(300),
  differingChoice: z.string().min(1).max(200),
  consequence: z.string().min(1).max(300),
  context: evidenceSchema,
  impact: z.strictObject({
    question: z.string().min(1).max(300),
    first: z.string().min(1).max(300),
    second: z.string().min(1).max(300),
  }).optional(),
});

export const reviewSchema = z.strictObject({
  id: z.string().uuid(),
  source: sourceSchema,
  profile: profileSchema,
  mode: z.enum(["full", "basic"]),
  findings: z.array(findingSchema).max(MAX_CANDIDATES + 30),
  decisions: z.array(decisionSchema).max(16),
  questions: z.array(questionSchema).max(20),
  witnesses: z.array(witnessSchema).max(8),
  witnessSeeds: z.tuple([]),
  followUps: z.array(z.strictObject({ id: z.string().uuid(), source: sourceSchema })).max(8).optional(),
  warnings: z.array(z.string().max(300)).max(5),
  meta: z.strictObject({
    analysisStatus: z.enum(["complete", "partial", "degraded"]),
    ruleVersion: z.string().min(1).max(64),
  }),
}).superRefine((review, context) => {
  if ((review.mode === "basic") !== (review.meta.analysisStatus === "degraded")) {
    context.addIssue({ code: "custom", path: ["meta"], message: "Review mode and analysis status disagree." });
  }
  const ids = new Set<string>();
  const documents = new Map(review.followUps?.map(({ id, source }) => [id, source]));
  if (documents.size !== (review.followUps?.length ?? 0)) context.addIssue({ code: "custom", path: ["followUps"], message: "Duplicate follow-up document." });
  for (const [index, row] of review.findings.entries()) {
    if (ids.has(row.id)) context.addIssue({ code: "custom", path: ["findings", index], message: "Duplicate finding." });
    ids.add(row.id);
    const spans = "spans" in row.provenance ? row.provenance.spans : [];
    const exact = spans.length > 0 && spans.every(({ start, end, quote }) =>
      start < end && end <= review.source.length && quote.trim().length > 0 && review.source.slice(start, end) === quote);
    const attested = row.provenance.kind === "client_attested" && row.provenance.answer === row.value;
    if (row.provenance.kind === "client_attested" && row.provenance.followUp) {
      const { documentId, start, end, quote } = row.provenance.followUp;
      const source = documents.get(documentId);
      if (!source || start >= end || end > source.length || quote !== row.value || source.slice(start, end) !== quote) {
        context.addIssue({ code: "custom", path: ["findings", index], message: "The follow-up quote is not anchored to its own document." });
      }
    }
    if ((spans.length > 0 && !exact)
      || (row.status === "Missing" && row.provenance.kind !== "none")
      || (row.status === "Confirmed" && (row.modality === "uncertain"
        || (!attested && (!exact || spans[0].quote !== row.value))
        || (review.mode === "basic" && row.provenance.kind === "machine_source")))) {
      context.addIssue({ code: "custom", path: ["findings", index], message: "The finding has invalid evidence." });
    }
  }
  for (const [index, witness] of review.witnesses.entries()) {
    const { start, end, quote } = witness.context;
    if (start >= end || review.source.slice(start, end) !== quote || witness.possibilityA === witness.possibilityB
      || !review.decisions.some(({ id, status, weight, applicability }) => id === witness.decisionId
        && status !== "Confirmed" && (weight === 3 || witness.impact) && applicability === "applicable")) {
      context.addIssue({ code: "custom", path: ["witnesses", index], message: "The witness lacks an open decision or exact context." });
    }
  }
});

const wireReviewSchema = reviewSchema.refine(({ findings, questions, followUps }) => !followUps?.length && findings.length <= MAX_CANDIDATES && findings.every(({ provenance, reviewState }) =>
  reviewState === "needs_review" && (provenance.kind === "machine_source" || provenance.kind === "rule_source" || provenance.kind === "none"))
  && questions.every(({ origin, covers, coverageVerified }) => origin === "template" && covers.length > 0 && coverageVerified),
  "Server reviews may only contain machine findings and verified template questions.");

export const reviewResponseSchema = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true),
    review: wireReviewSchema,
    meta: z.strictObject({
      ruleVersion: z.string().min(1).max(64),
      reasonCode: z.string().min(1).max(64).optional(),
    }),
  }),
  z.strictObject({
    ok: z.literal(false),
    error: z.strictObject({
      code: z.string().min(1).max(64),
      message: z.string().min(1).max(300),
      retryable: z.boolean(),
    }),
  }),
]);

export type Finding = z.infer<typeof findingSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Witness = z.infer<typeof witnessSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;
