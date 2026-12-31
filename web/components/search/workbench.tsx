"use client";

import { ArrowRight, LoaderCircle, RotateCcw, Search, Workflow as WorkflowIcon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import {
  approveReport,
  askAgent,
  findPages,
  inspectPage,
  openSection,
  previewReport,
  runWorkflow,
} from "@/app/actions";
import { AgentPanel } from "@/components/search/claims";
import {
  EvidenceSummary,
  InspectPanel,
  OpenPanel,
  ScreeningPanel,
} from "@/components/search/evidence";
import { Notice, Skeleton } from "@/components/search/parts";
import { Results } from "@/components/search/results";
import { Stepper, type Progress } from "@/components/search/stepper";
import { WorkflowPanel, withReport } from "@/components/search/workflow";
import { Button } from "@/components/ui/button";
import { EXAMPLES } from "@/lib/examples";
import type {
  AgentRun,
  FindAnswer,
  Inspection,
  ReportPreview,
  Scope,
  Screening,
  SearchResult,
  Section,
  Workflow,
} from "@/lib/types";

const SCOPES: { value: Scope; label: string }[] = [
  { value: "index", label: "Local index (demo pages)" },
  { value: "web", label: "Live web" },
];

const WORKFLOW_BUSY = "Running the workflow, this can take a few minutes";
const SEARCH_BUSY = "Searching";
const INSPECT_BUSY = "Reading and screening the page";
const OPEN_BUSY = "Opening the section";
const AGENT_BUSY = "The agent is searching, this can take a minute";

const IDLE = { state: "idle" } as const;
const RUNNING = { state: "running" } as const;

/** The stages a finished workflow actually went through. */
function fromWorkflow(flow: Workflow): Progress {
  const of = (name: string) => flow.stages.filter((stage) => stage.name === name);
  const search = of("search")[0];
  const reads = of("read");
  const read = reads.filter((stage) => stage.outcome === "ok").length;
  const opens = of("open");
  const opened = opens.filter((stage) => stage.outcome === "ok").length;
  const removed = flow.pages.reduce((sum, page) => sum + page.removed, 0);
  const flagged = flow.pages.reduce((sum, page) => sum + page.flagged, 0);
  return {
    find: search
      ? { state: search.outcome === "ok" ? "done" : "attention", note: search.detail }
      : IDLE,
    inspect: reads.length
      ? {
          state: !read ? "failed" : read < reads.length ? "attention" : "done",
          note: `${read} of ${reads.length} page(s) read`,
        }
      : IDLE,
    screen: of("screen").length
      ? {
          state: removed + flagged ? "attention" : "done",
          note: `${removed} removed, ${flagged} flagged`,
        }
      : IDLE,
    open: opens.length
      ? { state: opened ? "done" : "failed", note: `${opened} section(s) opened` }
      : IDLE,
    answer: { state: "idle", note: "not in this workflow: it uses no model" },
  };
}

function answered(run: AgentRun): Progress["answer"] {
  if (run.status !== "ok") return { state: "failed", note: run.status };
  const claims = run.claims?.claims ?? [];
  const backed = claims.filter((claim) => claim.status === "quote_found").length;
  return {
    state: claims.length && run.claims?.status === "all_quoted" ? "done" : "attention",
    note: `${backed} of ${claims.length} claim(s) quoted`,
  };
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
  const [flow, setFlow] = useState<Workflow | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [, startTransition] = useTransition();
  const box = useRef<HTMLInputElement>(null);

  // "/" goes to the search box, unless the person is already typing somewhere.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement).closest("input, textarea, select")) return;
      event.preventDefault();
      box.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** `write` marks work that must never be offered again with one click. */
  function act(label: string, work: () => Promise<void>, write = false) {
    setError("");
    setBusy(label);
    setRetry(() => (write ? null : () => act(label, work)));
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
    setFlow(null);
    act(SEARCH_BUSY, async () => {
      const answer = await findPages(text, where, freshness);
      if (answer.ok) setFound(answer.data);
      else setError(answer.error);
    });
  }

  function investigate() {
    // The panels below belong to an earlier search, so they go.
    setFlow(null);
    setFound(null);
    setSelected(null);
    setInspection(null);
    setScreening(null);
    setSection(null);
    setReport(null);
    setRun(null);
    act(WORKFLOW_BUSY, async () => {
      const answer = await runWorkflow(query.trim(), scope);
      if (answer.ok) setFlow(answer.data);
      else setError(answer.error);
    });
  }

  function approveFromWorkflow(url: string, approval: string) {
    const work = async () => {
      const answer = await approveReport(url, approval);
      if (!answer.ok) return setError(answer.error);
      setFlow((current) => current && withReport(current, url, answer.data));
    };
    act("Filing the report", work, true);
  }

  function inspect(result: SearchResult) {
    setSelected(result);
    setInspection(null);
    setScreening(null);
    setSection(null);
    setReport(null);
    act(INSPECT_BUSY, async () => {
      const answer = await inspectPage(result.url, query);
      if (answer.inspection.ok) setInspection(answer.inspection.data);
      else setError(answer.inspection.error);
      if (answer.screening.ok) setScreening(answer.screening.data);
      else setError(`The screening details could not be loaded. ${answer.screening.error}`);
    });
  }

  function open(sliceId: string) {
    if (!selected) return;
    act(OPEN_BUSY, async () => {
      const answer = await openSection(selected.url, sliceId);
      if (answer.ok) setSection(answer.data);
      else setError(answer.error);
    });
  }

  function ask() {
    setRun(null);
    act(AGENT_BUSY, async () => {
      const answer = await askAgent(query, scope);
      if (answer.ok) setRun(answer.data);
      else setError(answer.error);
    });
  }

  function fileReport(approval?: string) {
    if (!selected) return;
    const work = async () => {
      const answer = approval
        ? await approveReport(selected.url, approval)
        : await previewReport(selected.url);
      if (answer.ok) setReport(answer.data);
      else setError(answer.error);
    };
    act(approval ? "Filing the report" : "Preparing the report", work, !!approval);
  }

  const detections = screening?.detections ?? [];
  const removed = detections.filter((item) => item.action === "removed").length;
  const progress: Progress = flow
    ? fromWorkflow(flow)
    : {
        find:
          busy === SEARCH_BUSY
            ? RUNNING
            : found
              ? {
                  state: found.results.length ? "done" : "attention",
                  note: `${found.results.length} result(s)`,
                }
              : IDLE,
        inspect:
          busy === INSPECT_BUSY
            ? RUNNING
            : inspection
              ? inspection.status === "ok"
                ? { state: "done", note: `${inspection.outline.length} section(s)` }
                : { state: "failed", note: inspection.status }
              : IDLE,
        screen:
          busy === INSPECT_BUSY
            ? RUNNING
            : screening?.inspected
              ? {
                  state: detections.length ? "attention" : "done",
                  note: detections.length
                    ? `${removed} removed, ${detections.length - removed} flagged`
                    : "no findings",
                }
              : IDLE,
        open:
          busy === OPEN_BUSY
            ? RUNNING
            : section
              ? { state: "done", note: `${section.chars} characters` }
              : IDLE,
        answer: busy === AGENT_BUSY ? RUNNING : run ? answered(run) : IDLE,
      };
  const empty = !found && !flow && !busy;
  // With one or two results the list is short, so the inspected page sits under it. A longer
  // list fills its column by itself and stays in view while the right side scrolls.
  const beside = !!found && found.results.length <= 2;
  const inspected = inspection && found && (
    <InspectPanel
      inspection={inspection}
      section={section}
      disabled={!!busy}
      noted={found.warnings}
      onOpen={open}
    />
  );

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="rounded-2xl border border-input bg-raised shadow-[0_24px_60px_-24px_rgb(0_0_0/70%)]">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (query.trim()) search(query.trim(), scope);
            }}
          >
            <div className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
              <label className="flex min-w-0 basis-full items-center gap-3 rounded-xl border border-input bg-well px-4 transition-[border-color,box-shadow] focus-within:border-primary/70 focus-within:shadow-[0_0_0_4px_rgb(185_243_106/12%)] sm:basis-auto sm:grow">
                <span className="sr-only">Search query</span>
                <Search aria-hidden className="size-5 shrink-0 text-primary" />
                <input
                  ref={box}
                  className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-subtle focus-visible:outline-none"
                  placeholder="What should the agent find?"
                  maxLength={500}
                  aria-keyshortcuts="/"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <kbd
                  aria-hidden
                  className="hidden rounded border border-input px-2 py-0.5 font-mono text-xs text-subtle sm:block"
                >
                  /
                </kbd>
              </label>
              <Button
                type="submit"
                size="lg"
                className="h-14 basis-full rounded-xl px-7 text-base sm:basis-auto"
                disabled={!!busy || !query.trim()}
              >
                {busy === SEARCH_BUSY ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <Search aria-hidden />
                )}
                Search
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border px-3 py-3">
              <fieldset className="flex w-full rounded-lg border border-input bg-well p-0.5 sm:w-auto">
                <legend className="sr-only">Source</legend>
                {SCOPES.map((item) => (
                  <label key={item.value} className="grow cursor-pointer sm:grow-0">
                    <input
                      type="radio"
                      name="scope"
                      value={item.value}
                      checked={scope === item.value}
                      onChange={() => setScope(item.value)}
                      className="peer sr-only"
                    />
                    <span className="block rounded-md px-3 py-1.5 text-center text-[13px] font-medium text-muted-foreground transition-colors peer-checked:bg-higher peer-checked:text-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring hover:text-foreground">
                      {item.label}
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="grow sm:grow-0">
                <span className="sr-only">Freshness</span>
                <select
                  className="h-9 w-full rounded-lg border border-input bg-well px-2.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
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
              <Button
                type="button"
                variant="ghost"
                className="grow sm:ml-auto sm:grow-0"
                disabled={!!busy || !query.trim()}
                onClick={investigate}
              >
                <WorkflowIcon aria-hidden />
                Run the whole workflow
              </Button>
            </div>
          </form>
        </div>

        <div
          className={
            empty ? "sr-only" : "flex flex-wrap items-center gap-2 text-[13px] text-subtle"
          }
        >
          {!empty && (
            <>
              Try:
              {EXAMPLES.map((example) => (
                <Button
                  key={example.query}
                  variant="outline"
                  size="sm"
                  title={example.query}
                  disabled={!!busy}
                  onClick={() => search(example.query, example.scope)}
                >
                  {example.label}
                </Button>
              ))}
            </>
          )}
          <span role="status" className="flex items-center gap-2 font-medium text-foreground">
            {busy && (
              <>
                <LoaderCircle aria-hidden className="size-4 animate-spin text-evidence" />
                {busy}…
              </>
            )}
          </span>
        </div>

        <Stepper progress={progress} />
        {busy === WORKFLOW_BUSY && (
          <p className="text-[13px] text-subtle">
            The workflow is one request. The stages are marked when it returns.
          </p>
        )}
      </div>

      {error && (
        <div className="space-y-2">
          <Notice>{error}</Notice>
          {retry && (
            <Button variant="outline" size="sm" disabled={!!busy} onClick={retry}>
              <RotateCcw aria-hidden />
              Try again
            </Button>
          )}
        </div>
      )}

      {flow && <WorkflowPanel run={flow} disabled={!!busy} onApprove={approveFromWorkflow} />}

      {empty && (
        <div className="grid grid-cols-1 gap-x-12 gap-y-8 pt-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="examples">
            <h2 id="examples" className="pb-2 text-base font-semibold tracking-tight">
              Start with an example
            </h2>
            <ul className="border-t border-border">
              {EXAMPLES.map((example) => (
                <li key={example.query} className="border-b border-border">
                  <button
                    type="button"
                    onClick={() => search(example.query, example.scope)}
                    className="group flex w-full items-center gap-4 rounded-lg px-2 py-4 text-left transition-colors hover:bg-card"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-[15px]">{example.query}</span>
                      <span className="block text-[13px] leading-6 text-subtle">
                        <span className="text-muted-foreground">{example.label}.</span>{" "}
                        {example.shows}
                      </span>
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="size-4 shrink-0 text-faint transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-primary"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="returns">
            <h2 id="returns" className="pb-2 text-base font-semibold tracking-tight">
              What comes back
            </h2>
            <dl className="border-t border-border text-sm leading-6">
              {[
                ["Provenance", "The address, the date if stated, a content hash and which service read it."],
                ["Screening", "What was removed or flagged, shown to you with the rule that matched."],
                ["Agent view", "One section at a time, marked as untrusted text."],
                ["The limit", "Visible instructions in unfamiliar wording can still reach an agent."],
              ].map(([name, what]) => (
                <div key={name} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b border-border py-3">
                  <dt className="font-medium">{name}</dt>
                  <dd className="text-muted-foreground">{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}

      {busy === SEARCH_BUSY && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {[3, 1].map((rows, column) => (
            <div key={column} className="space-y-4 rounded-xl border border-border bg-card p-5">
              <Skeleton className="h-4 w-40" />
              {Array.from({ length: rows }, (_, row) => (
                <div key={row} className="space-y-2.5 border-t border-border pt-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {found && (
        <>
          <div className="grid animate-in grid-cols-1 items-start gap-6 duration-200 fade-in lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div
              className={`min-w-0 space-y-6 ${
                inspection && !beside
                  ? "lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
                  : ""
              }`}
            >
              <Results found={found} selected={selected} disabled={!!busy} onInspect={inspect} />
              {beside && inspected}
            </div>

            <div className="min-w-0 space-y-6">
              <EvidenceSummary result={selected} screening={screening} />
              {busy === INSPECT_BUSY && (
                <div className="space-y-3 rounded-xl border border-border bg-card p-5">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-24 w-full" />
                </div>
              )}
              {!beside && inspected}
              {screening?.inspected && (
                <ScreeningPanel
                  screening={screening}
                  demonstration={selected?.source === "demonstration"}
                  report={report}
                  disabled={!!busy}
                  onPreview={() => fileReport()}
                  onApprove={fileReport}
                />
              )}
              {section && <OpenPanel section={section} noted={found.warnings} />}
            </div>
          </div>
          <AgentPanel
            run={run}
            running={busy === AGENT_BUSY}
            disabled={!!busy}
            titles={Object.fromEntries(found.results.map((item) => [item.url, item.title]))}
            onAsk={ask}
          />
        </>
      )}
    </div>
  );
}
