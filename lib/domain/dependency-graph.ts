import type { Finding, Review } from "./review.ts";
import { findingSubjects, scopeApproval } from "./scope-approval.ts";

type GraphNode =
  | { id: string; kind: "decision"; state: "open" | "settled"; label: string; decisionId: string }
  | { id: string; kind: "requirement"; state: "approved" | "unreviewed"; label: string; findingId: string }
  | { id: string; kind: "planning"; state: "waiting" | "reviewable"; label: string };
export type GraphEdge = { from: string; to: string; kind: "inferred" | "evidence" };
export type DependencyGraph = { nodes: GraphNode[]; edges: GraphEdge[] };
type Context = Pick<Review, "decisions" | "findings" | "witnesses">;

const booking = /\b(?:book(?:ing)? (?:a |an )?(?:slot|tour|visit|table|appointment)|(?:online|staff[ -]approved|manually approved|instant) (?:bookings?|reservations?)|booking forms?|reservation (?:request|system|feature))\b/i;
const login = /\b(?:login|sign[ -]?in|authentication|accounts?|roles?|permissions?)\b/i;
const content = /\b(?:images?|photos?|copy|content|logo|bios|brand assets)\b/i;

const templates = [
  { key: "booking", decisionId: "scope.features", label: "Booking mechanism",
    matches: (finding: Finding) => finding.key === "scope.features" && booking.test(finding.value),
    blockedBy: "online-booking", nodes: ["Reservation data", "Booking interface", "Confirmation workflow", "Booking acceptance checks"],
    connections: [[-1, 0], [-1, 1], [0, 2], [1, 2], [2, 3]] },
  { key: "roles", decisionId: "feature.auth_roles", label: "Access roles",
    matches: (finding: Finding) => finding.key === "feature.auth_roles" || finding.key === "scope.features" && login.test(finding.value),
    blockedBy: "sign-in", nodes: ["Permission map", "Interface access", "Action-level permissions", "Access checks"],
    connections: [[-1, 0], [0, 1], [0, 2], [1, 3], [2, 3]] },
  { key: "content", decisionId: "client.content", label: "Content ownership",
    matches: (finding: Finding) => finding.key === "client.content" && content.test(finding.value),
    blockedBy: undefined, nodes: ["Asset handover", "Page content placement", "Content review", "Launch readiness"],
    connections: [[-1, 0], [0, 1], [0, 2], [1, 3], [2, 3]] },
] as const;

export function buildDependencyGraph(review: Context, approvals: readonly string[] = []): DependencyGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  for (const template of templates) {
    const decision = review.decisions.find(({ id }) => id === template.decisionId);
    if (!decision || decision.applicability === "not_applicable") continue;
    const relevant = review.findings.filter(template.matches);
    const active = relevant.filter(({ modality }) => modality !== "excluded");
    const excluded = review.findings.some((finding) => finding.status === "Confirmed" && finding.modality === "excluded"
      && findingSubjects(finding).some((subject) => subject === template.blockedBy));
    const witnessed = review.witnesses.some(({ decisionId, differingChoice }) => decisionId === template.decisionId
      && (template.key !== "booking" || /booking|reservation/i.test(differingChoice)));
    if (excluded || (!active.length && !witnessed)) continue;
    const root = template.key + ":decision";
    const settled = decision.status === "Confirmed" || (template.key === "booking" && active.some(({ status, value }) =>
      status === "Confirmed" && /\b(?:staff[ -]approved|staff approve|manual(?:ly)? approv\w*|instant(?:ly confirmed)? (?:booking|reservations?)|live availability)\b/i.test(value)));
    nodes.push({ id: root, kind: "decision", state: settled ? "settled" : "open", label: template.label, decisionId: decision.id });
    for (const finding of active.filter(({ status }) => status === "Confirmed").slice(0, 3)) {
      const id = template.key + ":finding:" + finding.id;
      nodes.push({ id, kind: "requirement", state: scopeApproval(finding, approvals) === "unreviewed" ? "unreviewed" : "approved",
        label: finding.value, findingId: finding.id });
      edges.push({ from: id, to: root, kind: "evidence" });
    }
    const planningId = (index: number) => index < 0 ? root : template.key + ":planning:" + index;
    for (const [index, label] of template.nodes.entries()) nodes.push({ id: planningId(index), kind: "planning", state: settled ? "reviewable" : "waiting", label });
    for (const [from, to] of template.connections) edges.push({ from: planningId(from), to: planningId(to), kind: "inferred" });
  }
  return { nodes, edges };
}

export function affectedPlanningNodes(graph: DependencyGraph, start: string) {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const visited = new Set([start]);
  const queue = [start];
  const affected: string[] = [];
  for (let index = 0; index < queue.length; index++) {
    for (const edge of graph.edges) {
      if (edge.kind !== "inferred" || edge.from !== queue[index] || visited.has(edge.to) || !nodeById.has(edge.to)) continue;
      visited.add(edge.to);
      queue.push(edge.to);
      if (nodeById.get(edge.to)?.kind === "planning") affected.push(edge.to);
    }
  }
  return affected;
}

export function dependencyImpact(graph: DependencyGraph) {
  return new Map(graph.nodes.flatMap((node) => node.kind === "decision" && node.state === "open"
    ? [[node.decisionId, affectedPlanningNodes(graph, node.id)] as const] : []));
}
