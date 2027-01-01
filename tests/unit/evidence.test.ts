import { describe, expect, it } from "vitest";
import { resolveEvidence, segmentSource } from "../../lib/domain/evidence";

describe("exact evidence", () => {
  it("preserves hard wraps, blank lines, emoji and CRLF in contiguous segments", () => {
    const source = "🎨 Home and\r\nPricing are required.\r\n\r\nNext sentence.";
    const segments = segmentSource(source);
    expect(segments.map(({ text }) => text).join("")).toBe(source);
    expect(segments).toHaveLength(3);
    expect(segments[0].text).toBe("🎨 Home and\r\nPricing are required.");

    const quote = "Home and\r\nPricing";
    expect(resolveEvidence(source, segments, { segmentId: "s1", quote })).toEqual({
      ok: true,
      evidence: { source: "original", start: 3, end: 3 + quote.length, quote },
    });
  });

  it("accepts a literal quote across boundaries only in the segment where it starts", () => {
    const source = "No login. Draft due 3 February.";
    const segments = segmentSource(source);
    const quote = "No login. Draft due";
    expect(resolveEvidence(source, segments, { segmentId: "s1", quote }).ok).toBe(true);
    expect(resolveEvidence(source, segments, { segmentId: "s2", quote })).toEqual({
      ok: false, reason: "quote_not_found",
    });
    expect(resolveEvidence(source, segments, { segmentId: "s1", quote: "Draft due" }).ok).toBe(false);
  });

  it("uses zero-based occurrences only within the declared segment", () => {
    const source = "form and form. A third form.";
    const segments = segmentSource(source);
    const ref = { segmentId: "s1", quote: "form" };
    expect(resolveEvidence(source, segments, ref)).toEqual({ ok: false, reason: "ambiguous_quote" });
    expect(resolveEvidence(source, segments, { ...ref, occurrenceIndex: 1 })).toEqual({
      ok: true,
      evidence: { source: "original", start: 9, end: 13, quote: "form" },
    });
    expect(resolveEvidence(source, segments, { ...ref, occurrenceIndex: 2 })).toEqual({
      ok: false, reason: "invalid_occurrence",
    });
    expect(resolveEvidence(source, segments, { ...ref, segmentId: "s2" }).ok).toBe(true);
  });

  it.each(["‘word’ — text\r\n", ' “word” - text\r\n', " “word” — text\n", " “word” — text\r\n "])(
    "rejects altered punctuation, whitespace or line endings for %j",
    (quote) => {
      const source = " “word” — text\r\nMore";
      expect(resolveEvidence(source, segmentSource(source), { segmentId: "s1", quote }).ok).toBe(false);
    },
  );

  it("returns explicit failures for empty quotes and unknown segments", () => {
    const source = "Hello";
    const segments = segmentSource(source);
    expect(resolveEvidence(source, segments, { segmentId: "s1", quote: " " })).toEqual({
      ok: false, reason: "empty_quote",
    });
    expect(resolveEvidence(source, segments, { segmentId: "s3", quote: source })).toEqual({
      ok: false, reason: "unknown_segment",
    });
  });

  it.each(["🎨", "\r\n"])("keeps %j intact at a long segment boundary", (pair) => {
    const source = "a".repeat(999) + pair + "b".repeat(1_004);
    const segments = segmentSource(source);
    expect(segments[0].end).toBe(999);
    expect(segments[1].text.startsWith(pair)).toBe(true);
    expect(segments.every(({ text }) => text.length <= 1_000)).toBe(true);
    expect(segments.map(({ text }) => text).join("")).toBe(source);
  });
});
