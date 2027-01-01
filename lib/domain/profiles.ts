import type { Profile, RequestedProfile } from "./schema";

const WEBSITE = /\b(?:website|landing page|marketing site|portfolio site)s?\b/i;
const SIMPLE_APP = /\b(?:web app|dashboard|internal tool|application)s?\b/i;

export function resolveProfile(source: string, requested: RequestedProfile): Profile {
  if (requested !== "auto") return requested;
  const website = WEBSITE.test(source);
  const simpleApp = SIMPLE_APP.test(source);
  if (website === simpleApp) return "general";
  return website ? "website" : "simple_app";
}
