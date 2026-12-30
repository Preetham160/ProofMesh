import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Workbench } from "@/components/search/workbench";
import { SystemStatus } from "@/components/system-status";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <ShieldCheck aria-hidden className="size-4 text-emerald-400" />
            ProofMesh
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            A trustworthy search engine for AI agents.
          </h1>
        </div>
        <nav className="flex gap-4 text-sm">
          <Link href="/reliability" className="underline-offset-4 hover:underline">
            Reliability and benchmark
          </Link>
        </nav>
      </header>

      <Workbench />

      <details className="overflow-hidden rounded-xl border border-border bg-card">
        <summary className="cursor-pointer px-5 py-3 text-sm font-medium">System status</summary>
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
  );
}
