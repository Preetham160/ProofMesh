"use client";

import { BookOpen, FileSearch, Flag, LoaderCircle, Play, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";

import { approveReport, runWorkflow } from "@/app/actions";
import { Method, METHODS, Notice, Skeleton } from "@/components/search/parts";
import { WorkflowPanel, withReport } from "@/components/search/workflow";
import { Button } from "@/components/ui/button";
import { EXAMPLES } from "@/lib/examples";
import type { Scope, Workflow } from "@/lib/types";

/** What each stage can use. A run reports what it actually used. */
const PLAN = [
  {
    name: "Search",
    Icon: Search,
    what: "Ask the search services in turn until one answers.",
    methods: ["produck", "local"],
  },
  {
    name: "Read the page",
    Icon: FileSearch,
    what: "Read it through a scraping service, or with ProofMesh's own fetcher.",
    methods: ["produck", "direct", "local"],
  },
  {
    name: "Screen",
    Icon: ShieldCheck,
    what: "Remove hidden text and flag instruction wording.",
    methods: ["local"],
  },
  {
    name: "Open the best section",
    Icon: BookOpen,
    what: "Return one section, marked as untrusted text.",
    methods: ["local"],
  },
  {
    name: "Report",
    Icon: Flag,
    what: "Search GitHub for a duplicate. A new issue is written only if you approve it.",
    methods: ["produck"],
  },
] as const;

const WHAT_METHODS_MEAN: [keyof typeof METHODS, string][] = [
  ["produck", "A service reached through the Produck MCP server."],
  ["direct", "ProofMesh's own request to the page. Not Produck."],
  ["local", "Code on this machine. Nothing leaves it."],
  ["simulated", "A failure you switched on. The service was not called."],
];

export function WorkflowRunner() {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("index");
  const [flow, setFlow] = useState<Workflow | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [retry, setRetry] = useState<{ text: string; where: Scope } | null>(null);
  const [, startTransition] = useTransition();

  function run(text: string, where: Scope) {
    setQuery(text);
    setScope(where);
    setFlow(null);
    setError("");
    setRetry(null);
    setBusy("Running the workflow, this can take a few minutes");
    startTransition(async () => {
      try {
        const answer = await runWorkflow(text, where);
        if (answer.ok) setFlow(answer.data);
        else setError(answer.error);
        if (!answer.ok) setRetry({ text, where });
      } catch {
        setError("The request did not complete.");
        setRetry({ text, where });
      } finally {
        setBusy("");
      }
    });
  }

  // A write is never offered again with one click.
  function approve(url: string, approval: string) {
    setError("");
    setRetry(null);
    setBusy("Filing the report");
    startTransition(async () => {
      try {
        const answer = await approveReport(url, approval);
        if (!answer.ok) return setError(answer.error);
        setFlow((current) => current && withReport(current, url, answer.data));
      } catch {
        setError("The request did not complete.");
      } finally {
        setBusy("");
      }
    });
  }

  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-input bg-raised p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim()) run(query.trim(), scope);
        }}
      >
        <label className="min-w-0 basis-full md:basis-auto md:grow">
          <span className="sr-only">Question for the workflow</span>
          <input
            className="h-11 w-full rounded-lg border border-input bg-well px-3.5 placeholder:text-subtle"
            placeholder="What should the workflow look for?"
            maxLength={500}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="grow md:grow-0">
          <span className="sr-only">Source</span>
          <select
            className="h-11 w-full rounded-lg border border-input bg-well px-3 text-sm"
            value={scope}
            onChange={(event) => setScope(event.target.value as Scope)}
          >
            <option value="index">Local index (demo pages)</option>
            <option value="web">Live web</option>
          </select>
        </label>
        <Button type="submit" size="lg" className="grow md:grow-0" disabled={!!busy || !query.trim()}>
          <Play aria-hidden />
          Run the workflow
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-[13px] text-subtle">
        Try:
        {EXAMPLES.map((example) => (
          <Button
            key={example.query}
            variant="outline"
            size="sm"
            title={example.query}
            disabled={!!busy}
            onClick={() => run(example.query, example.scope)}
          >
            {example.label}
          </Button>
        ))}
        <span role="status" className="flex items-center gap-2 font-medium text-foreground">
          {busy && (
            <>
              <LoaderCircle aria-hidden className="size-4 animate-spin text-evidence" />
              {busy}…
            </>
          )}
        </span>
      </div>

      {error && (
        <div className="space-y-2">
          <Notice>{error}</Notice>
          {retry && (
            <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run(retry.text, retry.where)}>
              <RotateCcw aria-hidden />
              Try again
            </Button>
          )}
        </div>
      )}

      {busy && !flow && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-5">
          {PLAN.map((stage) => (
            <div key={stage.name} className="flex gap-4">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      )}

      {flow && <WorkflowPanel run={flow} disabled={!!busy} onApprove={approve} />}

      {!flow && !busy && (
        <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="plan">
            <h2 id="plan" className="pb-4 text-base font-semibold tracking-tight">
              What a run does
            </h2>
            <ol>
              {PLAN.map((stage, index) => (
                <li key={stage.name} className="relative flex gap-4 pb-5 last:pb-0">
                  {index < PLAN.length - 1 && (
                    <span aria-hidden className="absolute top-9 bottom-1 left-4 w-px bg-input" />
                  )}
                  <span
                    aria-hidden
                    className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-input text-muted-foreground"
                  >
                    <stage.Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    <p className="flex flex-wrap items-center gap-2 leading-8">
                      <span className="font-mono text-xs text-subtle">0{index + 1}</span>
                      <span className="text-[15px] font-semibold">{stage.name}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">{stage.what}</p>
                    <p className="flex flex-wrap gap-1.5">
                      {stage.methods.map((kind) => (
                        <Method key={kind} kind={kind} />
                      ))}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="methods">
            <h2 id="methods" className="pb-2 text-base font-semibold tracking-tight">
              How a step can be carried out
            </h2>
            <dl className="border-t border-border">
              {WHAT_METHODS_MEAN.map(([kind, what]) => (
                <div key={kind} className="space-y-1.5 border-b border-border py-3">
                  <dt>
                    <Method kind={kind} />
                  </dt>
                  <dd className="text-sm text-muted-foreground">{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}
