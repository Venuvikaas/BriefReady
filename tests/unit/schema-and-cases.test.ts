import { describe, expect, it } from "vitest";
import { devCases, stressCases } from "../../evaluation/dev-cases";
import { resolveEvidence, segmentSource } from "../../lib/domain/evidence";
import { candidateEnvelopeSchema, MAX_SOURCE_LENGTH, reviewRequestSchema } from "../../lib/domain/schema";
import { buildExtractionPrompt } from "../../lib/server/prompt";

const candidate = {
  key: "deadline",
  category: "deadline",
  refs: [{ segmentId: "s1", quote: "Launch due 10 February." }],
  contextHint: { milestone: "launch" },
  valueHint: { kind: "calendar_date", day: 10, month: 2 },
  ownerHint: "builder",
  modalityHint: "required",
  uncertainty: "explicit",
};
const envelope = { candidates: [candidate], witnesses: [], incomplete: false };

describe("bounded contracts", () => {
  it("preserves raw request text and rejects invalid input", () => {
    const request = "  🎨 Website\r\nplease.  ";
    expect(reviewRequestSchema.parse({ request, profile: "auto" }).request).toBe(request);
    for (const bad of [
      { request: " \r\n", profile: "auto" },
      { request: "🎨".repeat(4_001), profile: "auto" },
      { request, profile: "other" },
      { request, profile: "auto", model: "other" },
    ]) {
      expect(reviewRequestSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("rejects unknown keys and extra fields and enforces wire caps", () => {
    expect(candidateEnvelopeSchema.safeParse(envelope).success).toBe(true);
    for (const bad of [
      { ...envelope, unexpected: true },
      { ...envelope, candidates: [{ ...candidate, key: "scope.unknown" }] },
      { ...envelope, candidates: [{ ...candidate, refs: [] }] },
      { ...envelope, candidates: [{ ...candidate, refs: [{ segmentId: "s1", quote: "x".repeat(1001) }] }] },
      { ...envelope, candidates: Array.from({ length: 31 }, () => candidate) },
    ]) {
      expect(candidateEnvelopeSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("development evaluation fixtures", () => {
  it("has ten unique dev IDs and a separate maximum-length stress input", () => {
    expect(new Set(devCases.map(({ id }) => id)).size).toBe(10);
    expect(stressCases.maxLength.length).toBe(MAX_SOURCE_LENGTH);
    expect(reviewRequestSchema.safeParse({ request: stressCases.maxLength, profile: "auto" }).success).toBe(true);
    expect(stressCases.maxLength.endsWith("The launch is due 18 May.")).toBe(true);
  });

  it.each(devCases)("$id preserves the labelled quotes and isolates the source from instructions", (fixture) => {
    const prompt = buildExtractionPrompt(fixture.source, fixture.requestedProfile);
    const segments = segmentSource(fixture.source);
    expect(prompt.instructions).not.toContain(fixture.source);
    expect(JSON.parse(prompt.input)).toEqual({
      requestedProfile: fixture.requestedProfile,
      profile: fixture.expectedProfile,
      segments: segments.map(({ id, text }) => ({ id, text })),
    });

    for (const { quote, occurrenceIndex = 0 } of fixture.observations) {
      let start = fixture.source.indexOf(quote);
      for (let index = 0; index < occurrenceIndex && start >= 0; index++) {
        start = fixture.source.indexOf(quote, start + 1);
      }
      const segment = segments.find(({ start: left, end: right }) => start >= left && start < right);
      expect(segment, quote).toBeDefined();
      if (!segment) continue;
      let inSegmentIndex = 0;
      for (let match = fixture.source.indexOf(quote, segment.start); match < start; match = fixture.source.indexOf(quote, match + 1)) {
        inSegmentIndex++;
      }
      expect(resolveEvidence(fixture.source, segments, { segmentId: segment.id, quote, occurrenceIndex: inSegmentIndex })).toEqual({
        ok: true, evidence: { source: "original", start, end: start + quote.length, quote },
      });
    }

    const { confirmed, unclear, missing, critical, witnessEligible } = fixture.decisions;
    const decisionIds = [...confirmed, ...unclear, ...missing];
    expect(new Set(decisionIds).size).toBe(decisionIds.length);
    expect(critical.every((id) => unclear.includes(id) || missing.includes(id))).toBe(true);
    expect(witnessEligible.every((id) => critical.includes(id))).toBe(true);
  });
});
