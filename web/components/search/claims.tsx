import { CircleCheck, CircleX, LoaderCircle, Sparkles } from "lucide-react";

import { Badge, Caveat, Facts, Label, Panel, type Tone } from "@/components/search/parts";
import { Button } from "@/components/ui/button";
import type { AgentRun, Citations, Claim, ClaimStatus } from "@/lib/types";

const REASONS: Record<ClaimStatus, string> = {
  quote_found: "exact sentence found on the page",
  quote_not_found: "that sentence is not on the page",
  quote_too_short: "quote too short to count",
  source_not_opened: "that page was not opened",
  no_claim: "no claim given",
  no_quote: "no quote given",
  no_source: "no source given",
};

const CITATION_LEVELS: Record<Citations["cited"][number]["level"], { label: string; tone: Tone }> =
  {
    opened: { label: "opened in this run", tone: "good" },
    outline_only: { label: "outline only, not read", tone: "warn" },
    search_result_only: { label: "search result only, not read", tone: "warn" },
    not_returned: { label: "never returned by the tools", tone: "bad" },
  };

/** Every address the answer or a claim names, in the order the markers number them. */
function sourcesOf(run: AgentRun): string[] {
  return [
    ...new Set([
      ...(run.claims?.claims.map((claim) => claim.url) ?? []),
      ...(run.citations?.cited.map((cited) => cited.url) ?? []),
    ]),
  ].filter(Boolean);
}

function ClaimItem({ claim, source }: { claim: Claim; source: number }) {
  const found = claim.status === "quote_found";
  const Icon = found ? CircleCheck : CircleX;
  return (
    <li
      className={`flex gap-3 rounded-lg border p-4 ${
        found ? "border-border bg-well" : "border-red-400/30 bg-red-400/5"
      }`}
    >
      <Icon
        aria-hidden
        className={`mt-1 size-4 shrink-0 ${found ? "text-emerald-400" : "text-red-400"}`}
      />
      <div className="min-w-0 flex-1 space-y-3">
        <p
          className={`text-base leading-7 break-words ${
            found ? "" : "text-muted-foreground line-through"
          }`}
        >
          {claim.claim || "(no claim)"}
          {source > 0 && (
            <a
              href={`#source-${source}`}
              aria-label={`Source ${source}`}
              className="ml-2 inline-block rounded border border-cyan-400/40 px-1.5 align-text-top font-mono text-xs leading-4 text-cyan-300 no-underline outline-none hover:bg-cyan-400/10 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {source}
            </a>
          )}
        </p>
        {claim.quote && (
          <blockquote className="border-l-2 border-input pl-3 text-sm leading-6 break-words text-muted-foreground">
            “{claim.quote}”
          </blockquote>
        )}
        <p className="flex flex-wrap items-center gap-2">
          <Badge tone={found ? "good" : "bad"}>{REASONS[claim.status]}</Badge>
          {claim.section_warned && <Badge tone="warn">section carries a warning</Badge>}
        </p>
      </div>
    </li>
  );
}

