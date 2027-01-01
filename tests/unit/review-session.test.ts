import { describe, expect, it } from "vitest";
import { createBasicReview } from "../../lib/domain/basic-review";
import { formatChecklist, formatDraft, formatQuestions } from "../../lib/domain/review-output";
import { reviewResponseSchema, reviewSchema, type Finding } from "../../lib/domain/review";
import { fieldsForDecision, makeAttestedFinding, makeManualFinding, projectReview, reduceSession, startSession } from "../../lib/domain/review-session";

const source = "Build a florist website. Add a contact form. No online payments. A gallery would be nice. The launch is ASAP.";
const fields = fieldsForDecision({ key: "scope.features", context: { milestone: "unspecified" } });
const initial = () => startSession(createBasicReview(source, "auto", "Test Basic Review."));

function authored(result: Finding | string): Finding {
  if (typeof result === "string") throw new Error(result);
  return result;
}

function span(quote: string) {
  const start = source.indexOf(quote);
  return { source: "original" as const, start, end: start + quote.length, quote };
}

describe("editable review projection", () => {
  it("confirms actual user-selected text in basic mode, keeps exclusions out of the checklist, and rejects spoofed spans", () => {
    const required = authored(makeManualFinding(source, fields, "", span("Add a contact form.")));
    const excluded = authored(makeManualFinding(source, { ...fields, modality: "excluded" }, "", span("No online payments.")));
    const optional = authored(makeManualFinding(source, { ...fields, modality: "optional" }, "", span("A gallery would be nice.")));
    const shortened = authored(makeManualFinding(source, fields, "", span("online payments")));
    expect(shortened.status).toBe("Unclear");
    expect(makeManualFinding(source, fields, "", { ...span("Add a contact form."), quote: "Add two contact forms." })).toEqual(expect.any(String));

    let session = initial();
    for (const finding of [required, excluded, optional]) session = reduceSession(session, { type: "save", finding })!;
    const review = projectReview(session);
    expect(reviewSchema.safeParse(review).success).toBe(true);
    expect(reviewResponseSchema.safeParse({ ok: true, review, meta: { ruleVersion: "test" } }).success).toBe(false);
    expect(formatChecklist(review)).toContain("[ ] [required] Add a contact form.");
    expect(formatChecklist(review)).not.toMatch(/online payments|gallery/);
    expect(formatDraft(review)).toMatch(/Optional scope[\s\S]+A gallery[\s\S]+Exclusions[\s\S]+No online payments/);
  });

  it("turns a substantive edit into an unclear draft and retains the original exact quote", () => {
    const original = authored(makeManualFinding(source, fields, "", span("Add a contact form.")));
    const session = reduceSession(initial(), { type: "save", finding: original });
    const finding = authored(makeManualFinding(source, fields, "Add a booking system."));
    const edited = reduceSession(session, { type: "save", finding, replaces: original.id })!;
    expect(edited.original.source).toBe(source);
    expect(edited.history).toEqual([{ finding: original, reason: "edited" }]);
    expect(projectReview(edited).findings).toContainEqual(expect.objectContaining({ status: "Unclear", provenance: { kind: "user_draft", note: "Add a booking system." } }));
    expect(formatChecklist(projectReview(edited))).not.toMatch(/contact form|booking system/);
  });

  it("requires complete attestation to supersede source timing and retains an uncertain answer as open", () => {
    const session = initial();
    const decision = projectReview(session).decisions.find(({ key }) => key === "deadline")!;
    const uncertain = authored(makeAttestedFinding(decision, { answer: "Probably 10 February", attested: true, settles: true, replace: false }));
    expect(uncertain.status).toBe("Unclear");
    expect(makeAttestedFinding(decision, { answer: "Probably 10 February", attested: true, settles: true, replace: true })).toEqual(expect.any(String));
    const answer = authored(makeAttestedFinding(decision, { answer: "Launch on 10 February", attested: true, settles: true, replace: true }));
    const settled = reduceSession(session, { type: "answer", finding: answer })!;
    const review = projectReview(settled);
    expect(settled.history).toHaveLength(1);
    expect(review.decisions.filter(({ key }) => key === "deadline")).toMatchObject([{ status: "Confirmed" }]);
    expect(formatDraft(review)).toContain("Launch on 10 February (Client answer, attested by user)");
    expect(formatQuestions(review)).not.toContain("required date");
  });

  it("recomputes applicability and invalidates custom coverage until reset", () => {
    let session = initial();
    const original = projectReview(session).questions[0];
    session = reduceSession(session, { type: "question", id: original.id, text: "What date works for the launch?" })!;
    expect(projectReview(session).questions[0]).toMatchObject({ origin: "custom", covers: [], coverageVerified: false });
    session = reduceSession(session, { type: "question", id: original.id, text: "" })!;
    expect(projectReview(session).questions[0]).toEqual(original);
    session = reduceSession(session, { type: "profile", profile: "general" })!;
    expect(projectReview(session).decisions.some(({ key }) => key === "scope.pages_or_screens")).toBe(false);
    expect(session.original.source).toBe(source);
  });
});
