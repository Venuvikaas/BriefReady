import { MAX_SOURCE_LENGTH, reviewRequestSchema } from "../domain/schema.ts";
import type { ReviewResponse } from "../domain/review.ts";
import type { extractCandidates, GroqModel } from "./provider.ts";
import { reviewRequest } from "./review-service.ts";

const MAX_REQUEST_BYTES = 64 * 1_024;

class BodyLimitError extends Error {}

async function readBody(body: ReadableStream<Uint8Array> | null) {
  if (!body) throw new SyntaxError("Missing body");
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let json = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > MAX_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new BodyLimitError();
      }
      json += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(json + decoder.decode()) as unknown;
  } finally {
    reader.releaseLock();
  }
}

function respond(body: ReviewResponse, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function fail(status: number, code: string, message: string, retryable = false) {
  return respond({ ok: false, error: { code, message, retryable } }, status);
}

export function createReviewHandler(options: {
  getCredential: () => string | undefined;
  getModel?: () => GroqModel;
  extract?: typeof extractCandidates;
}) {
  return async (request: Request) => {
    const origin = request.headers.get("origin");
    if (origin) {
      const url = new URL(request.url);
      // Next can construct the route URL with its listener name. The browser uses the HTTP host.
      const host = request.headers.get("host") ?? url.host;
      if (origin !== `${url.protocol}//${host}`) {
        return fail(403, "ORIGIN_MISMATCH", "Review requests must come from this site.");
      }
    }
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return fail(415, "CONTENT_TYPE", "Send the request as JSON.");
    }
    const declaredLength = request.headers.get("content-length");
    if (declaredLength !== null) {
      if (!/^\d+$/.test(declaredLength)) return fail(400, "BAD_LENGTH", "Invalid request size.");
      if (Number(declaredLength) > MAX_REQUEST_BYTES) return fail(413, "BODY_TOO_LARGE", "Request body exceeds 64 KiB.");
    }

    let body: unknown;
    try {
      body = await readBody(request.body);
    } catch (error) {
      if (error instanceof BodyLimitError) return fail(413, "BODY_TOO_LARGE", "Request body exceeds 64 KiB.");
      return fail(400, "INVALID_JSON", "Send a valid JSON request.");
    }
    if (body && typeof body === "object" && "request" in body && typeof body.request === "string"
      && body.request.length > MAX_SOURCE_LENGTH) {
      return fail(413, "SOURCE_TOO_LONG", "Keep the request to 8,000 characters or fewer.");
    }

    const input = reviewRequestSchema.safeParse(body);
    if (!input.success) return fail(400, "INVALID_REQUEST", "Enter a client request and use a supported project type.");
    try {
      return respond(await reviewRequest(input.data, {
        credential: options.getCredential(), signal: request.signal, extract: options.extract, model: options.getModel?.(),
      }));
    } catch {
      return fail(500, "REVIEW_FAILED", "Review could not be completed. Basic Review is available locally.", true);
    }
  };
}
