import { z } from "zod";
import { candidateEnvelopeSchema } from "../domain/schema.ts";

export const PROVIDER_MODEL = "openai/gpt-oss-120b";
export const FREE_PREVIEW_MODEL = "openai/gpt-oss-20b";
export type GroqModel = typeof PROVIDER_MODEL | typeof FREE_PREVIEW_MODEL;

export function configuredGroqModel(value?: string): GroqModel {
  return value === FREE_PREVIEW_MODEL ? FREE_PREVIEW_MODEL : PROVIDER_MODEL;
}
export const PROVIDER_BASE_URL = "https://api.groq.com/openai/v1";
export const MAX_COMPLETION_TOKENS = 3_000;
export const LONG_REQUEST_COMPLETION_TOKENS = 2_000;
export const PROVIDER_TIMEOUT_MS = 20_000;

const usageSchema = z.object({
  prompt_tokens: z.int().nonnegative(),
  completion_tokens: z.int().nonnegative(),
});

const completionSchema = z.object({
  id: z.string().optional(),
  model: z.string().optional(),
  choices: z.array(z.object({
    finish_reason: z.string(),
    message: z.object({
      content: z.string().nullish(),
      refusal: z.string().nullish(),
    }),
  })).min(1),
  usage: usageSchema.nullish(),
});

type SchemaNode = NonNullable<typeof outputSchema.properties>[string];

// Chat Completions strict schemas require every property. Null represents an
// omitted hint on the wire. The three value kinds and text are disjoint.
function requireProperties(schema: SchemaNode): void {
  if (typeof schema === "boolean") return;
  if (schema.properties) {
    schema.required = Object.keys(schema.properties);
    for (const property of Object.values(schema.properties)) requireProperties(property);
  }
  if (Array.isArray(schema.items)) {
    for (const item of schema.items) requireProperties(item);
  } else if (schema.items) {
    requireProperties(schema.items);
  }
  if (schema.oneOf) {
    schema.anyOf = schema.oneOf;
    delete schema.oneOf;
  }
  for (const alternative of schema.anyOf ?? []) requireProperties(alternative);
}

const outputSchema = z.toJSONSchema(candidateEnvelopeSchema, { target: "draft-7", io: "input" });
delete outputSchema.$schema;
outputSchema.properties!.witnesses = {
  type: "array", items: { type: "string" }, maxItems: 0,
};
requireProperties(outputSchema);

type ProviderFailureCode =
  | "PROVIDER_TIMEOUT" | "PROVIDER_UNAVAILABLE" | "PROVIDER_AUTH"
  | "PROVIDER_CREDIT" | "PROVIDER_RATE_LIMIT" | "MODEL_INVALID" | "MODEL_REFUSAL" | "OUTPUT_CAP";

export class ProviderFailure extends Error {
  readonly code: ProviderFailureCode;
  readonly httpStatus?: number;
  readonly diagnostic?: "provider_schema" | "provider_token_limit" | "provider_request";

  constructor(code: ProviderFailureCode, httpStatus?: number, diagnostic?: ProviderFailure["diagnostic"]) {
    super(code);
    this.code = code;
    this.httpStatus = httpStatus;
    this.diagnostic = diagnostic;
    this.name = "ProviderFailure";
  }
}

const providerErrorSchema = z.object({
  error: z.object({ code: z.string().nullish(), message: z.string().optional() }),
});

async function failureForResponse(response: Response) {
  const { status } = response;
  if (status === 400 || status === 413) {
    const problem = providerErrorSchema.safeParse(await response.json().catch(() => null));
    const error = problem.success ? problem.data.error : undefined;
    if (error?.code === "json_validate_failed" || /failed to generate json|schema validation|invalid json schema/i.test(error?.message ?? "")) {
      return new ProviderFailure("MODEL_INVALID", status, "provider_schema");
    }
    if (status === 413 || /token limit|too many tokens|context length/i.test(error?.message ?? "")) {
      return new ProviderFailure("OUTPUT_CAP", status, "provider_token_limit");
    }
    return new ProviderFailure("PROVIDER_UNAVAILABLE", status, "provider_request");
  }
  if (status === 401 || status === 403) return new ProviderFailure("PROVIDER_AUTH", status);
  if (status === 402) return new ProviderFailure("PROVIDER_CREDIT", status);
  if (status === 429) return new ProviderFailure("PROVIDER_RATE_LIMIT", status);
  return new ProviderFailure("PROVIDER_UNAVAILABLE", status);
}

export type ProviderResult = {
  envelope: unknown;
  generationId?: string;
  model: string;
  finishReason: string;
  usage?: { inputTokens: number; outputTokens: number };
};

export async function extractCandidates(
  credential: string,
  prompt: { instructions: string; input: string; sourceCodeUnits?: number },
  clientSignal?: AbortSignal,
  transport = fetch,
  model: GroqModel = PROVIDER_MODEL,
): Promise<ProviderResult> {
  return requestStructuredReview(credential, prompt, { name: "briefready_extraction", schema: outputSchema }, clientSignal, transport, model);
}

export async function requestStructuredReview(
  credential: string,
  prompt: { instructions: string; input: string; sourceCodeUnits?: number },
  format: { name: string; schema: object },
  clientSignal?: AbortSignal,
  transport = fetch,
  model: GroqModel = PROVIDER_MODEL,
): Promise<ProviderResult> {
  const deadline = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
  const signal = clientSignal ? AbortSignal.any([clientSignal, deadline]) : deadline;

  let response: Response;
  let data: unknown;
  try {
    response = await transport(PROVIDER_BASE_URL + "/chat/completions", {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + credential,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: prompt.instructions },
          { role: "user", content: prompt.input },
        ],
        max_completion_tokens: (prompt.sourceCodeUnits ?? 0) > 6_000 ? LONG_REQUEST_COMPLETION_TOKENS : MAX_COMPLETION_TOKENS,
        reasoning_effort: "low",
        response_format: {
          type: "json_schema",
          json_schema: { ...format, strict: true },
        },
      }),
    });
    if (!response.ok) throw await failureForResponse(response);
    data = await response.json();
  } catch (error) {
    if (error instanceof ProviderFailure) throw error;
    if (deadline.aborted) throw new ProviderFailure("PROVIDER_TIMEOUT");
    if (error instanceof SyntaxError) throw new ProviderFailure("MODEL_INVALID");
    throw new ProviderFailure("PROVIDER_UNAVAILABLE");
  }

  const parsed = completionSchema.safeParse(data);
  if (!parsed.success) throw new ProviderFailure("MODEL_INVALID");
  const completion = parsed.data;
  const choice = completion.choices[0];
  if (choice.message.refusal || choice.finish_reason === "content_filter") {
    throw new ProviderFailure("MODEL_REFUSAL");
  }
  if (choice.finish_reason === "length") throw new ProviderFailure("OUTPUT_CAP");
  if (choice.finish_reason !== "stop" || !choice.message.content) {
    throw new ProviderFailure("MODEL_INVALID");
  }

  let envelope: unknown;
  try {
    envelope = JSON.parse(choice.message.content) as unknown;
  } catch {
    throw new ProviderFailure("MODEL_INVALID");
  }
  const usage = completion.usage
    ? { inputTokens: completion.usage.prompt_tokens, outputTokens: completion.usage.completion_tokens }
    : undefined;
  return {
    envelope,
    generationId: completion.id,
    model: completion.model ?? model,
    finishReason: choice.finish_reason,
    usage,
  };
}
