import { GitCompareArrows, Route, Search, Gauge } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Mark } from "@/components/brand";
import { getHealth } from "@/lib/health";

const PAGES = [
  { href: "/", label: "Search", Icon: Search },
  { href: "/compare", label: "Compare", Icon: GitCompareArrows },
  { href: "/workflow", label: "Workflow", Icon: Route },
  { href: "/reliability", label: "Reliability", Icon: Gauge },
] as const;

type Page = (typeof PAGES)[number]["href"];

function Status({ dot, children }: { dot: string; children: string }) {
  return (
    <p role="status" className="flex items-center gap-2 font-mono text-xs whitespace-nowrap text-subtle">
      <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
      {children}
    </p>
  );
}

/** The health of the local API when this page was loaded. */
async function ApiStatus() {
  await connection();
  const health = await getHealth();
  if (!health) return <Status dot="bg-destructive">API unreachable at load</Status>;
  return health.status === "ok" ? (
    <Status dot="bg-success">API ready at load</Status>
  ) : (
    <Status dot="bg-warning">API degraded at load</Status>
  );
}

/** Only on the public demo, so that what is switched off there is not read as broken. */
async function DemoNote() {
  await connection();
  if (!process.env.PROOFMESH_PUBLIC_HOST) return null;
  return (
    <p className="border-b border-border bg-muted px-4 py-2 text-center text-xs text-subtle">
      Public demo on fictional pages. Live web search, the agent and GitHub reports are switched off
      here, so Produck shows as unreachable.
    </p>
  );
}

/** Top bar on wide screens; on a phone the same four pages sit under the thumb. */
export function SiteHeader({ current }: { current: Page }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[80rem] items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-3 rounded-lg">
            <Mark />
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight">ProofMesh</span>
              <span className="block text-xs text-subtle md:max-lg:hidden">Agent trust infrastructure</span>
            </span>
          </Link>
          <nav aria-label="Pages" className="hidden h-full items-stretch gap-1 md:flex">
            {PAGES.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === current ? "page" : undefined}
                className="relative flex items-center gap-2 px-3 text-sm font-medium text-muted-foreground transition-colors after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-primary after:opacity-0 after:transition-opacity hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:after:opacity-100"
              >
                <Icon aria-hidden className="size-4 opacity-70 md:max-lg:hidden" />
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto">
            <Suspense fallback={<Status dot="bg-faint">Checking the API</Status>}>
              <ApiStatus />
            </Suspense>
          </div>
        </div>
      </header>
      <Suspense fallback={null}>
        <DemoNote />
      </Suspense>
      <nav
        aria-label="Pages, at the foot of the screen"
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-4 border-t border-border bg-card/95 backdrop-blur-md md:hidden"
      >
        {PAGES.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={href === current ? "page" : undefined}
            className="relative flex flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:bg-primary before:opacity-0 aria-[current=page]:text-foreground aria-[current=page]:before:opacity-100"
          >
            <Icon aria-hidden className="size-5" />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
