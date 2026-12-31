import {
  Bot,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  Cpu,
  FlaskConical,
  Globe,
  Info,
  Plug,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import type { Step } from "@/lib/types";

/** The host of an address, for showing beside it. The address comes from outside. */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export const TONES = {
  good: "border-success/35 bg-success/8 text-success",
  warn: "border-warning/40 bg-warning/8 text-warning",
  bad: "border-destructive/40 bg-destructive/8 text-destructive",
  external: "border-evidence/35 bg-evidence/8 text-evidence",
  simulated: "border-dashed border-faint bg-transparent text-muted-foreground",
  plain: "border-border bg-raised/60 text-muted-foreground",
};

export type Tone = keyof typeof TONES;

const DOTS: Partial<Record<Tone, string>> = {
  good: "bg-success",
  warn: "bg-warning",
  bad: "bg-destructive",
  external: "bg-evidence",
};

export function Badge({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs leading-5 font-medium ${TONES[tone]}`}
    >
      {DOTS[tone] && <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOTS[tone]}`} />}
      <span className="min-w-0 break-words">{children}</span>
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
    <section id={id} className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex min-h-13 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5 sm:px-5">
        <h2 className="flex min-w-0 items-baseline gap-3 text-[15px] font-semibold tracking-tight">
          {number && (
            <span className="font-mono text-xs font-medium text-subtle">
              {String(number).padStart(2, "0")}
            </span>
          )}
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {aside}
      </header>
      <div className={flush ? "" : "space-y-4 p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

/** `quiet` is for a warning already shown once, repeated beside the text it applies to. */
export function Notice({ children, quiet }: { children: ReactNode; quiet?: boolean }) {
  return (
    <p
      role="alert"
      className={`flex gap-3 text-sm leading-6 ${
        quiet
          ? "text-muted-foreground"
          : "rounded-lg border border-warning/35 bg-warning/8 px-4 py-3"
      }`}
    >
      <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0 text-warning" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** A limit of what is shown above it. Always visible, never behind a click. */
export function Caveat({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 text-[13px] leading-5 text-subtle">
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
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
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 border-y border-border py-3 text-[13px] leading-6">
      {items.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-subtle">{name}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A grey block the size of what is coming. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-md bg-raised ${className}`} />;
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

/** What the call gave back, from the step's own record. */
function output(step: Step): string {
  const parts = [];
  if (step.results !== undefined) parts.push(`${step.results} result(s)`);
  if (step.removed !== undefined) parts.push(`${step.removed} removed, ${step.flagged} flagged`);
  if (step.chars !== undefined) {
    parts.push(`${step.chars} characters${step.step === "fetch" ? " of HTML" : ""}`);
  }
  if (step.markup_inspected === false) parts.push("text only");
  return parts.join(", ");
}

/** How a step was carried out. Each has its own icon, words and line style. */
export const METHODS = {
  produck: {
    label: "Produck MCP",
    Icon: Plug,
    look: "border-evidence/60 bg-evidence/10 text-evidence",
  },
  direct: { label: "Direct HTTP", Icon: Globe, look: "border-faint bg-higher text-foreground" },
  local: {
    label: "Local processing",
    Icon: Cpu,
    look: "border-border bg-card text-muted-foreground",
  },
  simulated: {
    label: "Simulated",
    Icon: FlaskConical,
    look: "border-dashed border-faint bg-transparent text-muted-foreground",
  },
  mcp: { label: "Agent process, over MCP", Icon: Bot, look: "border-faint bg-higher text-foreground" },
};

function methodOf(step: Step): keyof typeof METHODS {
  if (step.outcome === "forced_failure") return "simulated";
  return step.via in METHODS ? step.via : "local";
}

export function Method({ kind }: { kind: keyof typeof METHODS }) {
  const { label, look } = METHODS[kind];
  return (
    <span
      className={`inline-block rounded border px-1.5 font-mono text-[11px] leading-5 font-medium tracking-wide uppercase ${look}`}
    >
      {label}
    </span>
  );
}

const STATUS_TEXT: Partial<Record<Tone, string>> = {
  good: "text-success",
  warn: "text-warning",
  bad: "text-destructive",
};

/** Which service was tried, how it was reached and what came of it, in order. */
export function Route({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <ol aria-label="Calls, in order" className="@container">
      {steps.map((step, index) => {
        const { label, tone, Icon: StatusIcon } = result(step.outcome);
        const kind = methodOf(step);
        const { Icon, look } = METHODS[kind];
        const out = output(step);
        const failed = step.detail && !["ok", "cached"].includes(step.outcome);
        return (
          <li key={index} className="relative flex gap-3">
            {index < steps.length - 1 && (
              <span aria-hidden className="absolute top-8 bottom-0 left-3.5 w-px bg-input" />
            )}
            <span
              aria-hidden
              className={`relative mt-1.5 grid size-7 shrink-0 place-items-center rounded-md border ${look}`}
            >
              <Icon className="size-3.5" />
            </span>
            <details className="group min-w-0 flex-1 border-b border-border/70 pb-1 [li:last-child>&]:border-b-0">
              <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-1.5 py-2 transition-colors hover:bg-raised [&::-webkit-details-marker]:hidden">
                <span className="text-sm font-medium">{OPERATIONS[step.step] ?? step.step}</span>
                <span className="font-mono text-[13px] text-muted-foreground">{step.provider}</span>
                <Method kind={kind} />
                <span
                  className={`flex items-center gap-1.5 text-[13px] ${STATUS_TEXT[tone] ?? "text-muted-foreground"}`}
                >
                  <StatusIcon aria-hidden className="size-3.5" />
                  {label}
                </span>
                {step.service === "GITHUB_CREATE_AN_ISSUE" && (
                  <Badge tone="warn">write, after your approval</Badge>
                )}
                {step.attempt > 1 && (
                  <span className="text-[13px] text-subtle">retry, attempt {step.attempt}</span>
                )}
                {out && <span className="text-[13px] text-subtle">{out}</span>}
                <span className="ml-auto flex items-center gap-2 font-mono text-xs text-subtle tabular-nums">
                  {step.ms > 0 && `${step.ms} ms`}
                  <ChevronRight
                    aria-hidden
                    className="size-3.5 transition-transform group-open:rotate-90"
                  />
                </span>
                {failed && (
                  <span className="basis-full text-[13px] break-words text-muted-foreground">
                    {step.detail}
                  </span>
                )}
              </summary>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 px-1.5 pt-1 pb-3 font-mono text-xs leading-5">
                <dt className="text-subtle">service</dt>
                <dd className="break-all">{step.service || "none"}</dd>
                <dt className="text-subtle">method</dt>
                <dd>{METHODS[kind].label}</dd>
                <dt className="text-subtle">attempt</dt>
                <dd>{step.attempt}</dd>
                <dt className="text-subtle">duration</dt>
                <dd>{step.ms > 0 ? `${step.ms} ms` : "not timed"}</dd>
                {step.detail && !failed && (
                  <>
                    <dt className="text-subtle">detail</dt>
                    <dd className="break-words">{step.detail}</dd>
                  </>
                )}
              </dl>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
