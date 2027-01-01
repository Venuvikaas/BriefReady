import { describe, expect, it } from "vitest";
import { planQuestions } from "../../lib/domain/question-coverage";
import { deriveWitnesses } from "../../lib/domain/witnesses";
import type { Decision, Finding } from "../../lib/domain/review";

const open = (key: Decision["key"], milestone: Decision["context"]["milestone"] = "unspecified"): Decision => ({
  id: key === "deadline" ? `${key}:${milestone}` : key, key, context: { milestone }, label: key,
  applicability: "applicable", status: "Missing", weight: 3, findingIds: [], reason: "Not established.",
});

describe("verified question coverage", () => {
  const decisions = [open("deadline", "draft"), open("deadline", "launch"), open("scope.pages_or_screens"),
    open("scope.features"), open("client.content"), open("acceptance")];

  it("covers six critical decisions within five slots and avoids overlap even when input order changes", () => {
    const greedy = planQuestions(decisions);
    expect(greedy.selected.length).toBeLessThanOrEqual(5);
    expect(greedy.uncoveredCritical).toEqual([]);
    expect(new Set(greedy.selected.flatMap(({ newCoverage }) => newCoverage)).size).toBe(6);
    expect(planQuestions(decisions, "singleton").uncoveredCritical).toHaveLength(1);
    expect(planQuestions(decisions, "static").uncoveredCritical).toEqual([]);
    expect(greedy.selected).toHaveLength(4);
    const overlap = [...decisions, open("deadline", "delivery"), open("deadline", "review")];
    expect(planQuestions(overlap).uncoveredCritical.length).toBeLessThan(planQuestions(overlap, "static").uncoveredCritical.length);
    expect(planQuestions([...decisions].reverse()).selected).toEqual(greedy.selected);
  });

  it("keeps selected custom wording but does not count it as verified coverage", () => {
    const question = planQuestions(decisions).selected[0].question;
    const customized = planQuestions(decisions, "greedy", { [question.id]: "Could you confirm the details?" });
    expect(customized.selected[0]).toMatchObject({ question: { id: question.id, origin: "custom", coverageVerified: false, covers: [] }, gain: 0 });
    expect(planQuestions(decisions).selected[0].question).toEqual(question);
  });
});

describe("compatible ambiguity witnesses", () => {
  const source = "Add a contact form. Can the site go live ASAP?";
  const quote = "Add a contact form.";
  const finding: Finding = {
    id: "f-1", key: "scope.features", category: "feature", context: { milestone: "unspecified" },
    value: quote, modality: "required", owner: "builder", status: "Confirmed", reason: "Exact evidence.", reviewState: "needs_review",
    provenance: { kind: "machine_source", spans: [{ source: "original", start: 0, end: quote.length, quote }] },
  };

  it("uses exact nearby context, suppresses incompatible timing and drops a settled decision alone", () => {
    const decisions = [open("scope.pages_or_screens"), open("scope.features"), open("deadline"), open("acceptance")];
    const witnesses = deriveWitnesses(source, decisions, [finding], "full");
    expect(witnesses.map(({ decisionId }) => decisionId)).toEqual(["scope.pages_or_screens", "scope.features", "acceptance"]);
    expect(witnesses.every(({ context, possibilityA, possibilityB }) => source.slice(context.start, context.end) === context.quote && possibilityA !== possibilityB)).toBe(true);
    const settled = decisions.map((decision): Decision => decision.key === "scope.pages_or_screens" ? { ...decision, status: "Confirmed" } : decision);
    expect(deriveWitnesses(source, settled, [finding], "full").map(({ decisionId }) => decisionId)).toEqual(["scope.features", "acceptance"]);
    expect(deriveWitnesses(source + " Build exactly one page.", decisions, [finding], "full").some(({ decisionId }) => decisionId === "scope.pages_or_screens")).toBe(false);
  });

  it("suppresses hypothetical choices when the source settles them even if extraction leaves them open", () => {
    const constrained = source + " Use only the Contact page. Include only the contact form. We will provide all photos and copy on 10 July. Acceptance means the form reaches the service inbox.";
    const decisions = [open("scope.pages_or_screens"), open("scope.features"), open("client.content"), open("acceptance")];
    expect(deriveWitnesses(constrained, decisions, [finding], "full").length).toBeGreaterThan(0);
    expect(deriveWitnesses(constrained, decisions, [finding], "full", true)).toEqual([]);
  });
});
