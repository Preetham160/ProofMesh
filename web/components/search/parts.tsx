import type { ReactNode } from "react";

import type { Step } from "@/lib/types";

const TONES = {
  good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  bad: "border-red-500/30 bg-red-500/10 text-red-300",
  plain: "border-border bg-muted text-muted-foreground",
};

export function Badge({
  tone = "plain",
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span className={`rounded-md border px-1.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Panel({
  number,
  title,
  aside,
  children,
}: {
  number?: number;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          {number && (
            <span className="grid size-5 place-items-center rounded-full bg-muted text-xs">
              {number}
            </span>
          )}
          {title}
        </h2>
        {aside}
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
    >
      {children}
    </p>
  );
}

/** Which service was tried, how it was reached and what came of it. */
export function Route({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <ul className="space-y-1 font-mono text-xs">
      {steps.map((step, index) => {
        const tone =
          step.outcome === "ok" || step.outcome === "cached"
            ? "good"
            : step.outcome === "forced_failure"
              ? "warn"
              : "bad";
        return (
          <li key={index} className="flex flex-wrap items-center gap-2" title={step.detail}>
            <span className="w-14 text-muted-foreground">{step.step}</span>
            <span>{step.provider}</span>
            <Badge>
              {step.via === "produck" ? `Produck MCP · ${step.service}` : step.via}
            </Badge>
            <Badge tone={tone}>
              {step.outcome === "forced_failure" ? "simulated failure, not called" : step.outcome}
            </Badge>
            {step.attempt > 1 && <span>attempt {step.attempt}</span>}
            {step.ms > 0 && <span className="text-muted-foreground">{step.ms} ms</span>}
          </li>
        );
      })}
    </ul>
  );
}
