import type { Finding } from "./review.ts";
import { extractSourceFindings, scopeSubjects } from "./source-claims.ts";
import { featureObjects, isTaskSubject } from "./scope-terms.ts";

export type Delta = { finding: Finding; previous: Finding[]; change: "Added" | "Removed" | "Changed" | "Unchanged" | "Conflict" | "Clarified"; approvable: boolean };

function deltaSubjects(finding: Finding) {
  if (finding.context.subject) return [finding.context.subject];
  const subjects = scopeSubjects(finding.value, finding.key);
  const forms = [...finding.value.matchAll(/\b(contact|enquiry|inquiry|signup|registration|request|application|feedback|booking|reservation|intake) forms?\b/gi)]
    .map(([, form]) => form.toLowerCase().replace(/^inquiry$/, "enquiry").replace(/^reservation$/, "booking") + "-form");
  if (!forms.length || finding.key !== "scope.features") return subjects;
  return [...subjects.filter((subject) => subject !== "forms" && (subject !== "booking" || !forms.includes("booking-form"))), ...forms];
}

function sameSubject(before: Finding, after: Finding) {
  if (before.key !== after.key) return false;
  if (after.key === "deadline") return before.context.milestone === after.context.milestone;
  if (after.key === "constraints.budget") {
    const a = before.typedValue;
    const b = after.typedValue;
    if (a?.kind === "money" && b?.kind === "money") return a.scope === b.scope && a.currency === b.currency;
    return a?.kind !== "money" && b?.kind !== "money";
  }
  if (after.key === "scope.features" || after.key === "client.content") {
    const subjects = deltaSubjects(after);
    const old = deltaSubjects(before);
    return subjects.length > 0 && subjects.some((subject) => old.includes(subject));
  }
  if (after.key === "feature.auth_roles") return before.value.trim().toLowerCase() === after.value.trim().toLowerCase();
  return true;
}

function meaning(finding: Finding) {
  const subject = finding.context.subject;
  if (finding.key === "scope.features" && subject && isTaskSubject(subject) && featureObjects(finding.value).includes(subject)) {
    return subject + ":" + (/\b(?:stripe|paypal)\b/i.exec(finding.value)?.[0].toLowerCase() ?? "");
  }
  if (finding.typedValue?.kind === "flexible_timing") return "flexible";
  if (finding.typedValue && finding.typedValue.kind !== "text") return JSON.stringify(finding.typedValue);
  return finding.value.toLowerCase()
    .replace(/^(?:(?:actually|please|keep|add|include|remove|exclude|skip|use|no|an?|the)\s+)+/i, "")
    .replace(/[.!?]+$/g, "").trim();
}

export function compareScope(before: readonly Finding[], reply: string): Delta[] {
  const { findings } = extractSourceFindings(reply);
  return findings.map((finding): Delta => {
    const previous = before.filter((candidate) => sameSubject(candidate, finding));
    const confirmed = previous.filter(({ status }) => status === "Confirmed");
    if (finding.status !== "Confirmed") return { finding, previous, change: "Conflict", approvable: false };
    const matching = confirmed.filter((prior) => prior.modality === finding.modality && prior.owner === finding.owner && meaning(prior) === meaning(finding));
    if (matching.length && confirmed.length === matching.length) return { finding, previous, change: "Unchanged", approvable: false };
    const currentSubjects = deltaSubjects(finding);
    const structural = finding.key === "scope.features" || finding.key === "client.content";
    const compound = structural && confirmed.some((prior) => deltaSubjects(prior).some((subject) => !currentSubjects.includes(subject)));
    if (compound) return { finding, previous, change: "Conflict", approvable: false };
    if (!previous.length) return { finding, previous, change: "Added", approvable: true };
    if (!confirmed.length) return { finding, previous, change: "Clarified", approvable: true };
    const priorExclusion = confirmed.every(({ modality }) => modality === "excluded");
    const replacing = /\b(?:actually|instead|change|replace|remove|omit|switch|new)\b/i.test(finding.value);
    const opposite = (finding.modality === "excluded") !== priorExclusion;
    const change = opposite && !replacing ? "Conflict"
      : finding.modality === "excluded" ? "Removed"
        : priorExclusion ? "Added" : "Changed";
    return { finding, previous, change, approvable: true };
  });
}
