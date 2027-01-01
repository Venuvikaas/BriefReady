import { z } from "zod";
import { candidateSchema, decisionKeySchema, profileSchema, sourceSchema, MAX_CANDIDATES, MAX_SOURCE_LENGTH } from "./schema";

const evidenceSchema = z.strictObject({
  source: z.literal("original"),
  start: z.int().min(0).max(MAX_SOURCE_LENGTH - 1),
  end: z.int().min(1).max(MAX_SOURCE_LENGTH),
  quote: z.string().min(1).max(1_000),
});
const statusSchema = z.enum(["Confirmed", "Unclear", "Missing"]);
const provenanceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("machine_source"), spans: z.array(evidenceSchema).min(1).max(3) }),
  z.strictObject({ kind: z.literal("none") }),
]);
const findingSchema = z.strictObject({
  id: z.string().min(1).max(128),
  key: decisionKeySchema,
  category: candidateSchema.shape.category,
  context: candidateSchema.shape.contextHint,
  value: z.string().min(1).max(1_000),
  typedValue: candidateSchema.shape.valueHint.optional(),
  modality: candidateSchema.shape.modalityHint,
  owner: candidateSchema.shape.ownerHint,
  status: statusSchema,
  provenance: provenanceSchema,
  reason: z.string().min(1).max(300),
  reviewState: z.literal("needs_review"),
});

const decisionSchema = z.strictObject({
  id: z.string().min(1).max(128),
  key: decisionKeySchema,
  context: candidateSchema.shape.contextHint,
  label: z.string().min(1).max(100),
  applicability: z.enum(["applicable", "needs_review", "not_applicable"]),
  status: statusSchema,
  weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  findingIds: z.array(z.string().min(1).max(128)).max(MAX_CANDIDATES),
  reason: z.string().min(1).max(300),
});

const questionSchema = z.strictObject({
  id: z.string().min(1).max(128),
  text: z.string().min(1).max(300),
  covers: z.array(z.string().min(1).max(128)).min(1).max(3),
  origin: z.literal("template"),
  coverageVerified: z.literal(true),
});

export const reviewSchema = z.strictObject({
  id: z.string().uuid(),
  source: sourceSchema,
  profile: profileSchema,
  mode: z.enum(["full", "basic"]),
  findings: z.array(findingSchema).max(MAX_CANDIDATES),
  decisions: z.array(decisionSchema).max(16),
  questions: z.array(questionSchema).max(16),
  witnesses: z.tuple([]),
  witnessSeeds: z.tuple([]),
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
  for (const [index, row] of review.findings.entries()) {
    if (ids.has(row.id)) context.addIssue({ code: "custom", path: ["findings", index], message: "Duplicate finding." });
    ids.add(row.id);
    const spans = row.provenance.kind === "machine_source" ? row.provenance.spans : [];
    const exact = spans.length > 0 && spans.every(({ start, end, quote }) =>
      start < end && end <= review.source.length && review.source.slice(start, end) === quote);
    if ((spans.length > 0 && !exact)
      || (row.status === "Confirmed" && (review.mode === "basic" || !exact || spans[0].quote !== row.value))) {
      context.addIssue({ code: "custom", path: ["findings", index], message: "The finding has invalid evidence." });
    }
  }
});

export const reviewResponseSchema = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true),
    review: reviewSchema,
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
export type Review = z.infer<typeof reviewSchema>;
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;
