import { RequestWorkspace } from "@/components/request-workspace";
import { VerificationLab } from "@/components/verification-lab";

export const dynamic = "force-dynamic";

export default function Home() {
  const publicDemo = process.env.BRIEFREADY_PUBLIC_DEMO === "1";
  const liveReview = !publicDemo && process.env.BRIEFREADY_LIVE === "1";
  const basicReview = publicDemo || process.env.BRIEFREADY_BASIC === "1";
  return (
    <div className="mx-auto max-w-[72rem] px-5 sm:px-8 lg:px-12">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-5">
        <p className="font-semibold tracking-tight">BriefReady <span className="ml-2 border-l border-line pl-2 font-normal text-muted">ScopeProof</span></p>
        <span className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold">
          {liveReview ? "Experimental live review" : basicReview ? "Local Basic Review" : "Manual preview"}
        </span>
      </header>
      <main className="py-10 sm:py-14">
        <h1 className="font-serif text-[clamp(2rem,5.5vw,3.75rem)] leading-[1.07] tracking-tight">Review a client request</h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted">
          {liveReview || basicReview
            ? "Review the evidence, approve scope, and check a proposed implementation plan."
            : "Paste a website or web app request to preview and copy the original text. Automated review is disabled in this preview."}
        </p>
        <RequestWorkspace liveReview={liveReview} basicReview={basicReview} />
        {(basicReview || liveReview) && <VerificationLab />}
        {(basicReview || liveReview) && <footer className="mt-8 border-t border-line pt-4 text-sm text-muted">
          <a className="text-green underline" href="https://github.com/Venuvikaas/BriefReady/blob/main/docs/hackathon-evaluation.md">Evaluation methods and results</a>
        </footer>}
      </main>
    </div>
  );
}
