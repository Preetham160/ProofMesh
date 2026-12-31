import { RotateCcw } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";

import { ComparisonView } from "@/components/compare/view";
import { PageHeader } from "@/components/page-header";
import { Notice, Skeleton } from "@/components/search/parts";
import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Comparison } from "@/lib/types";

export const metadata = { title: "Compare · ProofMesh" };

async function Compared({ searchParams }: Pick<PageProps<"/compare">, "searchParams">) {
  await connection();
  const { case: asked } = await searchParams;
  const query = typeof asked === "string" ? `?case=${encodeURIComponent(asked)}` : "";
  const answer = await api<Comparison>(`/v1/compare${query}`);
  if (!answer.ok) {
    return (
      <div className="space-y-2">
        <Notice>{answer.error}</Notice>
        <a href="/compare" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <RotateCcw aria-hidden />
          Load the first example again
        </a>
      </div>
    );
  }
  return <ComparisonView data={answer.data} />;
}

/** The shape of the result, while both configurations run. */
function Running() {
  return (
    <div className="space-y-6">
      <p role="status" className="text-sm text-muted-foreground">
        Running both configurations…
      </p>
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <>
      <SiteHeader current="/compare" />
      <main id="main" className="mx-auto w-full max-w-[80rem] flex-1 space-y-6 px-4 py-8 max-sm:space-y-4 max-sm:py-4 sm:px-6">
        <PageHeader
          eyebrow="Retrieval comparison"
          title="See what ordinary retrieval misses."
          wideOnly
        >
          Compare the same source material through ordinary extraction and ProofMesh screening: the
          same <code className="font-mono text-foreground">find</code>,{" "}
          <code className="font-mono text-foreground">inspect</code> and{" "}
          <code className="font-mono text-foreground">open</code> calls, twice.
        </PageHeader>
        <Suspense fallback={<Running />}>
          <Compared searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
