import { z } from "zod";

export const MAX_SOURCE_LENGTH = 8_000;
export const RELEASE_RULE_VERSION = "p1-2";
export const HYBRID_RULE_VERSION = "hybrid-2.3";
export const BASIC_RULE_VERSION = "basic-3.2";

export const sourceSchema = z.string()
  .refine((source) => source.length <= MAX_SOURCE_LENGTH, "Keep the request to 8,000 characters or fewer.")
  .refine((source) => source.trim().length > 0, "Enter a client request to preview.");

export const requestedProfileSchema = z.enum(["auto", "website", "simple_app"]);
export const profileSchema = z.enum(["website", "simple_app", "general"]);

export const reviewRequestSchema = z.strictObject({
  request: sourceSchema,
  profile: requestedProfileSchema,
});

export const decisionKeySchema = z.enum([
  "goal", "scope.pages_or_screens", "scope.features", "deadline", "acceptance",
  "client.content", "design.direction", "feature.form_destination", "feature.auth_roles",
  "constraints.platform", "constraints.budget",
]);

const categorySchema = z.enum([
  "goal", "deliverable", "feature", "constraint", "deadline", "responsibility", "content",
  "acceptance", "exclusion", "preference",
]);

const nullableHint = <T extends z.ZodType>(schema: T) => schema.nullable().transform((value) => value ?? undefined).optional();

const quoteSchema = z.string().min(1).max(1_000).refine((value) => value.trim().length > 0);

export const evidenceRefSchema = z.strictObject({
  segmentId: z.string().regex(/^s[1-9][0-9]{0,3}$/),
  quote: quoteSchema,
  occurrenceIndex: nullableHint(z.int().min(0).max(MAX_SOURCE_LENGTH - 1)),
});

const contextSchema = z.strictObject({
  milestone: z.enum(["unspecified", "draft", "review", "delivery", "launch"]),
  subject: nullableHint(z.string().min(1).max(160)),
});

const typedValueSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("text"), literal: quoteSchema }),
  z.strictObject({ kind: z.literal("count"), count: z.int().min(1).max(1_000), unit: z.enum(["pages", "screens"]) }),
  z.strictObject({ kind: z.literal("calendar_date"), day: z.int().min(1).max(31), month: z.int().min(1).max(12), year: nullableHint(z.int().min(1).max(9999)) }),
  z.strictObject({ kind: z.literal("flexible_timing"), literal: quoteSchema }),
]);

export const candidateSchema = z.strictObject({
  key: decisionKeySchema,
  category: categorySchema,
  refs: z.array(evidenceRefSchema).min(1).max(3),
  contextHint: contextSchema,
  valueHint: typedValueSchema,
  ownerHint: z.enum(["builder", "client", "unspecified", "not_applicable"]),
  modalityHint: z.enum(["required", "optional", "excluded", "uncertain", "stated"]),
  uncertainty: z.enum(["explicit", "ambiguous", "conditional", "conflicting"]),
});

export const decisionCategories: Record<z.infer<typeof decisionKeySchema>, z.infer<typeof categorySchema>> = {
  goal: "goal", "scope.pages_or_screens": "deliverable", "scope.features": "feature",
  deadline: "deadline", acceptance: "acceptance", "client.content": "content", "design.direction": "preference",
  "feature.form_destination": "responsibility", "feature.auth_roles": "feature",
  "constraints.platform": "constraint", "constraints.budget": "constraint",
};

export const MAX_CANDIDATES = 30;
export const MAX_WITNESS_SEEDS = 6;

const witnessSeedSchema = z.strictObject({
  key: decisionKeySchema,
  contextHint: contextSchema,
  possibilityA: z.string().min(1).max(300),
  possibilityB: z.string().min(1).max(300),
  differingChoice: z.string().min(1).max(200),
  consequence: z.string().min(1).max(300),
});

export const candidateEnvelopeSchema = z.strictObject({
  candidates: z.array(candidateSchema).max(MAX_CANDIDATES),
  witnesses: z.array(witnessSeedSchema).max(MAX_WITNESS_SEEDS),
  incomplete: z.boolean(),
});

export type RequestedProfile = z.infer<typeof requestedProfileSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type DecisionKey = z.infer<typeof decisionKeySchema>;
export type Candidate = z.infer<typeof candidateSchema>;
export type EvidenceRef = z.infer<typeof evidenceRefSchema>;
