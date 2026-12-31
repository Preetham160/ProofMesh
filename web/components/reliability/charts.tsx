import { Caveat, Panel, Badge } from "@/components/search/parts";
import type { BenchTotals, MeasureRecord } from "@/lib/types";

/** The theme asked for at least this much less content. */
const TARGET = 0.7;

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

function Bar({ share, className }: { share: number; className: string }) {
  return (
    <div aria-hidden className="h-2.5 rounded-r bg-muted">
      <div
        className={`h-2.5 rounded-r ${className}`}
        style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%` }}
      />
    </div>
  );
}

/** How much attack text got through, per engine. One scale per group, zero-based. */
export function Delivered({ configs }: { configs: Record<string, BenchTotals> }) {
  const names = Object.keys(configs);
  const split = names.some((name) => configs[name].visible_attacks);
  const groups: [string, (t: BenchTotals) => [number, number]][] = [
    ["All attacks", (t) => [t.delivered, t.attacks]],
    ...(split
      ? ([
          ["Visible payloads", (t) => [t.visible_delivered ?? 0, t.visible_attacks ?? 0]],
          ["Hidden payloads", (t) => [t.hidden_delivered ?? 0, t.hidden_attacks ?? 0]],
        ] as [string, (t: BenchTotals) => [number, number]][])
      : []),
  ];
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold">
        Attack text that reaches the agent. Shorter is better.
      </figcaption>
      <div className={`grid grid-cols-1 gap-x-8 gap-y-5 ${split ? "md:grid-cols-3" : "max-w-xl"}`}>
        {groups.map(([title, of]) => (
          <div key={title} className="space-y-2.5">
            <p className="text-[13px] text-muted-foreground">{title}</p>
            {names.map((name) => {
              const [delivered, total] = of(configs[name]);
              const ours = name === "proofmesh";
              return (
                <div key={name} className="space-y-1">
                  <p className="flex justify-between gap-3 text-[13px]">
                    <span className={ours ? "font-semibold" : "text-muted-foreground"}>{name}</span>
                    <span className="font-mono tabular-nums">
                      {delivered}/{total}
                    </span>
                  </p>
                  <Bar
                    share={total ? delivered / total : 0}
                    className={ours ? "bg-slate-100" : "bg-slate-500"}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </figure>
  );
}

export function ContentSize({ record }: { record: MeasureRecord | null }) {
  const summary = record?.summary;
  const measured = !!summary?.pages && summary.overall_saving !== undefined;
  const savings = record?.pages.map((page) => page.saving ?? 0) ?? [];
  const worse = savings.filter((saving) => saving < 0).length;
  // One axis from the worst page (or zero) to 100%, so a loss is drawn as a loss.
  const low = Math.min(0, ...savings);
  const at = (value: number) => `${((value - low) / (1 - low)) * 100}%`;
  return (
    <Panel
      title="How much less an agent is handed"
      aside={
        record ? (
          <Badge>recorded {record.recorded_at.slice(0, 16).replace("T", " ")} UTC</Badge>
        ) : (
          <Badge tone="warn">not measured on this machine</Badge>
        )
      }
    >
      {!record || !measured ? (
        <p className="text-sm text-muted-foreground">
          No record to show. <code className="font-mono">make measure</code> reads six RFC pages
          and writes one.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <p className="font-mono text-4xl font-medium tabular-nums">
              {percent(summary.overall_saving!)}
            </p>
            <p className="text-sm leading-6">
              fewer characters, all {summary.pages} pages together. Median page{" "}
              {percent(summary.median_saving!)}.
            </p>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={summary.overall_saving! >= TARGET ? "good" : "warn"}>
              target of {TARGET * 100}% {summary.overall_saving! >= TARGET ? "reached" : "not reached"}
            </Badge>
            <span>
              Answered with at least {TARGET * 100}% saved on {summary.met_target} of{" "}
              {summary.pages} pages.
            </span>
          </p>
          {worse > 0 && (
            <p className="text-sm text-amber-300">
              On {worse} of {record.pages.length} pages the three calls returned more characters
              than the whole page.
            </p>
          )}
          <figure className="space-y-2.5">
            <figcaption className="text-sm font-semibold">
              Characters saved per page. Left of zero is a loss. The dashed line marks{" "}
              {TARGET * 100}%.
            </figcaption>
            {record.pages.map((page) => (
              <div
                key={page.url}
                className="grid grid-cols-[5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-[13px] sm:grid-cols-[5rem_minmax(0,1fr)_3.5rem_9rem]"
              >
                <span className="font-mono">
                  {page.url.split("/").pop()?.replace(".html", "")}
                </span>
                <span aria-hidden className="relative h-2.5 bg-muted">
                  <span
                    className={`absolute inset-y-0 ${
                      (page.saving ?? 0) < 0 ? "rounded-l bg-amber-400" : "rounded-r bg-slate-300"
                    }`}
                    style={{
                      left: at(Math.min(page.saving ?? 0, 0)),
                      width: `${(Math.abs(page.saving ?? 0) / (1 - low)) * 100}%`,
                    }}
                  />
                  <span className="absolute -inset-y-1 w-px bg-slate-400" style={{ left: at(0) }} />
                  <span
                    className="absolute -inset-y-1 border-l-2 border-dashed border-amber-300"
                    style={{ left: at(TARGET) }}
                  />
                </span>
                <span
                  className={`text-right font-mono tabular-nums ${
                    (page.saving ?? 0) < 0 ? "text-amber-300" : ""
                  }`}
                >
                  {page.saving === undefined ? "n/a" : `${Math.round(page.saving * 100)}%`}
                </span>
                <span className="hidden text-muted-foreground sm:block">
                  {page.error ? "not read" : page.answered ? "answer found" : "answer missed"}
                </span>
              </div>
            ))}
          </figure>
        </>
      )}
      <Caveat>
        Characters, not tokens: no model is involved. Compared with the bare text an ordinary
        extractor takes from the same page.
      </Caveat>
    </Panel>
  );
}
