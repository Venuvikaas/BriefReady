import { z } from "zod";

const currencies = ["INR", "GBP", "EUR", "USD", "CAD", "AUD", "DOLLAR"] as const;
export const moneyValueSchema = z.strictObject({
  kind: z.literal("money"),
  currency: z.enum(currencies),
  scope: z.string().min(1).max(80),
  minimumMinor: z.int().min(0).max(100_000_000_000_000).nullable(),
  maximumMinor: z.int().min(0).max(100_000_000_000_000).nullable(),
}).refine(({ minimumMinor, maximumMinor }) => (minimumMinor !== null || maximumMinor !== null)
  && (minimumMinor === null || maximumMinor === null || minimumMinor <= maximumMinor));

export type MoneyValue = z.infer<typeof moneyValueSchema>;
export const supersededBudgetReason = "A later explicit replacement supersedes this budget.";

const currencyWord = "USD|INR|GBP|EUR|CAD|AUD|rupees?|euros?|pounds?|dollars?";
const prefix = "(?:[" + "$₹£€" + "]|\\b(?:" + currencyWord + ")\\b)";
const amount = "\\d(?:[\\d,]*\\d)?(?:\\.\\d{1,2})?(?!\\d|,\\d|\\.\\d)";
const taggedAmount = new RegExp("(?<before>" + prefix + ")\\s*(?<first>" + amount + ")|(?<second>\\b" + amount + ")\\s*(?<after>" + prefix + ")", "gi");
const rangeJoin = /\s*(?:[-–—]|to|and)\s*/iy;
const tailAmount = new RegExp("(?:(?<before>" + prefix + ")\\s*)?(?<number>" + amount + ")(?:\\s*(?<after>" + prefix + "))?", "iy");
const currencyAfterRange = new RegExp("(?<lower>\\b" + amount + ")\\s*(?<join>[-–—]|to|and)\\s*(?<upper>" + amount + ")\\s*(?<currency>" + prefix + ")", "i");

function currencyOf(token: string) {
  if (token === "₹" || /^rupees?$/i.test(token)) return "INR";
  if (token === "£" || /^pounds?$/i.test(token)) return "GBP";
  if (token === "€" || /^euros?$/i.test(token)) return "EUR";
  if (token === "$" || /^dollars?$/i.test(token)) return "DOLLAR";
  return token.toUpperCase() as MoneyValue["currency"];
}

function minorUnits(literal: string) {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(literal)) return;
  const [whole, fraction = ""] = literal.replace(/,/g, "").split(".");
  const parsed = Number(whole + fraction.padEnd(2, "0"));
  if (Number.isSafeInteger(parsed) && parsed <= 100_000_000_000_000) return parsed;
}

function budgetScope(text: string) {
  const phase = /\b(?:phase|stage|milestone)\s+([\w-]+)\b/i.exec(text)?.[0];
  const item = /\b(?:hosting|design|development|maintenance|content|licen[cs]es?|plugins?|infrastructure|copywriting|support)\b(?=\s+(?:budget|cost|spending cap|allowance))|\b(?:budget|allowance|spending cap)\s+for\s+(hosting|design|development|maintenance|content|licen[cs]es?|plugins?|infrastructure|copywriting|support)\b/i.exec(text);
  const interval = /\b(?:per month|monthly|per year|annually|annual|yearly)\b/i.exec(text)?.[0];
  const period = interval && (/month/i.test(interval) ? "monthly" : "yearly");
  const tail = /\bfor\s+(hosting|design|development|maintenance|content|licen[cs]es?|plugins?|infrastructure|copywriting|support)\b/i.exec(text)?.[1];
  return [phase ?? (item?.[1] ?? item?.[0]) ?? tail ?? "project", period].filter(Boolean).join(" ").toLowerCase();
}

export function readMoney(text: string) {
  const matches = [...text.matchAll(taggedAmount)];
  const suffix = currencyAfterRange.exec(text)?.groups;
  if (suffix && matches.length === 1 && (!/^and$/i.test(suffix.join) || /\bbetween\b/i.test(text))) {
    const minimumMinor = minorUnits(suffix.lower);
    const maximumMinor = minorUnits(suffix.upper);
    if (minimumMinor !== undefined && maximumMinor !== undefined && minimumMinor <= maximumMinor) {
      return { kind: "money", currency: currencyOf(suffix.currency), scope: budgetScope(text), minimumMinor, maximumMinor } as const;
    }
    return;
  }
  const first = matches[0];
  if (!first?.groups) return;
  const { before, first: lead, second, after } = first.groups;
  const currency = currencyOf(before ?? after);
  const initial = minorUnits(lead ?? second);
  if (initial === undefined || /(?:^|\s)-\s*(?:[$₹£€]|[A-Z]{3}\s|\d)/.test(text.slice(0, first.index + first[0].length))) return;
  const end = first.index + first[0].length;
  rangeJoin.lastIndex = end;
  const joiner = rangeJoin.exec(text);
  const between = /\bbetween\b/i.test(text);
  const joinIsRange = joiner && (!/\band\b/i.test(joiner[0]) || between);
  let minimumMinor: number | null = initial;
  let maximumMinor: number | null = initial;
  if (joinIsRange) {
    tailAmount.lastIndex = rangeJoin.lastIndex;
    const last = tailAmount.exec(text);
    if (!last?.groups) return;
    const token = last.groups.before ?? last.groups.after;
    if (token && currencyOf(token) !== currency) return;
    const upper = minorUnits(last.groups.number);
    if (upper === undefined || upper < initial || matches.length > (token ? 2 : 1)) return;
    maximumMinor = upper;
  } else {
    if (matches.length !== 1 || between || /\b(?:approximately|roughly|around|about|either|or)\b/i.test(text)) return;
    if (/\b(?:cap(?:ped)?|ceiling|at most|up to|no more than|maximum|limited to|under)\b/i.test(text)) minimumMinor = null;
    if (/\b(?:at least|minimum|no less than|starting at|over)\b/i.test(text)) maximumMinor = null;
  }
  const result = moneyValueSchema.safeParse({ kind: "money", currency, scope: budgetScope(text), minimumMinor, maximumMinor });
  return result.success ? result.data : undefined;
}

export function comparableMoney(a: MoneyValue, b: MoneyValue) {
  return a.currency === b.currency && a.scope === b.scope;
}

export function conflictingMoney(a: MoneyValue, b: MoneyValue) {
  if (!comparableMoney(a, b)) return false;
  if (a.minimumMinor === null && b.minimumMinor === null) return a.maximumMinor !== b.maximumMinor;
  if (a.maximumMinor === null && b.maximumMinor === null) return a.minimumMinor !== b.minimumMinor;
  return (a.maximumMinor ?? Infinity) < (b.minimumMinor ?? 0) || (b.maximumMinor ?? Infinity) < (a.minimumMinor ?? 0);
}
