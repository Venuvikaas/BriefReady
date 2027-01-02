import type { Finding, Question, Review } from "./review";
import { isTaskSubject, taskSubjectLabels } from "./scope-terms";

const labels: Record<Finding["provenance"]["kind"], string> = {
  machine_source: "Original request, automated suggestion", rule_source: "Original request, source rule", user_source: "Original request, user-selected quote",
  client_attested: "Client answer, attested by user", user_draft: "User draft", none: "No evidence",
};

export const provenanceLabel = (finding: Finding) => finding.provenance.kind === "client_attested" && finding.provenance.followUp
  ? "Client follow-up, attested by user" : labels[finding.provenance.kind];

function line(finding: Finding, prefix = "-", shared = false) {
  const subject = finding.context.subject;
  const topic = shared && subject && isTaskSubject(subject) ? taskSubjectLabels[subject] + " · " : "";
  return `${prefix} [${finding.modality}] ${topic}${finding.value} (${provenanceLabel(finding)})`;
}

function heading(review: Review) {
  return [review.mode === "basic" ? "Basic Review. Verify these findings against the original request." : "Review this draft against the original request.",
    ...review.warnings];
}

function unresolved(review: Review) {
  return review.decisions.filter(({ status, applicability }) => status !== "Confirmed" && applicability !== "not_applicable");
}

export function formatDraft(review: Review) {
  const confirmed = review.findings.filter(({ status }) => status === "Confirmed");
  const included = confirmed.filter(({ modality }) => modality !== "optional" && modality !== "excluded");
  const groups: [string, Finding[]][] = [
    ["Goal and outcomes", included.filter(({ category }) => category === "goal")],
    ["Scope and builder responsibilities", included.filter(({ key, category, owner }) => (key.startsWith("scope.")
      || key.startsWith("feature.") || category === "responsibility") && owner !== "client")],
    ["Client dependencies", included.filter(({ owner, category }) => owner === "client" || category === "content")],
    ["Timing", included.filter(({ category, owner }) => category === "deadline" && owner !== "client")],
    ["Acceptance", included.filter(({ category }) => category === "acceptance")],
    ["Design and constraints", included.filter(({ key, category }) => key.startsWith("constraints.")
      || category === "preference" || category === "constraint")],
    ["Optional scope", confirmed.filter(({ modality }) => modality === "optional")],
    ["Exclusions", confirmed.filter(({ modality }) => modality === "excluded")],
  ];
  const seen = new Set<string>();
  const sections = groups.flatMap(([title, rows]) => {
    const newRows = rows.filter(({ id }) => !seen.has(id));
    for (const row of newRows) seen.add(row.id);
    return newRows.length ? ["", title, ...newRows.map((row) => line(row, "-", newRows.some((other) => other.id !== row.id && other.value === row.value)))] : [];
  });
  const other = confirmed.filter(({ id }) => !seen.has(id));
  const open = unresolved(review);
  return ["Draft project brief", ...heading(review),
    ...(confirmed.length ? sections : ["", "No confirmed findings from this review."]),
    ...(other.length ? ["", "Other confirmed findings", ...other.map((row) => line(row))] : []),
    "", "To be confirmed",
    ...(open.length ? open.map(({ label }) => `- ${label} — To be confirmed`) : ["No open decisions are shown for this draft."]),
  ].join("\n");
}

export function formatChecklist(review: Review) {
  const tasks = review.findings.filter(({ status, modality, category, owner }) => status === "Confirmed"
    && modality === "required" && owner === "builder" && ["deliverable", "feature", "responsibility", "content"].includes(category));
  return ["Builder checklist", ...heading(review), "",
    ...(tasks.length ? tasks.map((row) => line(row, "[ ]", tasks.some((other) => other.id !== row.id && other.value === row.value))) : ["No confirmed required builder tasks from this review."]),
  ].join("\n");
}

export function formatQuestions(review: Review, selected: readonly Question[] = review.questions.slice(0, 5)) {
  return selected.map(({ text }, index) => `${index + 1}. ${text}`).join("\n");
}

export function formatMarkdown(review: Review, selected: readonly Question[]) {
  const sections = [formatDraft(review), formatChecklist(review), formatQuestions(review, selected)];
  const fence = "`".repeat(Math.max(3, ...sections.flatMap((section) => [...section.matchAll(/`+/g)].map(([match]) => match.length + 1))));
  return ["# BriefReady scope review", ...sections.map((contents, index) =>
    `## ${["Draft brief", "Builder checklist", "Questions to send"][index]}\n\n${fence}\n${contents || "No clarification questions."}\n${fence}`)].join("\n\n") + "\n";
}
