import { GitCompareArrows } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/search/parts";
import { Specimen } from "@/components/search/specimen";
import { Workbench } from "@/components/search/workbench";
import { SiteHeader } from "@/components/site-header";
import { SystemStatus } from "@/components/system-status";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <>
      <SiteHeader current="/" />
      <main id="main" className="mx-auto w-full max-w-[80rem] flex-1 space-y-7 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Agent trust infrastructure"
          title={
            <>
              Search smarter. <br className="hidden sm:block" />
              Screen what your agents read.
            </>
          }
          aside={
            <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
              <Specimen />
            </Suspense>
          }
          actions={
            <>
              <Link href="/compare" className={buttonVariants({ variant: "outline" })}>
                <GitCompareArrows aria-hidden />
                Compare with ordinary search
              </Link>
              <span className="text-[13px] text-subtle">
                A heuristic screen: instructions written in plain sight can get through.
              </span>
            </>
          }
        >
          Retrieve useful information, inspect suspicious content, and give agents better
          visibility into the sources they consume.
        </PageHeader>

        <Workbench />

        <details className="group overflow-hidden rounded-xl border border-border">
          <summary className="px-5 py-3 text-[13px] font-medium text-muted-foreground hover:text-foreground focus-visible:-outline-offset-2">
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
