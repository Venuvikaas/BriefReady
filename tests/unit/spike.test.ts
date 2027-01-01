import { describe, expect, it, vi } from "vitest";
import { checkCandidateEnvelope } from "../../lib/domain/candidate-review";
import { segmentSource } from "../../lib/domain/evidence";
import { reconcileFindings } from "../../lib/domain/hybrid-review";
import { buildHybridPrompt } from "../../lib/server/prompt";
import { extractCandidates, FREE_PREVIEW_MODEL, PROVIDER_MODEL } from "../../lib/server/provider";
import type { Candidate } from "../../lib/domain/schema";

function candidate(source: string, quote: string, overrides: Partial<Candidate> = {}): Candidate {
  const start = source.indexOf(quote);
  const segment = segmentSource(source).find((item) => item.start <= start && item.end > start);
  return {
    key: "scope.features",
    category: "feature",
    refs: [{ segmentId: segment?.id ?? "s1", quote }],
    contextHint: { milestone: "unspecified" },
    valueHint: { kind: "text", literal: quote },
    ownerHint: "builder",
    modalityHint: "required",
    uncertainty: "explicit",
    ...overrides,
  };
}

function check(source: string, candidates: unknown[]) {
  return checkCandidateEnvelope(source, { candidates, witnesses: [], incomplete: false });
}

describe("candidate checks before promotion", () => {
  it("quarantines malformed rows and altered evidence while preserving a valid request", () => {
    const source = "Add a contact form. No emoji 🎨.";
    const result = check(source, [
      candidate(source, "Add a contact form."),
      candidate(source, "Add a fancy contact form."),
      { key: "unknown" },
    ]);
    expect(result).toMatchObject({ valid: true, partial: true, issueCount: 2 });
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ status: "Confirmed", value: "Add a contact form." });
  });

  it("retains exact evidence without confirming model-inverted polarity or the wrong decision", () => {
    const source = "No login. A gallery would be nice. Draft due 3 February.";
    const result = check(source, [
      candidate(source, "login"),
      candidate(source, "A gallery would be nice."),
      candidate(source, "Draft due 3 February.", { key: "constraints.budget", category: "constraint" }),
    ]);
    expect(result.rows.map((row) => row.status)).toEqual(["Unclear", "Unclear", "Unclear"]);
    expect(result.rows[1].modality).toBe("optional");
    expect(result.rows.every((row) => row.evidence.every((span) => source.slice(span.start, span.end) === span.quote))).toBe(true);
  });

  it("confirms an anchored exclusion and explicit timing flexibility with distinct interpretations", () => {
    const source = "No login. No deadline.";
    const result = check(source, [
      candidate(source, "No login.", { modalityHint: "excluded", ownerHint: "not_applicable", category: "exclusion" }),
      candidate(source, "No deadline.", { key: "deadline", category: "deadline", modalityHint: "stated", ownerHint: "not_applicable" }),
    ]);
    expect(result.rows).toMatchObject([
      { status: "Confirmed", modality: "excluded" },
      { status: "Confirmed", modality: "stated", typedValue: { kind: "flexible_timing" } },
    ]);
  });

  it("rejects a mismatched page count, a sliced range and a client owner invented from an exact quote", () => {
    const source = "Exactly 3 pages. Probably 2–3 screens. Provide the photos.";
    const result = check(source, [
      candidate(source, "Exactly 3 pages.", {
        key: "scope.pages_or_screens", category: "deliverable", valueHint: { kind: "count", count: 2, unit: "pages" },
      }),
      candidate(source, "3 screens.", {
        key: "scope.pages_or_screens", category: "deliverable", valueHint: { kind: "count", count: 3, unit: "screens" },
      }),
      candidate(source, "Provide the photos.", { key: "client.content", category: "responsibility", ownerHint: "client" }),
    ]);
    expect(result.rows.every(({ status }) => status === "Unclear")).toBe(true);
  });

  it("does not confirm either side of a scope alternative or treat a goal as required work", () => {
    const source = "We need a website or a dashboard to show volunteer shifts.";
    const result = check(source, [
      candidate(source, "a dashboard"),
      candidate(source, source, { key: "goal", category: "goal", ownerHint: "unspecified" }),
    ]);
    expect(result.rows).toMatchObject([
      { status: "Unclear", key: "scope.features" },
      { status: "Confirmed", key: "goal", modality: "stated", owner: "not_applicable" },
    ]);
  });

  it("checks the original text when the model omits a conflicting launch date or exclusion", () => {
    const source = "Draft due 3 February. Launch due 10 February. Launch due 12 February. Add login. No login.";
    const result = check(source, [
      candidate(source, "Draft due 3 February.", { key: "deadline", category: "deadline", contextHint: { milestone: "draft" } }),
      candidate(source, "Launch due 10 February.", { key: "deadline", category: "deadline", contextHint: { milestone: "launch" } }),
      candidate(source, "Add login."),
    ]);
    expect(result.rows.map(({ status }) => status)).toEqual(["Confirmed", "Unclear", "Unclear"]);
  });

  it("keeps separate milestones and downgrades every competing date for the same milestone", () => {
    const source = "Draft due 3 February. Launch due 10 February. Launch due 12 February.";
    const result = check(source, [
      candidate(source, "Draft due 3 February.", { key: "deadline", category: "deadline", contextHint: { milestone: "draft" } }),
      candidate(source, "Launch due 10 February.", { key: "deadline", category: "deadline", contextHint: { milestone: "launch" } }),
      candidate(source, "Launch due 12 February.", { key: "deadline", category: "deadline", contextHint: { milestone: "launch" } }),
    ]);
    expect(result.rows).toMatchObject([
      { status: "Confirmed", context: { milestone: "draft" }, typedValue: { kind: "calendar_date", month: 2, day: 3 } },
      { status: "Unclear", context: { milestone: "launch" } },
      { status: "Unclear", context: { milestone: "launch" } },
    ]);
  });

  it("withholds a single-page count that conflicts with an explicitly separate page", () => {
    const source = "Build one page, plus a separate pricing page.";
    const row = candidate(source, source, { key: "scope.pages_or_screens", category: "deliverable",
      valueHint: { kind: "count", count: 1, unit: "pages" } });
    expect(checkCandidateEnvelope(source, { candidates: [row], witnesses: [], incomplete: false }, "p0").rows[0].status).toBe("Confirmed");
    expect(check(source, [row]).rows[0]).toMatchObject({ status: "Unclear", reason: "The source contains competing statements for this decision." });
  });

  it("separates explicit draft and launch dates in the same sentence and deduplicates only identical evidence", () => {
    const source = "Draft due 3 February, launch due 10 February.";
    const draft = candidate(source, "Draft due 3 February", { key: "deadline", category: "deadline", contextHint: { milestone: "draft" } });
    const launch = candidate(source, "launch due 10 February.", { key: "deadline", category: "deadline", contextHint: { milestone: "launch" } });
    const result = check(source, [draft, launch, draft]);
    expect(result.rows).toMatchObject([
      { status: "Confirmed", context: { milestone: "draft" }, typedValue: { kind: "calendar_date", day: 3 } },
      { status: "Confirmed", context: { milestone: "launch" }, typedValue: { kind: "calendar_date", day: 10 } },
    ]);
  });

  it("keeps vague design and misrouted product purpose open in release, while preserving the frozen replay", () => {
    const source = "Build a dashboard for ordering labels. Use a sleek design. Add search. The budget is $400.";
    const envelope = { witnesses: [], incomplete: false, candidates: [
      candidate(source, "Build a dashboard for ordering labels."),
      candidate(source, "Use a sleek design.", { key: "design.direction", category: "preference" }),
      candidate(source, "Add search."),
      candidate(source, "The budget is $400.", { key: "constraints.budget", category: "constraint" }),
    ] };
    const frozen = checkCandidateEnvelope(source, envelope, "p1");
    expect(frozen.rows.slice(0, 2).map(({ status }) => status)).toEqual(["Confirmed", "Confirmed"]);
    const release = checkCandidateEnvelope(source, envelope, "release");
    expect(release.rows).toMatchObject([
      { status: "Unclear" }, { status: "Unclear" }, { status: "Confirmed" }, { status: "Confirmed", modality: "stated", owner: "not_applicable" },
    ]);
  });
});

