import { BookOpen, FileSearch, Flag, Search, ShieldCheck } from "lucide-react";

import { Badge, Caveat, Notice, Panel, Route, type Tone } from "@/components/search/parts";
import { ReportBox } from "@/components/search/report";
import type { ReportPreview, Workflow } from "@/lib/types";

const STAGES = {
  search: "Search",
  read: "Read the page",
  screen: "Screen",
  open: "Open the best section",
  report: "Report",
};

const GOOD = new Set(["ok", "created", "duplicate", "nothing_to_report"]);
// Not a failure, but something waits on a person or came back empty.
const WAITING = new Set([
  "ready",
  "nothing_found",
  "not_configured",
  "connect_required",
  "approval_required",
  "unconfirmed",
]);

const toneOf = (outcome: string): Tone =>
  GOOD.has(outcome) ? "good" : WAITING.has(outcome) ? "warn" : "bad";

const ICONS = {
  search: Search,
  read: FileSearch,
  screen: ShieldCheck,
  open: BookOpen,
  report: Flag,
};

const RING: Partial<Record<Tone, string>> = {
  good: "border-success/50 text-success",
  warn: "border-warning/60 text-warning",
  bad: "border-destructive/60 text-destructive",
};

/** The same report with its new state, after an approval. */
export function withReport(run: Workflow, url: string, report: ReportPreview): Workflow {
  return {
    ...run,
    reports: run.reports.map((item) => (item.url === url ? { ...report, url } : item)),
  };
}

function Count({ name, value, note, mark }: { name: string; value: string; note: string; mark: string }) {
  return (
    <div className={`border-l-2 pl-3 ${mark}`}>
      <dt className="text-xs text-subtle">{name}</dt>
      <dd className="mt-0.5 font-mono text-2xl font-medium tabular-nums">{value}</dd>
      <dd className="text-xs text-subtle">{note}</dd>
    </div>
  );
}

/** What ran, in order, from the steps each operation recorded. */
export function WorkflowPanel({
  run,
  disabled,
  onApprove,
}: {
  run: Workflow;
  disabled: boolean;
  onApprove: (url: string, approval: string) => void;
}) {
  const { calls } = run;
  const local = run.stages
    .flatMap((stage) => stage.steps)
    .filter((step) => step.via === "local" && step.outcome !== "forced_failure").length;
  // A report approved since the run has moved on, so its step must not still say "not filed".
  const stages = run.stages.map((stage) => {
    const now = run.reports.find((report) => report.url === stage.url);
    return stage.name === "report" && now && now.status !== stage.outcome
      ? {
          ...stage,
          outcome: now.status,
          detail: "Changed after this run: see the GitHub report below.",
        }
      : stage;
  });
  return (
    <Panel
      title="Workflow: search, read, screen, open, report"
      aside={
        <span className="flex flex-wrap gap-2">
          <Badge tone="good">fresh run</Badge>
          <Badge tone={run.scope === "web" ? "external" : "warn"}>
            {run.scope === "web" ? "live web" : "local index: fictional pages"}
          </Badge>
          <Badge>
            ran in{" "}
            {run.duration_ms < 1000
              ? `${run.duration_ms} ms`
              : `${(run.duration_ms / 1000).toFixed(1)} s`}
          </Badge>
        </span>
      }
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-b border-border pb-4 lg:grid-cols-4">
        <Count
          name="Produck MCP calls"
          value={`${calls.produck_ok} / ${calls.produck}`}
          note={calls.produck ? "succeeded, left this machine" : "none made"}
          mark={calls.produck ? "border-evidence" : "border-input"}
        />
        <Count
          name="Direct HTTP fetches"
          value={`${calls.direct_ok} / ${calls.direct}`}
          note={calls.direct ? "succeeded, left this machine" : "none made"}
          mark={calls.direct ? "border-foreground/60" : "border-input"}
        />
        <Count
          name="Steps on this machine"
          value={String(local)}
          note="no external service"
          mark="border-input"
        />
        <Count
          name="Simulated failures"
          value={String(calls.simulated)}
          note="never called"
          mark={calls.simulated ? "border-dashed border-faint" : "border-input"}
        />
      </dl>
      {run.warnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      <ol>
        {stages.map((stage, index) => {
          const Icon = ICONS[stage.name];
          const tone = toneOf(stage.outcome);
          return (
            <li key={index} className="relative flex gap-3 pb-6 last:pb-0 sm:gap-4">
              {index < stages.length - 1 && (
                <span aria-hidden className="absolute top-10 bottom-1 left-4 w-px bg-input" />
              )}
              <span
                aria-hidden
                className={`grid size-8 shrink-0 place-items-center rounded-full border-2 bg-card ${RING[tone]}`}
              >
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="space-y-1">
                  <p className="flex flex-wrap items-center gap-2 leading-8">
                    <span className="font-mono text-xs text-subtle">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[15px] font-semibold">{STAGES[stage.name]}</span>
                    <Badge tone={tone}>{stage.outcome.replaceAll("_", " ")}</Badge>
                  </p>
                  <p className="text-sm break-words text-muted-foreground">{stage.detail}</p>
                  {stage.url && (
                    <p className="font-mono text-xs break-all text-subtle">{stage.url}</p>
                  )}
                </div>
                <Route steps={stage.steps} />
                {stage.name === "open" &&
                  run.pages
                    .filter((page) => page.url === stage.url && page.section)
                    .map((page) => (
                      <details key={page.url}>
                        <summary className="rounded text-[13px] text-muted-foreground hover:text-foreground">
                          Output: the screened text opened
                        </summary>
                        <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-border bg-well p-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
                          {page.section!.content}
                        </pre>
                      </details>
                    ))}
              </div>
            </li>
          );
        })}
      </ol>
      {run.reports.map((report) => {
        const page = run.pages.find((item) => item.url === report.url);
        const stage = run.stages.find((item) => item.name === "screen" && item.url === report.url);
        return (
          <ReportBox
            key={report.url}
            report={report}
            trigger={`${page?.title ?? report.url}: ${stage?.detail ?? "the screen acted on this page"}.`}
            disabled={disabled}
            onApprove={(approval) => onApprove(report.url, approval)}
          />
        );
      })}
      <Caveat>
        No model is used here. Searching and reading need no approval, including the GitHub
        duplicate search. The one write, creating a GitHub issue, happens only when you press
        Approve.
      </Caveat>
    </Panel>
  );
}
