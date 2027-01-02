import type { Finding } from "./review.ts";
import { featureObjects, isTaskSubject, mentionedTaskSubjects, type TaskSubject } from "./scope-terms.ts";

export function scopeApproval(finding: Finding, approved: readonly string[]) {
  const { provenance } = finding;
  if (finding.status !== "Confirmed") return "unreviewed";
  if (provenance.kind === "client_attested" && finding.reviewState === "reviewed") return "attested";
  if ((provenance.kind === "user_source" && finding.reviewState === "reviewed")
    || (provenance.kind === "rule_source" && approved.includes(finding.id))) return "reviewed";
  return "unreviewed";
}

export function findingSubjects(finding: Finding): TaskSubject[] {
  if (finding.key === "feature.form_destination") return ["contact-routing"];
  if (finding.key === "client.content") {
    return mentionedTaskSubjects(finding.value).includes("client-images") ? ["client-images"] : [];
  }
  if (finding.key !== "scope.features") return [];
  if (finding.context.subject && isTaskSubject(finding.context.subject)) return [finding.context.subject];
  return featureObjects(finding.value);
}
