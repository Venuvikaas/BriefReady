const terms = {
  "contact-form": "contact forms?",
  "enquiry-form": "(?:enquiry|inquiry) forms?",
  "booking-form": "(?:booking|reservation|reservation request) forms?",
  "gallery": "(?:photo )?galler(?:y|ies)|photo grids?",
  "payments": "(?:online |card |digital )?payments?|checkouts?|card processing|billing|stripe(?: payments?)?|paypal(?: payments?)?",
  "sign-in": "(?:user |member |customer )?accounts?|(?:user )?log[ -]?in|(?:user )?sign[ -]?in|authentication|sso",
  "admin-dashboard": "(?:admin|administration) (?:dashboard|panel|console)",
  "instant-booking": "instant(?:ly confirmed)? (?:bookings?|reservations?)|automatic (?:booking|reservation) confirmation",
  "reservation-approval": "(?:staff[ -]approved|manually approved) (?:bookings?|reservations?)|(?:booking |reservation )?requests? (?:that )?staff approve",
  "online-booking": "online (?:bookings?|reservations?)|(?:bookings?|reservations?)",
  "contact-routing": "(?:contact |enquiry )?form routing|(?:submission|enquiry) delivery",
  "client-images": "(?:client[ -]provided )?(?:images?|photos?|photographs?|pictures?|headshots?)",
  "blog": "blogs?",
  "calendar": "(?:events? )?calendars?|timetables?",
  "search": "(?:site )?search(?: bar| function)?",
  "map": "(?:site |location )?maps?",
  "video": "(?:embedded )?videos?|video players?",
  "notifications": "notifications?|(?:email|sms) (?:notifications?|reminders?|alerts?|updates?)",
  "shopping-cart": "shopping carts?|shopping baskets?",
} as const;

export type TaskSubject = keyof typeof terms;
export const taskSubjects = Object.keys(terms) as TaskSubject[];
export const taskSubjectLabels: Record<TaskSubject, string> = {
  "contact-form": "Contact form", "enquiry-form": "Enquiry form", "booking-form": "Booking form",
  gallery: "Gallery", payments: "Online payments", "sign-in": "User sign-in", "admin-dashboard": "Admin dashboard",
  "instant-booking": "Instant booking", "reservation-approval": "Staff-approved reservations", "online-booking": "Online booking",
  "contact-routing": "Form routing", "client-images": "Client images", blog: "Blog", calendar: "Calendar",
  search: "Search", map: "Map", video: "Video", notifications: "Notifications", "shopping-cart": "Shopping cart",
};

const termEntries = (Object.entries(terms) as [TaskSubject, string][]).map(([subject, pattern]) => ({
  subject, word: new RegExp("\\b(?:" + pattern + ")\\b", "i"),
  noun: new RegExp("^(?:(?:an?|the) )?(?:" + pattern + ")$", "i"),
}));
const projectWith = /^(?:(?:please )?(?:build|create|make|develop|design)|(?:we|i) (?:need|want|would like))\b[^.!?]*?\b(?:site|website|web app|dashboard|application|internal tool)\b[^.!?]*?\b(?:with|without)\s+/i;
const directive = /^(?:[-•]\s*|[\p{Extended_Pictographic}\uFE0F]+\s*)*(?:actually,?\s+)?(?:please\s+)?(?:(?:add|build|create|include|enable|implement|provide|support|show|display|embed|offer|use|keep|integrate|remove|omit|skip|exclude|leave out)\s+|(?:no|without|do not (?:add|allow|include|enable|build|implement|offer|use))\s+|(?:required|optional|excluded|out of scope)\s*:\s*)/iu;

function clean(value: string) {
  return value.trim().replace(/[.!]+$/, "").replace(/\s+/g, " ");
}

export function isTaskSubject(value: string): value is TaskSubject {
  return Object.hasOwn(terms, value);
}

export function mentionedTaskSubjects(text: string): TaskSubject[] {
  const matches = termEntries.filter(({ word }) => word.test(text)).map(({ subject }) => subject);
  // Specific booking terms are separate from the generic booking capability.
  return matches.includes("online-booking") && matches.some((item) => item === "booking-form" || item === "instant-booking" || item === "reservation-approval")
    ? matches.filter((item) => item !== "online-booking") : matches;
}

export function exactTaskSubject(value: string): TaskSubject | undefined {
  return termEntries.find(({ noun }) => noun.test(clean(value)))?.subject;
}

export function featureObjects(text: string): TaskSubject[] {
  const normalized = clean(text.replace(/^(?:[-•]\s*|[\p{Extended_Pictographic}\uFE0F]+\s*)+/u, ""));
  const project = normalized.match(projectWith);
  const command = normalized.match(directive);
  if (!project && !command) return [];
  const objects = normalized.slice((project ?? command)![0].length);
  const excluded = /^(?:please )?(?:no|without|remove|omit|exclude|skip|leave out|do not)\b/i.test(normalized)
    || /\bwithout\s*$/i.test(project?.[0] ?? "");
  const pieces = objects.split(excluded ? /\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)\s*/i : /\s*(?:,\s*(?:and\s+)?|\s+and\s+)\s*/i);
  const subjects = pieces.map(exactTaskSubject);
  return subjects.every((subject) => subject !== undefined) ? [...new Set(subjects)] as TaskSubject[] : [];
}

export type TaskOperation = "implement" | "remove" | "verify";

export function readTaskDescription(description: string): { operation: TaskOperation; subject: TaskSubject; vendor?: string; expectAbsent: boolean } | undefined {
  const words = clean(description);
  const match = /^(?:(?:add|build|create|implement|enable|include|integrate|provide)\s+(?<implement>.+)|(?:remove|disable|omit)\s+(?<remove>.+)|(?:verify|test)(?<absence>\s+no)?\s+(?<verify>.+))$/i.exec(words)?.groups;
  if (!match) return;
  const operation = (["implement", "remove", "verify"] as const).find((item) => match[item]);
  if (!operation) return;
  const subject = exactTaskSubject(match[operation]);
  if (subject) return { operation, subject, vendor: /\b(?:stripe|paypal)\b/i.exec(match[operation])?.[0].toLowerCase(), expectAbsent: Boolean(match.absence) };
}
