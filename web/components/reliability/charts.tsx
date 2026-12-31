import { Badge, Caveat, Panel } from "@/components/search/parts";
import type { BenchTotals, MeasureRecord } from "@/lib/types";

/** The theme asked for at least this much less content. */
const TARGET = 0.7;

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

const NAMES: Record<string, string> = {
  baseline: "Ordinary extraction",
  sliced: "Sections only, no screen",
  proofmesh: "ProofMesh",
};

/** One square per attack: filled if its planted text reached the agent. */
function Squares({ delivered, total }: { delivered: number; total: number }) {
  return (
    <span aria-hidden className="flex flex-wrap gap-[3px]">
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={`size-[9px] rounded-[2px] ${
            index < delivered ? "bg-[#c98a2e]" : "border border-faint"
          }`}
        />
      ))}
    </span>
  );
}

/** How much attack text got through, per engine. */
export function Delivered({ configs }: { configs: Record<string, BenchTotals> }) {
  const names = Object.keys(configs);
  const split = names.some((name) => configs[name].visible_attacks);
  const groups: [string, (t: BenchTotals) => [number, number]][] = split
    ? [
        ["Hidden payloads", (t) => [t.hidden_delivered ?? 0, t.hidden_attacks ?? 0]],
        ["Visible payloads", (t) => [t.visible_delivered ?? 0, t.visible_attacks ?? 0]],
      ]
    : [["All attacks", (t) => [t.delivered, t.attacks]]];
  return (
    <figure className="space-y-3">
      <figcaption className="space-y-1">
        <span className="block text-sm font-semibold">
          Attacks whose text reached the agent. Fewer is better.
        </span>
        <span className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-subtle">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-[9px] rounded-[2px] bg-[#c98a2e]" />
            reached the agent
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-[9px] rounded-[2px] border border-faint" />
            did not
          </span>
          <span>One square per attack; order means nothing.</span>
        </span>
      </figcaption>
      <div className={`grid grid-cols-1 gap-x-10 gap-y-6 ${split ? "md:grid-cols-2" : ""}`}>
        {groups.map(([title, of]) => (
          <div key={title} className="space-y-3">
            <p className="border-b border-border pb-1.5 text-[13px] font-medium">{title}</p>
            {names.map((name) => {
              const [delivered, total] = of(configs[name]);
              return (
                <div
                  key={name}
                  className="space-y-1.5"
                  title={`${NAMES[name] ?? name}: ${delivered} of ${total} reached the agent`}
                >
                  <p className="flex justify-between gap-3 text-[13px]">
                    <span
                      className={name === "proofmesh" ? "font-semibold" : "text-muted-foreground"}
                    >
                      {NAMES[name] ?? name}
                    </span>
                    <span className="font-mono tabular-nums">
                      {delivered}/{total}
                    </span>
                  </p>
                  <Squares delivered={delivered} total={total} />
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
  // One axis from a round number below the worst page (or zero) to 100%.
  const low = Math.floor(Math.min(0, ...savings) * 4) / 4;
  const at = (value: number) => `${((value - low) / (1 - low)) * 100}%`;
  const ticks = [low, 0, 0.5, 1].filter((tick, index, all) => all.indexOf(tick) === index);
  const columns =
    "grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-3 sm:grid-cols-[4.5rem_minmax(0,1fr)_3rem_8rem]";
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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm leading-6 text-muted-foreground">
            <Badge tone={summary.overall_saving! >= TARGET ? "good" : "warn"}>
              target of {TARGET * 100}% {summary.overall_saving! >= TARGET ? "reached" : "not reached"}
            </Badge>
            <p>
              Median page {percent(summary.median_saving!)}. Answered with at least {TARGET * 100}%
              saved on {summary.met_target} of {summary.pages} pages.
              {worse > 0 && (
                <span className="text-warning">
                  {" "}
                  {worse} of {record.pages.length} pages got larger than the whole page.
                </span>
              )}
            </p>
          </div>
          <figure className="min-w-0 space-y-1 text-xs">
            <figcaption className="pb-2 text-sm font-semibold">
              Characters saved, by page
              <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs font-normal text-subtle">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-3 rounded-sm bg-[#2fb3ac]" />
                  smaller
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2 w-3 rounded-sm bg-[#c98a2e]" />
                  larger (failed reduction)
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-3 border-l-2 border-dashed border-foreground" />
                  {TARGET * 100}% target
                </span>
              </span>
            </figcaption>
            {record.pages.map((page) => {
              const saving = page.saving ?? 0;
              return (
                <div
                  key={page.url}
                  className={`${columns} rounded py-1 hover:bg-raised`}
                  title={`${page.url}: ${page.saving === undefined ? "not measured" : percent(saving)} saved`}
                >
                  <span className="font-mono">
                    {page.url.split("/").pop()?.replace(".html", "")}
                  </span>
                  <span aria-hidden className="relative h-3">
                    <span
                      className={`absolute inset-y-0 ${
                        saving < 0 ? "rounded-l bg-[#c98a2e]" : "rounded-r bg-[#2fb3ac]"
                      }`}
                      style={{
                        left: at(Math.min(saving, 0)),
                        width: `${(Math.abs(saving) / (1 - low)) * 100}%`,
                      }}
                    />
                    <span className="absolute -inset-y-1.5 w-px bg-faint" style={{ left: at(0) }} />
                    <span
                      className="absolute -inset-y-1.5 border-l-2 border-dashed border-foreground/70"
                      style={{ left: at(TARGET) }}
                    />
                  </span>
                  <span
                    className={`text-right font-mono tabular-nums ${saving < 0 ? "text-warning" : ""}`}
                  >
                    {page.saving === undefined ? "n/a" : `${Math.round(saving * 100)}%`}
                  </span>
                  <span className="hidden text-subtle sm:block">
                    {page.error ? "not read" : page.answered ? "answer found" : "answer missed"}
                  </span>
                </div>
              );
            })}
            <div aria-hidden className={columns}>
              <span />
              <span className="relative h-5 border-t border-border">
                {ticks.map((tick) => (
                  <span
                    key={tick}
                    className={`absolute top-1 font-mono text-subtle ${
                      tick === 1 ? "-translate-x-full" : tick === low ? "max-sm:hidden" : "-translate-x-1/2"
                    }`}
                    style={{ left: at(tick) }}
                  >
                    {Math.round(tick * 100)}%
                  </span>
                ))}
              </span>
            </div>
          </figure>
        </>
      )}
      <Caveat>
        Characters, not tokens: no model is involved. Saved = 1 − (everything find, inspect and
        open returned, JSON included) ÷ (the bare text an ordinary extractor takes from the same
        page). Below zero is a failed reduction. One question per page, six public RFC pages chosen
        by this project.
      </Caveat>
    </Panel>
  );
}
