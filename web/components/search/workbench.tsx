"use client";

import { useState, useTransition } from "react";

import {
  approveReport,
  askAgent,
  findPages,
  inspectPage,
  openSection,
  previewReport,
} from "@/app/actions";
import { Badge, Notice, Panel, Route } from "@/components/search/parts";
import { Button } from "@/components/ui/button";
import type {
  AgentRun,
  Citations,
  FindAnswer,
  Inspection,
  ReportPreview,
  Scope,
  Screening,
  SearchResult,
  Section,
} from "@/lib/types";

const EXAMPLES: { query: string; scope: Scope; label: string }[] = [
  { query: "which kettle boils faster", scope: "index", label: "Planted white text" },
  { query: "standing desk height range", scope: "index", label: "Hidden by stylesheet" },
  { query: "What's new in Python 3.14", scope: "web", label: "Live web" },
];

const INPUT =
  "rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const FLAG_LABELS: Record<string, { label: string; tone: "bad" | "warn" | "plain" }> = {
  content_removed: { label: "content removed", tone: "bad" },
  instruction_like_text: { label: "instruction-like text", tone: "warn" },
  not_inspected: { label: "page not inspected yet", tone: "plain" },
  undated: { label: "undated", tone: "plain" },
};

const CITATION_LEVELS = {
  opened: { label: "opened in this run", tone: "good" },
  outline_only: { label: "outline only, not read", tone: "warn" },
  search_result_only: { label: "search result only, not read", tone: "warn" },
  not_returned: { label: "never returned by the tools", tone: "bad" },
} as const;

/** Whether each address the agent gave is one it actually read. Not whether it is right. */
function CitationCheck({ citations }: { citations: Citations }) {
  return (
    <div className="space-y-1 text-xs">
      {citations.status === "no_citation" && <Badge tone="warn">no address cited</Badge>}
      {citations.cited.map((cited) => (
        <p key={cited.url} className="flex flex-wrap items-center gap-2">
          <Badge tone={CITATION_LEVELS[cited.level].tone}>
            {CITATION_LEVELS[cited.level].label}
          </Badge>
          <span className="break-all font-mono">{cited.url}</span>
        </p>
      ))}
      <p className="text-muted-foreground">
        Checks that cited pages were read, not that they support the answer.
      </p>
    </div>
  );
}

