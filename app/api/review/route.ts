import { createReviewHandler } from "../../../lib/server/review-route";

export const runtime = "nodejs";
export const maxDuration = 30;

const review = createReviewHandler({
  getCredential: () => process.env.BRIEFREADY_LIVE === "1" ? process.env.GROQ_API_KEY?.trim() : undefined,
});

export function POST(request: Request) {
  if (process.env.BRIEFREADY_PUBLIC_DEMO === "1") {
    return Response.json({ ok: false, error: { code: "DEMO_LOCAL_ONLY", message: "This demo reviews text in your browser.", retryable: false } },
      { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return review(request);
}