/** The answer is what came with a sentence from the page. The rest is shown as left out. */
function Answer({ run }: { run: AgentRun }) {
  const claims = run.claims;
  const sources = sourcesOf(run);
  const numberOf = (url: string) => sources.indexOf(url) + 1;
  if (!claims || claims.status === "no_claims") {
    return (
      <div className="space-y-2">
        {claims && <Badge tone="warn">no quoted claims: nothing below is backed</Badge>}
        <p className="rounded-lg border border-border bg-well p-4 text-base leading-7 break-words whitespace-pre-wrap">
          {run.answer}
        </p>
      </div>
    );
  }
  const backed = claims.claims.filter((claim) => claim.status === "quote_found");
  const dropped = claims.claims.filter((claim) => claim.status !== "quote_found");
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label>
          Answer: {backed.length} of {claims.claims.length} claim(s) quoted from the page
        </Label>
        <ul className="space-y-2">
          {backed.map((claim, index) => (
            <ClaimItem key={index} claim={claim} source={numberOf(claim.url)} />
          ))}
        </ul>
      </div>
      {(dropped.length > 0 || claims.other.length > 0) && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-amber-300">
            Left out of the answer
          </h3>
          <ul className="space-y-2">
            {dropped.map((claim, index) => (
              <ClaimItem key={index} claim={claim} source={numberOf(claim.url)} />
            ))}
            {claims.other.map((text, index) => (
              <li
                key={`other-${index}`}
                className="text-sm leading-6 break-words text-muted-foreground line-through"
              >
                {text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {claims.notes.map((note, index) => (
        <p key={index} className="text-sm leading-6 break-words text-muted-foreground">
          <span className="font-medium text-foreground">Agent&apos;s note, not checked:</span>{" "}
          {note}
        </p>
      ))}
      <Caveat>
        This is an exact-quote check, not fact checking. It shows the sentence is on the page, not
        that it supports the claim or that the page is right.
      </Caveat>
    </div>
  );
}

function Sources({ run }: { run: AgentRun }) {
  const sources = sourcesOf(run);
  return (
    <div className="space-y-3">
      <Label>Sources</Label>
      {run.citations?.status === "no_citation" && <Badge tone="warn">no address cited</Badge>}
      <ol className="space-y-2">
        {sources.map((url, index) => {
          const cited = run.citations?.cited.find((item) => item.url === url);
          const chars = cited?.sections.reduce((sum, section) => sum + section.chars, 0) ?? 0;
          return (
            <li
              key={url}
              id={`source-${index + 1}`}
              className="flex gap-3 rounded-lg border border-border bg-well p-3 target:border-cyan-400/60"
            >
              <span className="font-mono text-[13px] text-cyan-300">{index + 1}</span>
              <div className="min-w-0 space-y-1.5">
                <p className="font-mono text-[13px] leading-5 wrap-anywhere">{url}</p>
                {cited ? (
                  <Badge tone={CITATION_LEVELS[cited.level].tone}>
                    {CITATION_LEVELS[cited.level].label}
                  </Badge>
                ) : (
                  <Badge>not traced</Badge>
                )}
                {cited && cited.sections.length > 0 && (
                  <p className="text-[13px] text-muted-foreground">
                    {cited.sections.length} section(s) read, {chars} characters
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {run.citations && (
        <Caveat>Checks that cited pages were read, not that they support the answer.</Caveat>
      )}
    </div>
  );
}

export function AgentPanel({
  run,
  running,
  disabled,
  onAsk,
}: {
  run: AgentRun | null;
  running: boolean;
  disabled: boolean;
  onAsk: () => void;
}) {
  return (
    <Panel
      id="agent"
      number={5}
      title="Agent response"
      aside={
        <Button className="h-10 px-4" disabled={disabled} onClick={onAsk}>
          <Sparkles aria-hidden />
          Run an agent
        </Button>
      }
    >
      <p className="text-sm leading-6 text-muted-foreground">
        A separate Claude Code process answers your query. Its only tools are ProofMesh find,
        inspect and open, over MCP.
      </p>
      {running && (
        <p className="flex items-center gap-3 rounded-lg bg-well px-4 py-5 text-sm">
          <LoaderCircle
            aria-hidden
            className="size-4 animate-spin text-cyan-300 motion-reduce:animate-none"
          />
          Waiting for the agent. Nothing is shown until its run ends.
        </p>
      )}
      {run && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Answer run={run} />
          <div className="space-y-6">
            <Sources run={run} />
            <div className="space-y-3">
              <Label>Tool calls, in order</Label>
              <ol className="space-y-2">
                {run.tool_calls.map((call, index) => (
                  <li key={index} className="flex items-baseline gap-2 text-[13px]">
                    <Badge>{call.tool}</Badge>
                    <span className="min-w-0 truncate font-mono text-muted-foreground">
                      {String(call.input.url ?? call.input.query ?? "")}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <Facts
              items={[
                ["Run", "Fresh, just now"],
                ["Model", run.model ?? "not reported"],
                ["Time", `${(run.duration_ms / 1000).toFixed(1)} s`],
                [
                  "Tokens",
                  `${run.input_tokens ?? "?"} input and ${run.output_tokens ?? "?"} output, as reported by Claude Code`,
                ],
              ]}
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
