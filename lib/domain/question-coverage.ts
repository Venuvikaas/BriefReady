import { deriveQuestions } from "./decisions.ts";
import type { Decision, Question } from "./review.ts";

export type RankingMethod = "singleton" | "static" | "greedy";
type RankedQuestion = { question: Question; newCoverage: string[]; gain: number; downstream: number };

function candidatePool(decisions: readonly Decision[], method: RankingMethod, specific?: ReadonlyMap<string, string>): Question[] {
  const questions = deriveQuestions(decisions).map((question) => ({
    ...question, text: specific?.get(question.covers[0]) ?? question.text,
  }));
  if (method === "singleton") return questions;
  const available = new Set(questions.flatMap(({ covers }) => covers));
  const pairs = [
    { id: "ask-complete-scope", covers: ["scope.pages_or_screens", "scope.features"],
      text: "Which pages or screens and required features make up the full scope, and what is excluded?" },
    { id: "ask-draft-and-launch", covers: ["deadline:draft", "deadline:launch"],
      text: "What dates or timing flexibility apply to the draft and final launch?" },
  ];
  if (specific) pairs.push(
    { id: "ask-work-and-acceptance", covers: ["scope.features", "acceptance"], text: "Which features must be delivered, and what should the finished work do for you to approve it?" },
    { id: "ask-inputs-and-delivery", covers: ["client.content", "deadline:delivery"], text: "Who will supply the remaining content and when, and when does the finished work need to be delivered?" },
    { id: "ask-budget-and-platform", covers: ["constraints.budget", "constraints.platform"], text: "What spending limit and hosting or platform requirements should we work within?" },
  );
  for (const question of pairs) {
    if (question.covers.every((id) => available.has(id) && !specific?.has(id))) questions.push({ ...question, origin: "template", coverageVerified: true });
  }
  return questions;
}

export function planQuestions(decisions: readonly Decision[], method: RankingMethod = "greedy", edits: Readonly<Record<string, string>> = {},
  specific?: ReadonlyMap<string, string>, impact?: ReadonlyMap<string, readonly string[]>) {
  const weights = new Map(decisions.filter(({ status, applicability }) => status !== "Confirmed" && applicability !== "not_applicable")
    .map(({ id, weight }) => [id, weight]));
  const uncovered = new Set(weights.keys());
  const candidates = candidatePool(decisions, method, specific);
  const selected: RankedQuestion[] = [];
  const remaining = new Map(candidates.map((question) => [question.id, question]));
  const weight = (id: string) => weights.get(id) ?? 0;
  const affected = (ids: string[]) => new Set(ids.flatMap((id) => impact?.get(id) ?? [])).size;

  const edited = (question: Question): Question => edits[question.id]
    ? { ...question, text: edits[question.id], covers: [], origin: "custom", coverageVerified: false } : question;
  const push = (question: Question) => {
    const newCoverage = question.covers.filter((id) => uncovered.has(id));
    for (const id of newCoverage) uncovered.delete(id);
    selected.push({ question, newCoverage, gain: newCoverage.reduce((sum, id) => sum + weight(id), 0), downstream: affected(newCoverage) });
    remaining.delete(question.id);
  };

  if (Object.keys(edits).length > 0) {
    const original = planQuestions(decisions, method, {}, specific, impact).selected;
    for (const { question } of original) {
      if (edits[question.id]) push(edited(question));
    }
  }

  const priority = (question: Question) => Math.max(0, ...question.covers.map(weight));
  while (selected.length < 5 && remaining.size > 0) {
    const ordered = [...remaining.values()].map(edited).map((question) => {
      const covered = question.covers.filter((id) => uncovered.has(id));
      return { question, gain: covered.reduce((sum, id) => sum + weight(id), 0), critical: covered.filter((id) => weight(id) === 3).length, downstream: affected(covered) };
    });
    ordered.sort((a, b) => method === "greedy" ? b.gain - a.gain || b.critical - a.critical || b.downstream - a.downstream
      || a.question.text.length - b.question.text.length || a.question.id.localeCompare(b.question.id)
      : priority(b.question) - priority(a.question) || a.question.id.localeCompare(b.question.id));
    const next = ordered[0];
    if (method === "greedy" && next.gain === 0) break;
    push(next.question);
  }

  return { selected, uncoveredCritical: [...uncovered].filter((id) => weight(id) === 3),
    remaining: candidates.filter(({ id }) => remaining.has(id)).map(edited) };
}
