import { createReviewHandler } from "../../../lib/server/review-route";

export const runtime = "nodejs";
export const maxDuration = 30;

export const POST = createReviewHandler({
  getCredential: () => process.env.BRIEFREADY_LIVE === "1" ? process.env.GROQ_API_KEY?.trim() : undefined,
});
