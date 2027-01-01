import type { Candidate } from "./schema.ts";

type DateHint = Extract<Candidate["valueHint"], { kind: "calendar_date" }>;
type CountHint = Extract<Candidate["valueHint"], { kind: "count" }>;

const months = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const monthPattern = months.map((month) => month.length > 3 ? month.slice(0, 3) + "(?:" + month.slice(3) + ")?" : month).join("|");
const day = "\\b(\\d{1,2})(?:st|nd|rd|th)?";
const year = "(?:(?:,\\s*|\\s+)(\\d{4}))?\\b";

function validDate(day: number, month: number, year?: number): boolean {
  const leapYear = year ?? 2000;
  const leap = leapYear % 4 === 0 && (leapYear % 100 !== 0 || leapYear % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1] && (year === undefined || year >= 1);
}

function monthNumber(text: string) {
  const prefix = text.slice(0, 3).toLowerCase();
  return months.findIndex((month) => month.startsWith(prefix)) + 1;
}

export function explicitDates(text: string): DateHint[] {
  const dates: DateHint[] = [];
  const dayFirst = new RegExp(day + "\\s+(" + monthPattern + ")\\.?" + year, "gi");
  const monthFirst = new RegExp("\\b(" + monthPattern + ")\\.?\\s+" + day + year, "gi");
  const isoDate = /\b(\d{4})-(\d{2})-(\d{2})\b/g;

  function add(day: number, month: number, year?: number) {
    if (!validDate(day, month, year)) return;
    if (dates.some((date) => date.day === day && date.month === month && date.year === year)) return;
    dates.push({ kind: "calendar_date", day, month, year });
  }

  for (const match of text.matchAll(dayFirst)) add(Number(match[1]), monthNumber(match[2]), match[3] ? Number(match[3]) : undefined);
  for (const match of text.matchAll(monthFirst)) add(Number(match[2]), monthNumber(match[1]), match[3] ? Number(match[3]) : undefined);
  for (const match of text.matchAll(isoDate)) add(Number(match[3]), Number(match[2]), Number(match[1]));
  return dates;
}

const wordCounts = ["single", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const countPattern = new RegExp("\\b(\\d{1,4}|" + wordCounts.join("|") + ")(?:\\s+|[-‑])(pages?|screens?)\\b", "gi");

export function explicitCounts(text: string): CountHint[] {
  const singleScope = /\b(?:the|our) only (page|screen) (?:is|will be)\b/i.exec(text);
  if (singleScope) return [{ kind: "count", count: 1, unit: /^page/i.test(singleScope[1]) ? "pages" : "screens" }];
  return [...text.matchAll(countPattern)].flatMap((match) => {
    const word = wordCounts.indexOf(match[1].toLowerCase());
    const count = word === -1 ? Number(match[1]) : Math.max(1, word);
    if (count < 1 || count > 1_000) return [];
    return [{ kind: "count", count, unit: /^page/i.test(match[2]) ? "pages" : "screens" }];
  });
}

export const rangeOrBound = /\b\d+\s*(?:[-–—]|to|or)\s*\d+\b|\b(?:at least|at most|up to|minimum of|maximum of|between)\b/i;
export const flexibleTiming = /\b(?:no (?:fixed |hard )?deadline|(?:deadline|timing|schedule|date|delivery) (?:is |are )?flexible|whenever (?:you can|ready))\b/i;
