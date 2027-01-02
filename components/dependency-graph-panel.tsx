import { affectedPlanningNodes, type DependencyGraph } from "@/lib/domain/dependency-graph";

export function DependencyGraphPanel({ graph }: { graph: DependencyGraph }) {
  const decisions = graph.nodes.filter(({ kind }) => kind === "decision");
  if (decisions.length === 0) return null;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  return (
    <section className="mt-6 border-t border-line pt-4" aria-labelledby="scope-dependency-heading">
      <h3 id="scope-dependency-heading" className="font-semibold">Scope dependency graph</h3>
      <p className="mt-1 text-sm text-muted">See which planning decisions depend on a client answer. These engineering concerns are inferred.</p>
      <div className="mt-2 grid gap-2 lg:grid-cols-3">
        {decisions.map((decision) => {
          const affected = affectedPlanningNodes(graph, decision.id);
          const supporting = graph.edges.filter(({ to, kind }) => kind === "evidence" && to === decision.id);
          return <article className="min-w-0 rounded-lg border border-line p-3 text-sm" key={decision.id}>
            <h4 className="font-semibold">{decision.label}</h4>
            <p className={"mt-1 font-medium " + (decision.state === "open" ? "text-amber-900" : "text-green")}>
              {decision.state === "open" ? affected.length + " planning concerns await an answer" : "Decision settled · planning concerns ready to review"}
            </p>
            <ul className="mt-2 space-y-1 border-l-2 border-line pl-3 text-sm">
              {affected.map((id) => {
                const dependencies = graph.edges.filter(({ to, from, kind }) => kind === "inferred" && to === id && from !== decision.id);
                return <li key={id} className="rounded-md bg-canvas px-2 py-1">
                  <p className="font-medium">{byId.get(id)?.label}</p>
                  {dependencies.length > 0 && <p className="text-xs text-muted">Depends on {dependencies.map(({ from }) => byId.get(from)?.label).join(", ")}</p>}
                </li>;
              })}
            </ul>
            {supporting.length > 0 && <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-medium">Supporting findings</summary>
              <ul className="mt-1 space-y-1">{supporting.map(({ from }) => {
                const node = byId.get(from);
                return <li key={from} className="wrap-anywhere"><span className="capitalize">{node?.state}</span> · {node?.label}</li>;
              })}</ul>
            </details>}
          </article>;
        })}
      </div>
    </section>
  );
}
