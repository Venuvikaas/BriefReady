import type { EvidenceRef } from "./schema";

export type Segment = { id: string; start: number; end: number; text: string };
export type Evidence = { source: "original"; start: number; end: number; quote: string };

const MAX_SEGMENT_LENGTH = 1_000;
const BOUNDARIES = /[.!?]+["'”’)\]]*(?=\s|$)|(?:\r\n|\r(?!\n)|\n)(?:[\t ]*(?:\r\n|\r(?!\n)|\n))+/gu;

function safeSplit(source: string, offset: number) {
  const before = source.charCodeAt(offset - 1);
  const after = source.charCodeAt(offset);
  const splitsSurrogatePair = before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
  const splitsCrlf = before === 13 && after === 10;
  return splitsSurrogatePair || splitsCrlf ? offset - 1 : offset;
}

export function segmentSource(source: string): Segment[] {
  const segments: Segment[] = [];
  let start = 0;

  function appendThrough(boundary: number) {
    while (start < boundary) {
      const end = boundary - start > MAX_SEGMENT_LENGTH
        ? safeSplit(source, start + MAX_SEGMENT_LENGTH)
        : boundary;
      segments.push({ id: `s${segments.length + 1}`, start, end, text: source.slice(start, end) });
      start = end;
    }
  }

  for (const boundary of source.matchAll(BOUNDARIES)) {
    appendThrough(boundary.index + boundary[0].length);
  }
  appendThrough(source.length);
  return segments;
}

export type Resolution =
  | { ok: true; evidence: Evidence }
  | { ok: false; reason: "empty_quote" | "unknown_segment" | "quote_not_found" | "ambiguous_quote" | "invalid_occurrence" };

export function resolveEvidence(source: string, segments: readonly Segment[], ref: EvidenceRef): Resolution {
  if (ref.quote.trim().length === 0) return { ok: false, reason: "empty_quote" };

  const segment = segments.find(({ id }) => id === ref.segmentId);
  if (!segment) return { ok: false, reason: "unknown_segment" };

  const starts: number[] = [];
  let match = source.indexOf(ref.quote, segment.start);
  while (match >= 0 && match < segment.end) {
    starts.push(match);
    match = source.indexOf(ref.quote, match + 1);
  }

  if (starts.length === 0) return { ok: false, reason: "quote_not_found" };
  if (starts.length > 1 && ref.occurrenceIndex === undefined) return { ok: false, reason: "ambiguous_quote" };

  const start = starts[ref.occurrenceIndex ?? 0];
  if (start === undefined) return { ok: false, reason: "invalid_occurrence" };

  const end = start + ref.quote.length;
  return { ok: true, evidence: { source: "original", start, end, quote: source.slice(start, end) } };
}
