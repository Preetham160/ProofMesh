import { Badge, Caveat, Notice, Panel, Route, type Tone } from "@/components/search/parts";
import { ReportBox } from "@/components/search/report";
import type { Workflow } from "@/lib/types";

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

const RING: Partial<Record<Tone, string>> = {
  good: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300",
  warn: "border-amber-400/50 bg-amber-400/10 text-amber-300",
  bad: "border-red-400/50 bg-red-400/10 text-red-300",
};

function Count({ name, value, note, className = "" }: {
  name: string;
  value: string;
  note: string;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-border bg-well px-4 py-3 ${className}`}>
      <dt className="text-[13px] text-muted-foreground">{name}</dt>
      <dd className="mt-1 font-mono text-xl font-medium tabular-nums">{value}</dd>
      <dd className="text-[13px] text-muted-foreground">{note}</dd>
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
        <Badge>
          ran in{" "}
          {run.duration_ms < 1000
            ? `${run.duration_ms} ms`
            : `${(run.duration_ms / 1000).toFixed(1)} s`}
        </Badge>
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Count
          name="Produck MCP calls"
          value={`${calls.produck_ok} / ${calls.produck}`}
          note={calls.produck ? "succeeded, left this machine" : "none made"}
          className={calls.produck ? "border-cyan-400/30" : ""}
        />
        <Count
          name="Direct HTTP fetches"
          value={`${calls.direct_ok} / ${calls.direct}`}
          note={calls.direct ? "succeeded, left this machine" : "none made"}
          className={calls.direct ? "border-cyan-400/30" : ""}
        />
        <Count name="Steps on this machine" value={String(local)} note="no external service" />
        <Count
          name="Simulated failures"
          value={String(calls.simulated)}
          note="never called"
          className={calls.simulated ? "border-dashed border-slate-400/60" : ""}
        />
      </dl>
      {run.warnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      <ol>
        {stages.map((stage, index) => (
          <li key={index} className="relative flex gap-4 pb-6 last:pb-0">
            {index < stages.length - 1 && (
              <span aria-hidden className="absolute top-9 bottom-1 left-4 w-px bg-border" />
            )}
            <span
              aria-hidden
              className={`grid size-8 shrink-0 place-items-center rounded-full border font-mono text-[13px] ${RING[toneOf(stage.outcome)]}`}
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="space-y-1">
                <p className="flex flex-wrap items-center gap-2 leading-8">
                  <span className="text-base font-semibold">{STAGES[stage.name]}</span>
                  <Badge tone={toneOf(stage.outcome)}>{stage.outcome.replaceAll("_", " ")}</Badge>
                </p>
                <p className="text-sm break-words">{stage.detail}</p>
                {stage.url && (
                  <p className="font-mono text-[13px] break-all text-muted-foreground">
                    {stage.url}
                  </p>
                )}
              </div>
              <Route steps={stage.steps} />
              {stage.name === "open" &&
                run.pages
                  .filter((page) => page.url === stage.url && page.section)
                  .map((page) => (
                    <details key={page.url}>
                      <summary className="cursor-pointer rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
                        The screened text opened
                      </summary>
                      <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-border bg-well p-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
                        {page.section!.content}
                      </pre>
                    </details>
                  ))}
            </div>
          </li>
        ))}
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
      <Caveat>No model is used here. Nothing is written outside this machine without your approval.</Caveat>
    </Panel>
  );
}