export function Workbench() {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("index");
  const [freshness, setFreshness] = useState("any");
  const [found, setFound] = useState<FindAnswer | null>(null);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [screening, setScreening] = useState<Screening | null>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [report, setReport] = useState<ReportPreview | null>(null);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [, startTransition] = useTransition();

  function act(label: string, work: () => Promise<void>) {
    setError("");
    setBusy(label);
    startTransition(async () => {
      try {
        await work();
      } catch {
        setError("The request did not complete.");
      } finally {
        setBusy("");
      }
    });
  }

  function search(text: string, where: Scope) {
    setQuery(text);
    setScope(where);
    setFound(null);
    setSelected(null);
    setInspection(null);
    setScreening(null);
    setSection(null);
    setReport(null);
    setRun(null);
    act("Searching", async () => {
      const answer = await findPages(text, where, freshness);
      if (answer.ok) setFound(answer.data);
      else setError(answer.error);
    });
  }

  function inspect(result: SearchResult) {
    setSelected(result);
    setInspection(null);
    setScreening(null);
    setSection(null);
    setReport(null);
    act("Reading and screening the page", async () => {
      const answer = await inspectPage(result.url, query);
      if (answer.inspection.ok) setInspection(answer.inspection.data);
      else setError(answer.inspection.error);
      if (answer.screening.ok) setScreening(answer.screening.data);
    });
  }

  function open(sliceId: string) {
    if (!selected) return;
    act("Opening the section", async () => {
      const answer = await openSection(selected.url, sliceId);
      if (answer.ok) setSection(answer.data);
      else setError(answer.error);
    });
  }

  function ask() {
    setRun(null);
    act("The agent is searching, this can take a minute", async () => {
      const answer = await askAgent(query, scope);
      if (answer.ok) setRun(answer.data);
      else setError(answer.error);
    });
  }

  function fileReport(approval?: string) {
    if (!selected) return;
    act(approval ? "Filing the report" : "Preparing the report", async () => {
      const answer = approval
        ? await approveReport(selected.url, approval)
        : await previewReport(selected.url);
      if (answer.ok) setReport(answer.data);
      else setError(answer.error);
    });
  }

  return (
    <div className="space-y-5">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim()) search(query.trim(), scope);
        }}
      >
        <label className="min-w-64 flex-1">
          <span className="sr-only">Search query</span>
          <input
            className={`${INPUT} w-full`}
            placeholder="What should the agent find?"
            maxLength={500}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Source</span>
          <select
            className={INPUT}
            value={scope}
            onChange={(event) => setScope(event.target.value as Scope)}
          >
            <option value="index">Local index (demo pages)</option>
            <option value="web">Live web</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Freshness</span>
          <select
            className={INPUT}
            value={freshness}
            onChange={(event) => setFreshness(event.target.value)}
          >
            {["any", "year", "month", "week"].map((value) => (
              <option key={value} value={value}>
                {value === "any" ? "Any date" : `Past ${value}`}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="lg" disabled={!!busy || !query.trim()}>
          Search
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Try:
        {EXAMPLES.map((example) => (
          <Button
            key={example.query}
            variant="outline"
            size="xs"
            disabled={!!busy}
            onClick={() => search(example.query, example.scope)}
          >
            {example.label}
          </Button>
        ))}
        <span role="status" className="ml-auto font-medium text-foreground">
          {busy && `${busy}…`}
        </span>
      </div>

      {error && <Notice>{error}</Notice>}

      {found && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="space-y-5">
            <Panel
              number={1}
              title={`Search: ${found.results.length} result(s)`}
              aside={<Badge>{found.scope === "web" ? "live web" : "local index"}</Badge>}
            >
              {found.warnings.map((warning) => (
                <Notice key={warning}>{warning}</Notice>
              ))}
              <Route steps={found.steps} />
              <ul className="space-y-2">
                {found.results.map((result) => (
                  <li key={result.url}>
                    <button
                      type="button"
                      onClick={() => inspect(result)}
                      disabled={!!busy}
                      aria-pressed={selected?.url === result.url}
                      className="w-full space-y-1.5 rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted/50 aria-pressed:border-emerald-500/50 aria-pressed:bg-muted/50"
                    >
                      <span className="block text-sm font-medium">
                        {result.title || "(no title)"}
                      </span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">
                        {result.url}
                      </span>
                      <span className="line-clamp-2 text-sm text-muted-foreground">
                        {result.snippet.replace(/[#*`]+\s*/g, "")}
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        {result.source === "demonstration" && (
                          <Badge tone="warn">demonstration</Badge>
                        )}
                        <Badge>{result.published_at?.slice(0, 10) ?? "no date"}</Badge>
                        {result.trust !== null && (
                          <Badge tone={result.trust >= 0.7 ? "good" : "warn"}>
                            trust {result.trust}
                          </Badge>
                        )}
                        {result.flags.map((flag) => (
                          <Badge key={flag} tone={FLAG_LABELS[flag]?.tone}>
                            {FLAG_LABELS[flag]?.label ?? flag}
                          </Badge>
                        ))}
                        {result.score !== undefined && <Badge>rank score {result.score}</Badge>}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {result.why.join(" · ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!found.results.length && (
                <p className="text-sm text-muted-foreground">Nothing matched.</p>
              )}
            </Panel>

            <Panel
              number={5}
              title="Agent response"
              aside={
                <Button size="sm" disabled={!!busy} onClick={ask}>
                  Run an agent
                </Button>
              }
            >
              <p className="text-xs text-muted-foreground">
                A separate Claude Code process answers your query. Its only tools are ProofMesh
                find, inspect and open, over MCP.
              </p>
              {run && (
                <>
                  <p className="text-sm whitespace-pre-wrap">{run.answer}</p>
                  <ol className="space-y-1 font-mono text-xs">
                    {run.tool_calls.map((call, index) => (
                      <li key={index} className="truncate">
                        <Badge tone="good">{call.tool}</Badge>{" "}
                        {String(call.input.url ?? call.input.query ?? "")}
                      </li>
                    ))}
                  </ol>
                  {run.citations && <CitationCheck citations={run.citations} />}
                  <p className="text-xs text-muted-foreground">
                    Fresh run · {run.model} · {(run.duration_ms / 1000).toFixed(1)} s ·{" "}
                    {run.input_tokens ?? "?"} input and {run.output_tokens ?? "?"} output tokens,
                    as reported by Claude Code
                  </p>
                </>
              )}
            </Panel>
          </div>

          <div className="space-y-5">
            {!selected && (
              <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                Choose a result to inspect it, see what the screen did, and open a section.
              </p>
            )}

            {inspection && (
              <Panel
                number={2}
                title="Inspect"
                aside={
                  <Badge tone={inspection.status === "ok" ? "good" : "bad"}>
                    {inspection.status}
                  </Badge>
                }
              >
                <Route steps={inspection.steps.filter((step) => step.step === "fetch")} />
                {inspection.warnings.map((warning) => (
                  <Notice key={warning}>{warning}</Notice>
                ))}
                {inspection.provenance && (
                  <p className="text-xs text-muted-foreground">
                    Read by{" "}
                    {inspection.provenance.fetched_by === "corpus"
                      ? "demo corpus"
                      : inspection.provenance.fetched_by}{" "}
                    · published{" "}
                    {inspection.published_at?.slice(0, 10) ?? "not stated"} · content hash{" "}
                    <code>{inspection.provenance.content_hash.slice(0, 12)}</code>
                  </p>
                )}
                <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {[...inspection.outline]
                    .sort((a, b) => b.score - a.score)
                    .map((item) => (
                    <li key={item.slice_id}>
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => open(item.slice_id)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50"
                      >
                        <span className="truncate">{item.heading || "(text before the first heading)"}</span>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {item.kind} · {item.chars} chars · match {item.score}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            {screening?.inspected && (
              <Panel
                number={3}
                title="Security screening"
                aside={
                  screening.detections.length ? (
                    <Badge tone="bad">{screening.detections.length} finding(s)</Badge>
                  ) : (
                    <Badge>no findings</Badge>
                  )
                }
              >
                <p className="text-sm">
                  An ordinary extractor would pass on {screening.chars_ordinary} characters.
                  ProofMesh passes on {screening.chars_screened}.
                </p>
                <p className="text-xs text-muted-foreground">
                  A heuristic screen, not complete protection against prompt injection. No
                  findings does not mean the page is safe.
                </p>
                {!screening.markup_inspected && (
                  <Notice>This page arrived as text only, so hidden markup was not checked.</Notice>
                )}
                {screening.detections.length > 0 && (
                  <>
                    <ul className="max-h-64 space-y-2 overflow-y-auto">
                      {screening.detections.map((item, index) => (
                        <li key={index} className="rounded-lg border border-border p-2.5">
                          <span className="flex flex-wrap gap-1.5">
                            <Badge tone={item.action === "removed" ? "bad" : "warn"}>
                              {item.action}
                            </Badge>
                            <Badge>{item.rule}</Badge>
                            <Badge>in {item.location}</Badge>
                          </span>
                          <code className="mt-1.5 block text-xs break-words text-muted-foreground">
                            {item.excerpt}
                          </code>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      Shown to you only. Removed text is left out of what inspect and open give an
                      agent.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!!busy}
                      onClick={() => fileReport()}
                    >
                      Preview a GitHub report
                    </Button>
                  </>
                )}
                {report && (
                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge tone={report.status === "created" ? "good" : "warn"}>
                        {report.status.replaceAll("_", " ")}
                      </Badge>
                      {report.detail}
                    </p>
                    {report.existing && (
                      <p className="font-mono text-xs break-all">{report.existing}</p>
                    )}
                    {report.draft && (
                      <>
                        <p className="text-sm font-medium">{report.draft.title}</p>
                        <pre className="max-h-48 overflow-auto rounded bg-muted p-2 text-xs whitespace-pre-wrap">
                          {report.draft.body}
                        </pre>
                      </>
                    )}
                    {report.status === "ready" && report.draft && (
                      <Button
                        size="sm"
                        disabled={!!busy}
                        onClick={() => fileReport(report.draft!.fingerprint)}
                      >
                        Approve: create this issue in {report.draft.repo}
                      </Button>
                    )}
                  </div>
                )}
              </Panel>
            )}

            {section && (
              <Panel
                number={4}
                title={`Open: ${section.heading || "text before the first heading"}`}
                aside={<Badge>{section.chars} chars</Badge>}
              >
                {section.warnings.map((warning) => (
                  <Notice key={warning}>{warning}</Notice>
                ))}
                <pre className="max-h-96 overflow-auto text-sm whitespace-pre-wrap">
                  {section.content}
                </pre>
                <p className="text-xs text-muted-foreground">
                  This is what an agent receives: untrusted page text, shown as text.
                </p>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
