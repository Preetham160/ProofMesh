import { Suspense } from "react";

import { Workbench } from "@/components/search/workbench";
import { SiteHeader } from "@/components/site-header";
import { SystemStatus } from "@/components/system-status";

export default function Home() {
  return (
    <>
      <SiteHeader current="/" />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-7 sm:px-6">
        <div className="space-y-2">
          <p className="text-sm font-medium text-primary">
            A trustworthy search engine for AI agents.
          </p>
          <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            Search smarter. Screen what your agents read.
          </h1>
          <p className="max-w-3xl text-base leading-7 text-muted-foreground">
            An agent-first search engine that retrieves relevant evidence, screens hidden
            instructions and preserves source provenance. The screen is a heuristic, not full
            protection.
          </p>
        </div>

        <Workbench />

        <details className="overflow-hidden rounded-xl border border-border bg-card">
          <summary className="cursor-pointer px-5 py-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            System status
          </summary>
          <Suspense
            fallback={
              <p role="status" className="px-5 py-4 text-sm text-muted-foreground">
                Checking the API…
              </p>
            }
          >
            <SystemStatus />
          </Suspense>
        </details>
      </main>
    </>
  );
}
