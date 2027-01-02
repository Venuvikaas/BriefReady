import { describe, expect, it } from "vitest";
import { extractSourceFindings } from "../../lib/domain/source-claims";
import { createBasicReview } from "../../lib/domain/basic-review";

describe("compiler extraction regressions", () => {
  it("keeps independent page scope and feature claims in one project sentence", () => {
    const source = "🎨 Build a 3-page website with a gallery and contact form.";
    const rows = extractSourceFindings(source).findings.filter(({ status }) => status === "Confirmed");
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "scope.pages_or_screens", typedValue: { kind: "count", count: 3, unit: "pages" } }),
      expect.objectContaining({ key: "scope.features", context: { milestone: "unspecified", subject: "gallery" }, modality: "required" }),
      expect.objectContaining({ key: "scope.features", context: { milestone: "unspecified", subject: "contact-form" }, modality: "required" }),
    ]));
    expect(rows.every(({ provenance }) => "spans" in provenance && provenance.spans.every(({ start, end, quote }) => source.slice(start, end) === quote))).toBe(true);
  });

  it("leaves competing project totals unresolved", () => {
    const rows = extractSourceFindings("Budget is ₹20,000. Budget is ₹40,000.").findings.filter(({ key }) => key === "constraints.budget");
    expect(rows).toHaveLength(2);
    expect(rows.every(({ status }) => status === "Unclear")).toBe(true);
  });

  it("parses currency grouping, bounds and compatible itemized budgets", () => {
    const source = "Budget is between 20,000 and 1,40,000 INR. Hosting budget is capped at INR 3,000. Phase 2 budget is €600. Budget is at least ₹20,000. Budget is GBP 800.";
    const rows = extractSourceFindings(source).findings.filter(({ key }) => key === "constraints.budget");
    expect(rows.map(({ status, typedValue }) => [status, typedValue])).toEqual([
      ["Confirmed", { kind: "money", currency: "INR", scope: "project", minimumMinor: 2_000_000, maximumMinor: 14_000_000 }],
      ["Confirmed", { kind: "money", currency: "INR", scope: "hosting", minimumMinor: null, maximumMinor: 300_000 }],
      ["Confirmed", { kind: "money", currency: "EUR", scope: "phase 2", minimumMinor: 60_000, maximumMinor: 60_000 }],
      ["Confirmed", { kind: "money", currency: "INR", scope: "project", minimumMinor: 2_000_000, maximumMinor: null }],
      ["Confirmed", { kind: "money", currency: "GBP", scope: "project", minimumMinor: 80_000, maximumMinor: 80_000 }],
    ]);
    for (const request of ["Budget is ₹2,0,00.", "Budget is ₹20,000 or ₹40,000.", "Budget is between INR 3,000 and INR 2,000."]) {
      expect(extractSourceFindings(request).findings[0]).toMatchObject({ status: "Unclear" });
    }
    for (const request of ["Budget is capped at INR 20,000. Budget is capped at INR 40,000.", "Budget is at least INR 20,000. Budget is under INR 10,000."]) {
      expect(extractSourceFindings(request).findings.every(({ status }) => status === "Unclear")).toBe(true);
    }
  });

  it("keeps the old amount visible and settles an explicit replacement", () => {
    const source = "Budget is ₹20,000. Actually, the project budget is INR 40,000.";
    const review = createBasicReview(source, "auto", "fixture");
    expect(review.findings).toMatchObject([
      { status: "Unclear", reason: expect.stringContaining("supersedes") },
      { status: "Confirmed", typedValue: { kind: "money", maximumMinor: 4_000_000 } },
    ]);
    expect(review.decisions.find(({ key }) => key === "constraints.budget")?.status).toBe("Confirmed");
  });

  it("keeps deadlines and exclusions attached to the scoped part of a mixed sentence", () => {
    const source = "Build a 4-page website without checkout. Add a gallery for launch by 10 July. Build a site for visitors to read gallery reviews.";
    const rows = extractSourceFindings(source).findings.filter(({ status }) => status === "Confirmed");
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "scope.pages_or_screens", modality: "required" }),
      expect.objectContaining({ key: "scope.features", context: { milestone: "unspecified", subject: "payments" }, modality: "excluded" }),
      expect.objectContaining({ key: "scope.features", value: "Add a gallery for launch by 10 July." }),
      expect.objectContaining({ key: "deadline", context: { milestone: "launch" }, typedValue: { kind: "calendar_date", day: 10, month: 7 } }),
    ]));
    expect(rows.some(({ key, value }) => key === "scope.features" && value.includes("gallery reviews"))).toBe(false);
  });

  it("does not turn incidental negation into an excluded feature", () => {
    const source = "Staff should check the list without calling us. Online payments are out of scope. Build a site without a shopping cart.";
    const rows = extractSourceFindings(source).findings;
    expect(rows.filter(({ status, modality }) => status === "Confirmed" && modality === "excluded").map(({ value }) => value)).toEqual([
      "Online payments are out of scope.", "Build a site without a shopping cart.",
    ]);
  });

  it("preserves an explicit spending ceiling and client photograph ownership", () => {
    const source = "We can pay up to INR 28,000. We will supply the location photographs.";
    const rows = extractSourceFindings(source).findings;
    expect(rows).toMatchObject([
      { status: "Confirmed", key: "constraints.budget", typedValue: { maximumMinor: 2_800_000, minimumMinor: null } },
      { status: "Confirmed", key: "client.content", owner: "client" },
    ]);
  });
});
