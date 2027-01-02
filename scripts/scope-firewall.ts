import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { parseArgs } from "node:util";
import { MAX_PLAN_LENGTH, parseTaskPlan, validateTaskPlan } from "../lib/domain/scope-firewall.ts";
import type { ManifestRequirement } from "../lib/domain/scope-manifest.ts";

type Report = Awaited<ReturnType<typeof validateTaskPlan>>;

const MAX_MANIFEST_BYTES = 4 * 1024 * 1024;
const MAX_PLAN_BYTES = 3 * MAX_PLAN_LENGTH + 3;
const usage = [
  "Usage",
  "  npm run scope:check -- [--json] <scope-manifest.json> <task-plan.json>",
  "",
  "Check a proposed plan against an exported scope manifest.",
  "  --json       Write the validation report as JSON.",
  "  -h, --help   Show this help.",
  "",
  "Exit 0  All tasks are authorized.",
  "Exit 1  At least one task needs review, or the plan is stale.",
  "Exit 2  The invocation, input files or manifest could not be validated.",
].join("\n");

async function readInput(path: string, limit: number) {
  const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const info = await file.stat();
    if (!info.isFile()) throw new Error(`${path} must be a regular file.`);
    if (info.size > limit) throw new Error(`${path} exceeds the ${limit}-byte input limit.`);

    // The extra byte detects growth without reading past the bounded buffer.
    const contents = Buffer.alloc(info.size + 1);
    let offset = 0;
    while (offset < contents.length) {
      const { bytesRead } = await file.read(contents, offset, contents.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== info.size) throw new Error(`${path} changed while it was being read. Try again.`);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(contents.subarray(0, offset));
    } catch {
      throw new Error(`${path} must contain valid UTF-8.`);
    }
  } finally {
    await file.close();
  }
}

async function checkPlan(manifestPath: string, planPath: string): Promise<Report> {
  const manifestText = await readInput(manifestPath, MAX_MANIFEST_BYTES);
  let manifest: unknown;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    return { error: "The scope manifest file does not contain valid JSON.", results: [] };
  }
  const parsed = parseTaskPlan(await readInput(planPath, MAX_PLAN_BYTES));
  if ("error" in parsed) return { error: parsed.error, results: [] };
  return validateTaskPlan(manifest, parsed.plan);
}

function terminalText(value: string) {
  return value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (character) => `\\u{${character.codePointAt(0)!.toString(16)}}`);
}

function evidenceLines({ id, evidence }: ManifestRequirement) {
  const location = ({ documentId, start, end }: { documentId: string; start: number; end: number }) => `${documentId}[${start}..${end}]`;
  if (evidence.kind === "source") {
    return evidence.spans.map((span) => `  ${id}  ${location(span)}  ${terminalText(JSON.stringify(span.quote))}`);
  }
  if (evidence.kind === "attested") {
    const span = evidence.span ? `  ${location(evidence.span)}` : "";
    return [`  ${id}  Attested client answer${span}  ${terminalText(JSON.stringify(evidence.answer))}`];
  }
  return [`  ${id}  ${terminalText(evidence.note)}`];
}

function printReport(report: Report, json: boolean) {
  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  if (report.error) console.error(terminalText(report.error));
  for (const { task, status, reason, evidence, decision, next } of report.results) {
    console.log([
      `${status}  ${task.id}  ${terminalText(JSON.stringify(task.description))}`,
      `  ${terminalText(reason)}`,
      ...evidence.flatMap(evidenceLines),
      ...(decision ? [`  Open decision  ${terminalText(decision.label)}. ${terminalText(decision.reason)}`] : []),
      `  Next  ${terminalText(next)}`,
    ].join("\n"));
  }
}

async function run() {
  let json = false;
  try {
    const { values, positionals } = parseArgs({
      options: { help: { type: "boolean", short: "h" }, json: { type: "boolean" } },
      allowPositionals: true,
    });
    json = values.json ?? false;
    if (values.help) {
      console.log(usage);
      return 0;
    }
    if (positionals.length !== 2) throw new Error("Provide a scope manifest and a task plan. Run with --help for usage.");

    const report = await checkPlan(positionals[0], positionals[1]);
    printReport(report, json);
    if (report.stale) return 1;
    if (report.error) return 2;
    return report.results.every(({ status }) => status === "Authorized") ? 0 : 1;
  } catch (error) {
    printReport({ error: error instanceof Error ? error.message : String(error), results: [] }, json);
    return 2;
  }
}

process.exitCode = await run();
