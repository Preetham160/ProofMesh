import { CircleCheck, CircleX, LoaderCircle, Sparkles } from "lucide-react";

import {
  Badge,
  Caveat,
  Facts,
  Label,
  Panel,
  Skeleton,
  domainOf,
  type Tone,
} from "@/components/search/parts";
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
    <li className="space-y-3 py-4 first:pt-1">
      <p
        className={`text-lg leading-8 break-words ${
          found ? "" : "text-subtle line-through"
        }`}
      >
        {claim.claim || "(no claim)"}
        {source > 0 && (
          <a
            href={`#source-${source}`}
            aria-label={`Source ${source}`}
            className="ml-2 inline-block min-w-5 rounded border border-evidence/45 px-1 text-center align-text-top font-mono text-xs leading-4 text-evidence no-underline transition-colors hover:bg-evidence/15"
          >
            {source}
          </a>
        )}
      </p>
      {claim.quote && (
        <blockquote className="border-l-2 border-evidence/60 pl-3 text-sm leading-6 break-words text-muted-foreground">
          “{claim.quote}”
        </blockquote>
      )}
      <p className="flex flex-wrap items-center gap-2">
        <span
          className={`flex items-center gap-1.5 text-[13px] font-medium ${
            found ? "text-success" : "text-destructive"
          }`}
        >
          <Icon aria-hidden className="size-3.5" />
          {REASONS[claim.status]}
        </span>
        {claim.section_warned && <Badge tone="warn">section carries a warning</Badge>}
      </p>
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
        <p className="max-w-[68ch] text-lg leading-8 break-words whitespace-pre-wrap">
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
        <ul className="divide-y divide-border">
          {backed.map((claim, index) => (
            <ClaimItem key={index} claim={claim} source={numberOf(claim.url)} />
          ))}
        </ul>
      </div>
      {(dropped.length > 0 || claims.other.length > 0) && (
        <div className="space-y-2">
          <h3 className="border-t border-border pt-4 text-sm font-semibold text-warning">
            Left out of the answer
          </h3>
          <ul className="divide-y divide-border">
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

function Sources({ run, titles }: { run: AgentRun; titles: Record<string, string> }) {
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
              className="flex gap-3 rounded-lg border border-border p-3 transition-colors target:border-evidence target:bg-evidence/6"
            >
              <span className="font-mono text-[13px] text-evidence">{index + 1}</span>
              <div className="min-w-0 space-y-1.5">
                <p className="text-sm leading-5 font-medium break-words">
                  {titles[url] || domainOf(url)}
                </p>
                <p className="font-mono text-xs leading-5 text-subtle wrap-anywhere">
                  <span className="text-muted-foreground">{domainOf(url)}</span>
                  <br />
                  {url}
                </p>
                {cited ? (
                  <Badge tone={CITATION_LEVELS[cited.level].tone}>
                    {CITATION_LEVELS[cited.level].label}
                  </Badge>
                ) : (
                  <Badge>not traced</Badge>
                )}
                {cited && cited.sections.length > 0 && (
                  <p className="text-xs text-subtle">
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
  titles,
  onAsk,
}: {
  run: AgentRun | null;
  running: boolean;
  disabled: boolean;
  /** Page titles from the search, by address. Untrusted text. */
  titles: Record<string, string>;
  onAsk: () => void;
}) {
  return (
    <Panel
      id="agent"
      number={5}
      title="Agent response"
      aside={
        <Button disabled={disabled} onClick={onAsk}>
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
        <div className="space-y-3 border-t border-border pt-4">
          <p className="flex items-center gap-3 text-sm">
            <LoaderCircle aria-hidden className="size-4 animate-spin text-evidence" />
            Waiting for the agent. Nothing is shown until its run ends.
          </p>
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-3 w-3/5" />
        </div>
      )}
      {run && (
        <div className="grid grid-cols-1 items-start gap-8 border-t border-border pt-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Answer run={run} />
          <div className="space-y-6">
            <Sources run={run} titles={titles} />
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
