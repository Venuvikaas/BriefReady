import { checkCandidateEnvelope } from "./candidate-review.ts";
import type { Evidence } from "./evidence.ts";
import { MAX_CANDIDATES } from "./schema.ts";
import { extractSourceFindings, scopeSubjects } from "./source-claims.ts";

function overlaps(first: Evidence, second: Evidence) {
  return first.start < second.end && second.start < first.end;
}

export function reconcileFindings(source: string, envelope: unknown) {
  const local = extractSourceFindings(source);
  const proposed = checkCandidateEnvelope(source, envelope, "release");
  const findings = [...local.findings];
  let capped = local.capped;

  for (const row of proposed.rows) {
    const first = row.evidence[0];
    const subject = scopeSubjects(row.value, row.key);
    const existing = findings.some((finding) => {
      if (!("spans" in finding.provenance)) return false;
      if (finding.value === row.value && finding.key === row.key) return true;
      if (!finding.provenance.spans.some((span) => overlaps(span, first))) return false;
      return finding.key === row.key || (row.key === "scope.features" && (
        finding.key === "goal" || scopeSubjects(finding.value, finding.key).some((item) => subject.includes(item))));
    });
    if (existing) continue;
    if (findings.length >= MAX_CANDIDATES) {
      capped = true;
      break;
    }
    // An exact quote is required, and only independently interpreted source rules confirm a fact.
    findings.push({ id: `suggestion-${row.index + 1}`, key: row.key, category: row.category,
      context: { milestone: row.context.milestone }, value: first.quote,
      status: "Unclear", owner: "unspecified", modality: "uncertain",
      provenance: { kind: "machine_source", spans: row.evidence }, reviewState: "needs_review",
      reason: "Automated suggestion. Confirm the meaning against the original request." });
  }
  return { findings, usable: proposed.valid && (proposed.rows.length > 0 || proposed.issueCount === 0), partial: proposed.partial || capped };
}
