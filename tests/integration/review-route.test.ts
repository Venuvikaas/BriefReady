import { describe, expect, it, vi } from "vitest";
import { createReviewHandler } from "../../lib/server/review-route";
import { ProviderFailure } from "../../lib/server/provider";
import { reviewResponseSchema } from "../../lib/domain/review";

const target = "https://example.test/api/review";
const source = "Add a contact form. No online payments. Can it go live ASAP?";

const candidate = {
  key: "scope.features",
  category: "feature",
  refs: [{ segmentId: "s1", quote: "Add a contact form." }],
  contextHint: { milestone: "unspecified" },
  valueHint: { kind: "text", literal: "contact form" },
  ownerHint: "builder",
  modalityHint: "required",
  uncertainty: "explicit",
};

function post(body: string, headers: Record<string, string> = {}) {
  return new Request(target, { method: "POST", body, headers: { "content-type": "application/json", ...headers } });
}

describe("review route", () => {
  it("returns a no-store canonical review from a single candidate call and locks it to the source", async () => {
    const extract = vi.fn().mockResolvedValue({
      model: "fixture", finishReason: "stop",
      envelope: { candidates: [candidate, {
        ...candidate,
        category: "exclusion", refs: [{ segmentId: "s2", quote: "No online payments." }],
        valueHint: { kind: "text", literal: "online payments" }, modalityHint: "excluded",
      }], witnesses: [], incomplete: false },
    });
    const handler = createReviewHandler({ getCredential: () => "integration-fixture", extract });
    const response = await handler(post(JSON.stringify({ request: source, profile: "website" }), {
      host: "preview.example.test", origin: "https://preview.example.test",
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const result = reviewResponseSchema.parse(await response.json());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.review).toMatchObject({ source, mode: "full", profile: "website" });
    expect(result.review.findings).toMatchObject([
      { status: "Confirmed", value: "Add a contact form.", modality: "required" },
      { status: "Confirmed", value: "No online payments.", modality: "excluded" },
      { status: "Unclear", key: "deadline", value: "Can it go live ASAP?" },
    ]);
    expect(result.review.decisions).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "scope.pages_or_screens", status: "Missing" }),
      expect.objectContaining({ key: "feature.form_destination", status: "Missing" }),
    ]));
    expect(extract).toHaveBeenCalledTimes(1);
  });

  it.each([
    [post("not JSON"), 400],
    [post(JSON.stringify({ request: "   ", profile: "auto" })), 400],
    [post(JSON.stringify({ request: source, profile: "auto", model: "different" })), 400],
    [post(JSON.stringify({ request: "x".repeat(8_001), profile: "auto" })), 413],
    [post("x".repeat(65_537)), 413],
    [post("{}", { "content-length": "65537" }), 413],
    [post("{}", { "content-type": "text/plain" }), 415],
    [post("{}", { origin: "https://different.test" }), 403],
    [post("{}", { host: "preview.example.test", origin: "https://example.test" }), 403],
  ])("rejects malformed, oversized or cross-origin requests before reading credentials", async (request, status) => {
    const getCredential = vi.fn();
    const extract = vi.fn();
    const handler = createReviewHandler({ getCredential, extract });
    const response = await handler(request);
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(getCredential).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
  });

  it.each(["PROVIDER_TIMEOUT", "MODEL_REFUSAL", "PROVIDER_RATE_LIMIT"] as const)(
    "returns labeled Basic Review after %s",
    async (code) => {
      const extract = vi.fn().mockRejectedValue(new ProviderFailure(code));
      const handler = createReviewHandler({ getCredential: () => "integration-fixture", extract });
      const response = await handler(post(JSON.stringify({ request: source, profile: "auto" })));
      const result = reviewResponseSchema.parse(await response.json());
      expect(result).toMatchObject({ ok: true, meta: { reasonCode: code }, review: { mode: "basic", source } });
      if (!result.ok) return;
      expect(result.review.findings.filter(({ status }) => status === "Confirmed")).toMatchObject([
        { value: "Add a contact form.", provenance: { kind: "rule_source" } },
        { value: "No online payments.", provenance: { kind: "rule_source" } },
      ]);
      expect(extract).toHaveBeenCalledTimes(1);
    },
  );

  it("quarantines a malformed row without discarding another row with valid evidence", async () => {
    const extract = vi.fn().mockResolvedValue({
      envelope: { candidates: [{ key: "unknown" }, candidate], incomplete: false, witnesses: [] },
    });
    const response = await createReviewHandler({ getCredential: () => "integration-fixture", extract })(
      post(JSON.stringify({ request: source, profile: "auto" })),
    );
    const result = reviewResponseSchema.parse(await response.json());
    expect(result).toMatchObject({ ok: true, review: { mode: "full", meta: { analysisStatus: "partial" } } });
    if (!result.ok) return;
    expect(result.review.findings).toHaveLength(3);
    expect(result.review.findings.every(({ provenance }) => provenance.kind === "rule_source")).toBe(true);
  });

  it("keeps a clearly out-of-scope language in Basic Review without a provider call", async () => {
    const extract = vi.fn();
    const request = "サイトを制作してください。お問い合わせ機能と運用方法について相談したいです。";
    const response = await createReviewHandler({ getCredential: () => "integration-fixture", extract })(
      post(JSON.stringify({ request, profile: "auto" })),
    );
    expect(reviewResponseSchema.parse(await response.json())).toMatchObject({
      ok: true, review: { mode: "basic", source: request }, meta: { reasonCode: "UNSUPPORTED_LANGUAGE" },
    });
    expect(extract).not.toHaveBeenCalled();
  });
});
