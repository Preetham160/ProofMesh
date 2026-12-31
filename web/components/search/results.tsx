import { ArrowDown, Check, FileSearch } from "lucide-react";

import { Badge, Caveat, Notice, Panel, Route, domainOf, type Tone } from "@/components/search/parts";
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
      flush
    >
      {found.warnings.length > 0 && (
        <div className="space-y-2 p-4 pb-0">
          {found.warnings.map((warning) => (
            <Notice key={warning}>{warning}</Notice>
          ))}
        </div>
      )}
      <ul className="divide-y divide-border">
        {found.results.map((result) => {
          const chosen = selected?.url === result.url;
          return (
            <li key={result.url}>
              <button
                type="button"
                onClick={() => onInspect(result)}
                disabled={disabled}
                aria-pressed={chosen}
                className="group relative w-full space-y-2.5 px-4 py-4 text-left transition-colors before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary before:opacity-0 hover:bg-raised focus-visible:-outline-offset-2 disabled:cursor-default aria-pressed:bg-raised aria-pressed:before:opacity-100 sm:px-5"
              >
                <span className="block space-y-1">
                  <span className="flex flex-wrap items-center gap-2 font-mono text-xs text-evidence">
                    <span className="break-all">{domainOf(result.url)}</span>
                    {result.source && (
                      <Badge tone={result.source === "demonstration" ? "warn" : "plain"}>
                        {SOURCES[result.source]}
                      </Badge>
                    )}
                  </span>
                  <span className="block text-base leading-6 font-semibold break-words">
                    {result.title || "(no title)"}
                  </span>
                  <span className="block font-mono text-xs break-all text-subtle">{result.url}</span>
                </span>
                <span className="line-clamp-3 text-sm leading-6 break-words text-muted-foreground">
                  {result.snippet.replace(/[#*`]+\s*/g, "")}
                </span>
                <span className="flex flex-wrap gap-1.5">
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
                <span className="block text-[13px] leading-5 text-subtle">
                  <span className="font-medium text-muted-foreground">Why it is here</span>
                  {result.why.map((reason) => (
                    <span key={reason} className="block">
                      {reason}
                    </span>
                  ))}
                </span>
                <span className="flex items-center gap-2 text-[13px] font-semibold text-primary">
                  {chosen ? (
                    <Check aria-hidden className="size-4" />
                  ) : (
                    <FileSearch aria-hidden className="size-4" />
                  )}
                  {chosen ? "Inspected" : "Inspect and screen"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="space-y-3 border-t border-border p-4 sm:px-5">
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
        <details open={found.scope === "web"}>
          <summary className="rounded text-[13px] text-muted-foreground hover:text-foreground">
            How these were fetched ({found.steps.length} call(s))
          </summary>
          <div className="pt-2">
            <Route steps={found.steps} />
          </div>
        </details>
        <a
          href="#agent"
          className="inline-flex items-center gap-2 rounded text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowDown aria-hidden className="size-3.5" />
          Go to the agent answer
        </a>
      </div>
    </Panel>
  );
}
