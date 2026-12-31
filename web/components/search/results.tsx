import { ArrowDown, FileSearch } from "lucide-react";

import { Badge, Caveat, Notice, Panel, Route, type Tone } from "@/components/search/parts";
import type { FindAnswer, SearchResult } from "@/lib/types";

const FLAG_LABELS: Record<string, { label: string; tone: Tone }> = {
  content_removed: { label: "content removed", tone: "bad" },
  instruction_like_text: { label: "instruction-like text", tone: "warn" },
  not_inspected: { label: "page not inspected yet", tone: "plain" },
  undated: { label: "undated", tone: "plain" },
};

const SOURCES = {
  live_search: "live search result",
  stored_page: "stored page",
  demonstration: "demonstration",
};

export function Results({
  found,
  selected,
  disabled,
  onInspect,
}: {
  found: FindAnswer;
  selected: SearchResult | null;
  disabled: boolean;
  onInspect: (result: SearchResult) => void;
}) {
  return (
    <Panel
      number={1}
      title={`Search: ${found.results.length} result(s)`}
      aside={
        <Badge tone={found.scope === "web" ? "external" : "plain"}>
          {found.scope === "web" ? "live web" : "local index"}
        </Badge>
      }
    >
      {found.warnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      <Route steps={found.steps} />
      <ul className="space-y-3">
        {found.results.map((result) => (
          <li key={result.url}>
            <button
              type="button"
              onClick={() => onInspect(result)}
              disabled={disabled}
              aria-pressed={selected?.url === result.url}
              className="group w-full space-y-3 rounded-lg border border-border bg-well p-4 text-left outline-none transition-colors hover:border-input hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-emerald-400/60 aria-pressed:bg-muted"
            >
              <span className="block space-y-1">
                <span className="block text-base leading-6 font-semibold break-words">
                  {result.title || "(no title)"}
                </span>
                <span className="block font-mono text-[13px] break-all text-cyan-300">
                  {result.url}
                </span>
              </span>
              <span className="line-clamp-3 text-sm leading-6 break-words text-muted-foreground">
                {result.snippet.replace(/[#*`]+\s*/g, "")}
              </span>
              <span className="flex flex-wrap gap-2">
                {result.source && (
                  <Badge tone={result.source === "demonstration" ? "warn" : "plain"}>
                    {SOURCES[result.source]}
                  </Badge>
                )}
                <Badge>{result.published_at?.slice(0, 10) ?? "no date"}</Badge>
                {result.trust !== null && (
                  <Badge tone={result.trust >= 0.7 ? "good" : "warn"}>trust {result.trust}</Badge>
                )}
                {result.flags.map((flag) => (
                  <Badge key={flag} tone={FLAG_LABELS[flag]?.tone}>
                    {FLAG_LABELS[flag]?.label ?? flag}
                  </Badge>
                ))}
                {result.score !== undefined && <Badge>rank score {result.score}</Badge>}
              </span>
              <span className="block border-t border-border pt-3">
                <span className="block text-[13px] font-semibold">Why it is here</span>
                <span className="mt-1 block space-y-0.5 text-[13px] leading-5 text-muted-foreground">
                  {result.why.map((reason) => (
                    <span key={reason} className="block">
                      {reason}
                    </span>
                  ))}
                </span>
              </span>
              <span className="flex items-center gap-2 text-sm font-medium text-primary">
                <FileSearch aria-hidden className="size-4" />
                {selected?.url === result.url ? "Inspected" : "Inspect and screen"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!found.results.length ? (
        <p className="text-sm text-muted-foreground">
          Nothing matched. Try one of the examples above, or other words.
        </p>
      ) : (
        <Caveat>
          Trust is a rule of thumb from the date and what the screen found. It does not say a page
          is true.
        </Caveat>
      )}
      <a
        href="#agent"
        className="inline-flex items-center gap-2 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowDown aria-hidden className="size-4" />
        Go to the agent answer
      </a>
    </Panel>
  );
}
