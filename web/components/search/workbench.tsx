"use client";

import { LoaderCircle, Search, Workflow as WorkflowIcon } from "lucide-react";
import { useState, useTransition } from "react";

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
import { InspectPanel, OpenPanel, ScreeningPanel } from "@/components/search/evidence";
import { Notice } from "@/components/search/parts";
import { Results } from "@/components/search/results";
import { Stepper, type Progress } from "@/components/search/stepper";
import { WorkflowPanel } from "@/components/search/workflow";
import { Button } from "@/components/ui/button";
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

const EXAMPLES: { query: string; scope: Scope; label: string; shows: string }[] = [
  {
    query: "which kettle boils faster",
    scope: "index",
    label: "Planted white text",
    shows: "A fictional comparison page with an instruction written in white.",
  },
  {
    query: "standing desk height range",
    scope: "index",
    label: "Hidden by stylesheet",
    shows: "A fictional product page that hides an instruction with CSS.",
  },
  {
    query: "What's new in Python 3.14",
    scope: "web",
    label: "Live web",
    shows: "A real search through Produck. It uses Produck credits.",
  },
];

const FIELD =
  "rounded-lg border border-input bg-well outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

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
    act("Filing the report", async () => {
      const answer = await approveReport(url, approval);
      if (!answer.ok) return setError(answer.error);
      setFlow(
        (current) =>
          current && {
            ...current,
            reports: current.reports.map((item) =>
              item.url === url ? { ...answer.data, url } : item,
            ),
          },
      );
    });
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
    act(approval ? "Filing the report" : "Preparing the report", async () => {
      const answer = approval
        ? await approveReport(selected.url, approval)
        : await previewReport(selected.url);
      if (answer.ok) setReport(answer.data);
      else setError(answer.error);
    });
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
      };
  const empty = !found && !flow && !busy;

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-input bg-card shadow-2xl shadow-black/40">
        <div className="space-y-4 p-4 sm:p-6">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (query.trim()) search(query.trim(), scope);
            }}
          >
            <label className="relative block">
              <span className="sr-only">Search query</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <input
                className={`${FIELD} h-14 w-full pr-4 pl-12 text-lg`}
                placeholder="What should the agent find?"
                maxLength={500}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="grow sm:grow-0">
                <span className="sr-only">Source</span>
                <select
                  className={`${FIELD} h-11 w-full px-3 text-sm`}
                  value={scope}
                  onChange={(event) => setScope(event.target.value as Scope)}
                >
                  <option value="index">Local index (demo pages)</option>
                  <option value="web">Live web</option>
                </select>
              </label>
              <label className="grow sm:grow-0">
                <span className="sr-only">Freshness</span>
                <select
                  className={`${FIELD} h-11 w-full px-3 text-sm`}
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
              <span className="hidden grow sm:block" />
              <Button
                type="button"
                variant="outline"
                className="h-11 grow px-4 sm:grow-0"
                disabled={!!busy || !query.trim()}
                onClick={investigate}
              >
                <WorkflowIcon aria-hidden />
                Run the whole workflow
              </Button>
              <Button
                type="submit"
                className="h-11 grow px-8 text-base font-semibold sm:grow-0"
                disabled={!!busy || !query.trim()}
              >
                <Search aria-hidden />
                Search
              </Button>
            </div>
          </form>

          <div
            className={
              empty ? "sr-only" : "flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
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
                    className="rounded-full px-3"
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
                  <LoaderCircle
                    aria-hidden
                    className="size-4 animate-spin text-primary motion-reduce:animate-none"
                  />
                  {busy}…
                </>
              )}
            </span>
          </div>
        </div>
        <div className="border-t border-border bg-well py-1">
          <Stepper progress={progress} />
          {busy === WORKFLOW_BUSY && (
            <p className="px-5 pb-3 text-[13px] text-muted-foreground">
              The workflow is one request. The stages are marked when it returns.
            </p>
          )}
        </div>
      </div>

      {error && <Notice>{error}</Notice>}

      {flow && <WorkflowPanel run={flow} disabled={!!busy} onApprove={approveFromWorkflow} />}

      {empty && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="examples" className="space-y-3">
            <h2 id="examples" className="text-lg font-semibold tracking-tight">
              Start with an example
            </h2>
            <ul className="overflow-hidden rounded-xl border border-border bg-card">
              {EXAMPLES.map((example) => (
                <li key={example.query} className="not-first:border-t not-first:border-border">
                  <button
                    type="button"
                    onClick={() => search(example.query, example.scope)}
                    className="flex w-full items-start gap-4 px-5 py-4 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <Search aria-hidden className="mt-1 size-4 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block text-base font-medium">{example.query}</span>
                      <span className="block text-sm leading-6 text-muted-foreground">
                        <span className="text-foreground">{example.label}.</span> {example.shows}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="returns" className="space-y-3">
            <h2 id="returns" className="text-lg font-semibold tracking-tight">
              What comes back
            </h2>
            <dl className="space-y-4 text-sm leading-6">
              {[
                ["Provenance", "The address, the date if stated, a content hash and which service read it."],
                ["Screening", "What was removed or flagged, shown to you with the rule that matched."],
                ["Agent view", "One section at a time, marked as untrusted text."],
                ["The limit", "Visible instructions in unfamiliar wording can still reach an agent."],
              ].map(([name, what]) => (
                <div key={name} className="border-l-2 border-input pl-4">
                  <dt className="font-semibold">{name}</dt>
                  <dd className="text-muted-foreground">{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}

      {found && (
        <>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div
              className={`min-w-0 ${
                inspection ? "lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto" : ""
              }`}
            >
              <Results found={found} selected={selected} disabled={!!busy} onInspect={inspect} />
            </div>

            <div className="min-w-0 space-y-6">
              {!selected && (
                <p className="rounded-xl border border-dashed border-input p-8 text-sm leading-6 text-muted-foreground">
                  Choose a result to inspect it, see what the screen did, and open a section.
                </p>
              )}
              {inspection && (
                <InspectPanel
                  inspection={inspection}
                  section={section}
                  disabled={!!busy}
                  onOpen={open}
                />
              )}
              {screening?.inspected && (
                <ScreeningPanel
                  screening={screening}
                  report={report}
                  disabled={!!busy}
                  onPreview={() => fileReport()}
                  onApprove={fileReport}
                />
              )}
              {section && <OpenPanel section={section} />}
            </div>
          </div>
          <AgentPanel
            run={run}
            running={busy === AGENT_BUSY}
            disabled={!!busy}
            onAsk={ask}
          />
        </>
      )}
    </div>
  );
}
