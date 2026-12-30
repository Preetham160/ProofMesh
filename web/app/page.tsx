import { ShieldCheck } from "lucide-react";
import { Suspense } from "react";

import { SystemStatus } from "@/components/system-status";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-10 px-6 py-16">
      <header className="space-y-3">
        <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <ShieldCheck aria-hidden className="size-4 text-emerald-400" />
          ProofMesh
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          A trustworthy search engine for AI agents.
        </h1>
      </header>

      <section
        aria-labelledby="status-heading"
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <h2
          id="status-heading"
          className="border-b border-border px-5 py-3 text-sm font-medium"
        >
          System status
        </h2>
        <Suspense
          fallback={
            <p role="status" className="px-5 py-4 text-sm text-muted-foreground">
              Checking the API…
            </p>
          }
        >
          <SystemStatus />
        </Suspense>
      </section>
    </main>
  );
}
