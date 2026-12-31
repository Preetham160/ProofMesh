import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  Info,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import type { Step } from "@/lib/types";

export const TONES = {
  good: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  warn: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  bad: "border-red-400/30 bg-red-400/10 text-red-300",
  external: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  simulated: "border-dashed border-slate-400/60 bg-transparent text-slate-300",
  plain: "border-border bg-muted text-muted-foreground",
};

export type Tone = keyof typeof TONES;

export function Badge({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-block max-w-full rounded-md border px-2 py-0.5 text-[13px] leading-5 font-medium break-words ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Panel({
  id,
  number,
  title,
  aside,
  flush,
  children,
}: {
  id?: string;
  number?: number;
  title: string;
  aside?: ReactNode;
  /** The body fills the panel edge to edge and brings its own padding. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="min-w-0 scroll-mt-4 overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <h2 className="flex min-w-0 items-center gap-3 text-base font-semibold tracking-tight">
          {number && (
            <span className="font-mono text-[13px] font-medium text-primary">
              {String(number).padStart(2, "0")}
            </span>
          )}
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {aside}
      </header>
      <div className={flush ? "" : "space-y-4 p-5"}>{children}</div>
    </section>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex gap-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm leading-6 text-amber-200"
    >
      <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0 text-amber-300" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** A limit of what is shown above it. Always visible, never behind a click. */
export function Caveat({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 text-[13px] leading-5 text-muted-foreground">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** A small heading inside a panel. */
export function Label({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold">{children}</h3>;
}

/** Names and values, such as where a page came from. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 rounded-lg bg-well px-4 py-3 text-[13px] leading-5">
      {items.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const OPERATIONS: Record<string, string> = {
  search: "Search",
  fetch: "Read page",
  screen: "Screen",
  open: "Open section",
  report: "Report",
};

/** What happened to one call, in words and a tone. A simulation is never drawn as a failure. */
export function result(outcome: string): { label: string; tone: Tone; Icon: LucideIcon } {
  if (outcome === "ok" || outcome === "cached") {
    return { label: outcome, tone: "good", Icon: CircleCheck };
  }
  if (outcome === "forced_failure") {
    return { label: "simulated failure, not called", tone: "simulated", Icon: CircleDashed };
  }
  if (outcome === "budget_exhausted") {
    return { label: "skipped, call budget used up", tone: "plain", Icon: CircleDashed };
  }
  const label = outcome.replaceAll("_", " ");
  if (["stale", "not_indexed", "connect_required"].includes(outcome)) {
    return { label, tone: "warn", Icon: CircleAlert };
  }
  return { label, tone: "bad", Icon: CircleX };
}

function Via({ step }: { step: Step }) {
  if (step.outcome === "forced_failure") return <Badge tone="simulated">simulation</Badge>;
  if (step.via === "produck") return <Badge tone="external">Produck MCP · {step.service}</Badge>;
  if (step.via === "direct") return <Badge tone="external">direct HTTP</Badge>;
  return <Badge>{step.via === "local" ? "on this machine" : step.via}</Badge>;
}

/** Which service was tried, how it was reached and what came of it, in order. */
export function Route({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <ol aria-label="Calls, in order" className="@container overflow-hidden rounded-lg bg-well">
      {steps.map((step, index) => {
        const { label, tone, Icon } = result(step.outcome);
        const simulated = tone === "simulated";
        return (
          <li
            key={index}
            title={step.detail}
            className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 not-first:border-t not-first:border-border ${
              simulated
                ? "bg-[repeating-linear-gradient(135deg,transparent_0_8px,rgb(148_163_184/7%)_8px_16px)]"
                : ""
            }`}
          >
            <Icon
              aria-hidden
              className={`size-4 shrink-0 ${
                {
                  good: "text-emerald-400",
                  warn: "text-amber-400",
                  bad: "text-red-400",
                  simulated: "text-slate-400",
                  external: "text-cyan-400",
                  plain: "text-muted-foreground",
                }[tone]
              }`}
            />
            <span className="w-28 shrink-0 text-sm font-medium">
              {OPERATIONS[step.step] ?? step.step}
            </span>
            <span className="font-mono text-[13px]">{step.provider}</span>
            {/* On a line of its own where the list is narrow. */}
            <span className="order-last flex basis-full flex-wrap items-center gap-2 pl-7 @2xl:order-none @2xl:basis-auto @2xl:pl-0">
              <Via step={step} />
              <Badge tone={tone}>{label}</Badge>
              {step.attempt > 1 && (
                <span className="text-[13px] text-muted-foreground">
                  fallback, attempt {step.attempt}
                </span>
              )}
            </span>
            {step.ms > 0 && (
              <span className="ml-auto font-mono text-[13px] text-muted-foreground tabular-nums">
                {step.ms} ms
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
