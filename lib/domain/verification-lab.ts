import { compareScope } from "./scope-delta.ts";
import { extractSourceFindings } from "./source-claims.ts";
import type { Finding } from "./review.ts";

type Observation = (rows: Finding[]) => string;
const state = (key: Finding["key"], subject?: string): Observation => (rows) => {
  const items = rows.filter((row) => row.key === key && (!subject || row.context.subject === subject));
  if (items.some(({ reason }) => /competing statements/.test(reason))) return "Conflict";
  return items.length ? items.map(({ status, modality }) => status === "Confirmed" ? modality : "unresolved").join(", ") : "Missing";
};
const owner: Observation = (rows) => rows.find(({ key, status }) => key === "client.content" && status === "Confirmed")?.owner ?? "unresolved";
const count: Observation = (rows) => {
  const row = rows.find(({ key }) => key === "scope.pages_or_screens");
  return row?.typedValue?.kind === "count" && row.status === "Confirmed" ? String(row.typedValue.count) + " " + row.typedValue.unit : "unresolved";
};

type LabCase = { label: string; original: string; mutated: string; before: string; after: string; observe: Observation; same?: boolean };

const cases: LabCase[] = [
  { label: "Negation", original: "Add online payments.", mutated: "Do not add online payments.",
    before: "required", after: "excluded", observe: state("scope.features", "payments") },
  { label: "Conditional work", original: "Add a gallery.", mutated: "Add a gallery only if approved.",
    before: "required", after: "unresolved", observe: state("scope.features") },
  { label: "Ownership", original: "You will provide the images.", mutated: "We will provide the images.",
    before: "builder", after: "client", observe: owner },
  { label: "Optionality", original: "Add a gallery.", mutated: "Optional: a gallery.",
    before: "required", after: "optional", observe: state("scope.features") },
  { label: "Competing launch dates", original: "Launch on 12 March.", mutated: "Launch on 12 March. Launch on 19 March.",
    before: "required", after: "Conflict", observe: state("deadline") },
  { label: "Exact count to range", original: "Build 3 screens.", mutated: "Build 3 to 5 screens.",
    before: "3 screens", after: "unresolved", observe: count },
  { label: "Equivalent payment wording", original: "Add online payments.", mutated: "Add checkout.",
    before: "required", after: "required", same: true, observe: state("scope.features", "payments") },
  { label: "Competing budget ceilings", original: "The budget cap is INR 20,000.", mutated: "The budget cap is INR 20,000. The budget cap is ₹40,000.",
    before: "stated", after: "Conflict", observe: state("constraints.budget") },
];

export function runVerificationLab(extract = extractSourceFindings) {
  return cases.map(({ label, original, mutated, before, after, observe, same }) => {
    const earlier = extract(original).findings;
    const later = extract(mutated).findings;
    const observed = [observe(earlier), observe(later)];
    const unchanged = !same || compareScope(earlier, mutated).every(({ change }) => change === "Unchanged");
    const passed = observed[0] === before && observed[1] === after && unchanged;
    return { label, original, mutated, expected: [before, after], observed, passed, same, unchanged };
  });
}
