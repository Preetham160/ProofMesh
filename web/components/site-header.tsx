import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { getHealth } from "@/lib/health";

const PAGES = [
  { href: "/", label: "Search workbench" },
  { href: "/reliability", label: "Reliability and benchmark" },
] as const;

function Pill({ dot, children }: { dot: string; children: string }) {
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-[13px] text-muted-foreground"
    >
      <span aria-hidden className={`size-2 rounded-full ${dot}`} />
      {children}
    </p>
  );
}

/** The health of the local API when this page was loaded. */
async function ApiStatus() {
  await connection();
  const health = await getHealth();
  if (!health) return <Pill dot="bg-red-400">API unreachable at load</Pill>;
  return health.status === "ok" ? (
    <Pill dot="bg-emerald-400">API ready at load</Pill>
  ) : (
    <Pill dot="bg-amber-400">API degraded at load</Pill>
  );
}

export function SiteHeader({ current }: { current: (typeof PAGES)[number]["href"] }) {
  return (
    <header className="border-b border-border bg-well">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3 sm:px-6">
        <p className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg border border-emerald-400/30 bg-emerald-400/10">
            <ShieldCheck aria-hidden className="size-5 text-primary" />
          </span>
          <span className="leading-tight">
            <span className="block text-base font-semibold tracking-tight">ProofMesh</span>
            <span className="block text-[13px] text-muted-foreground">
              Agent Search Infrastructure
            </span>
          </span>
        </p>
        <nav aria-label="Pages" className="order-last flex w-full gap-1 md:order-none md:w-auto">
          {PAGES.map((page) => (
            <Link
              key={page.href}
              href={page.href}
              aria-current={page.href === current ? "page" : undefined}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
            >
              {page.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto">
          <Suspense fallback={<Pill dot="bg-slate-500">Checking the API</Pill>}>
            <ApiStatus />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