describe("provider transport", () => {
  it("uses the smaller hybrid suggestion schema without accepting the provider as a source of confirmed facts", async () => {
    const source = "Add a calendar. A custom workflow could be useful.";
    const quote = "A custom workflow could be useful.";
    const response = { suggestions: [{ key: "scope.features", segmentId: "s2", quote, occurrenceIndex: null }], incomplete: false };
    const transport: typeof fetch = async (_, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ model: FREE_PREVIEW_MODEL, reasoning_effort: "medium",
        response_format: { json_schema: { name: "briefready_suggestions", strict: true } } });
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(response) } }] });
    };
    const result = await extractCandidates("fixture", buildHybridPrompt(source, "auto"), undefined, transport, FREE_PREVIEW_MODEL);
    expect(reconcileFindings(source, result.envelope).findings).toMatchObject([
      { status: "Confirmed", value: "Add a calendar.", provenance: { kind: "rule_source" } },
      { status: "Unclear", value: quote, provenance: { kind: "machine_source" } },
    ]);
  });
  const prompt = { instructions: "Extract source facts.", input: "Fixture." };

  it("uses one bounded schema request and returns only extraction and usage", async () => {
    const envelope = { candidates: [], witnesses: [], incomplete: false };
    const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      id: "fixture",
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(envelope) } }],
      usage: { prompt_tokens: 100, completion_tokens: 20 },
    }));

    await expect(extractCandidates("test-credential", prompt, undefined, mock)).resolves.toMatchObject({
      envelope, model: PROVIDER_MODEL, usage: { inputTokens: 100, outputTokens: 20 },
    });
    expect(mock).toHaveBeenCalledTimes(1);
    const request = mock.mock.calls[0][1];
    const body = JSON.parse(String(request?.body));
    const candidateFields = body.response_format.json_schema.schema.properties.candidates.items;
    expect(body).toMatchObject({
      model: PROVIDER_MODEL, max_completion_tokens: 3_000, response_format: { json_schema: { strict: true } },
    });
    expect(body).not.toHaveProperty("tools");
    expect(candidateFields.properties.refs.items.required).toContain("occurrenceIndex");
  });

  it.each([[401, "PROVIDER_AUTH"], [402, "PROVIDER_CREDIT"], [429, "PROVIDER_RATE_LIMIT"]])(
    "redacts response details for HTTP %s and does not retry",
    async (status, code) => {
      const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: "sensitive fixture" }, { status }));
      await expect(extractCandidates("test-credential", prompt, undefined, mock)).rejects.toMatchObject({ code, message: code });
      expect(mock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["length", { content: "{" }, "OUTPUT_CAP"],
    ["stop", { content: null, refusal: "internal refusal text" }, "MODEL_REFUSAL"],
    ["stop", { content: "not JSON" }, "MODEL_INVALID"],
  ])("returns an explicit failure for %s", async (finishReason, message, code) => {
    const mock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      choices: [{ finish_reason: finishReason, message }],
    }));
    await expect(extractCandidates("test-credential", prompt, undefined, mock)).rejects.toMatchObject({ code });
    expect(mock).toHaveBeenCalledTimes(1);
  });
});
