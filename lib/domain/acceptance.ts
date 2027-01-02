import { z } from "zod";
import type { Finding } from "./review.ts";
import { findingSubjects, scopeApproval } from "./scope-approval.ts";
import { taskSubjectLabels, type TaskSubject } from "./scope-terms.ts";

export const criterionTextSchema = z.strictObject({
  given: z.string().trim().min(3).max(400),
  when: z.string().trim().min(3).max(400),
  then: z.string().trim().min(3).max(400),
});
export type CriterionText = z.infer<typeof criterionTextSchema>;
export type CriterionProposal = {
  id: string;
  template: string;
  findingId: string;
  dependencyIds: string[];
  title: string;
  text: CriterionText;
  question?: string;
  basis: string;
};
export type CriterionEdit = CriterionProposal & { status: "approved" | "rejected" };
type ProposalText = { template: string; text: CriterionText; question?: string; dependencies?: Finding[] };

function subjectTests(finding: Finding, subject: TaskSubject, rows: readonly Finding[], approvals: readonly string[]): ProposalText[] {
  const required = finding.modality === "required";
  if ((subject === "contact-form" || subject === "enquiry-form") && required && finding.owner === "builder") {
    const form = taskSubjectLabels[subject].toLowerCase();
    const routing = rows.filter((row) => row.key === "feature.form_destination" && row.status === "Confirmed"
      && row.modality === "required" && scopeApproval(row, approvals) !== "unreviewed");
    const destination = routing.length === 1 ? routing[0] : undefined;
    return [
      { template: "form-available", text: { given: "The reviewed project is open.", when: "A visitor accesses the agreed form location.", then: "The " + form + " is available for use." } },
      { template: "form-delivery", text: { given: "A visitor has a valid " + form + " submission.", when: "The visitor submits the form.",
        then: destination ? "The submission reaches the recipient in the approved routing requirement." : "The submission reaches the client-confirmed recipient." },
        ...(destination ? { dependencies: [destination] } : { question: "Who should receive the submissions? Approve the routing finding first." }) },
    ];
  }
  if (subject === "gallery" && required && finding.owner === "builder") {
    return [{ template: "gallery-visible", text: { given: "The reviewed project is open.", when: "A visitor opens the agreed gallery.", then: "The gallery displays its agreed images." } }];
  }
  if (subject === "payments" && finding.modality === "excluded") {
    return [{ template: "payments-excluded", text: { given: "A visitor uses the agreed website or app.", when: "The visitor reviews the available actions.", then: "The visitor cannot initiate or complete an online payment." } }];
  }
  if (subject === "reservation-approval" && required && finding.owner === "builder") {
    return [{ template: "staff-approval", text: { given: "A visitor has submitted a reservation request.", when: "The request is checked before staff approval.", then: "The reservation remains pending until authorized staff approve it." } }];
  }
  if (subject === "client-images" && required && finding.owner === "client") {
    return [{ template: "agreed-images", text: { given: "The agreed client images are available.", when: "The agreed image placements are reviewed.", then: "The published images use the supplied assets in those placements." } }];
  }
  return [];
}

export function proposeCriteria(findings: readonly Finding[], approvals: readonly string[]): CriterionProposal[] {
  return findings.flatMap((finding) => {
    if (finding.status !== "Confirmed") return [];
    const subjects = findingSubjects(finding);
    const supportedTests = subjects.flatMap((subject) => subjectTests(finding, subject, findings, approvals));
    return supportedTests.map(({ template, text, question, dependencies = [] }): CriterionProposal => ({
      id: finding.id + "/" + template,
      template,
      findingId: finding.id,
      dependencyIds: dependencies.map(({ id }) => id),
      title: template === "form-delivery" ? "Form delivery" : template === "form-available" ? "Form availability" :
        template === "gallery-visible" ? "Gallery contents" : template === "payments-excluded" ? "Payments exclusion" :
          template === "staff-approval" ? "Staff-approved reservations" : "Client-provided images",
      text,
      question,
      basis: JSON.stringify([text, question, ...[finding, ...dependencies].map(({ id, value, status, modality, owner, provenance }) =>
        [id, value, status, modality, owner, provenance])]),
    }));
  });
}

export function currentCriteria(findings: readonly Finding[], approvals: readonly string[], edits: Readonly<Record<string, CriterionEdit>>) {
  const proposals = proposeCriteria(findings, approvals);
  const active = new Set(proposals.map(({ id }) => id));
  const scoped = (id: string) => {
    const row = findings.find((finding) => finding.id === id);
    return row !== undefined && scopeApproval(row, approvals) !== "unreviewed";
  };
  return [
    ...proposals.map((proposal) => {
      const edit = edits[proposal.id];
      const canApprove = !proposal.question && [proposal.findingId, ...proposal.dependencyIds].every(scoped);
      const fresh = edit?.basis === proposal.basis;
      const status = edit && (!fresh || (edit.status === "approved" && !canApprove)) ? "stale" as const : edit?.status ?? "proposed" as const;
      return { ...proposal, text: edit?.text ?? proposal.text, status, canApprove, current: true };
    }),
    ...Object.values(edits).filter(({ id }) => !active.has(id)).map((edit) => ({
      ...edit, status: "stale" as const, canApprove: false, current: false,
    })),
  ];
}
