import { Ban, ChevronRight, FileCheck, FileSearch, Flag } from "lucide-react";
import Link from "next/link";

import { Badge, Caveat, Facts, Notice, Panel, Route, domainOf } from "@/components/search/parts";
import { ReportBox } from "@/components/search/report";
import { Button } from "@/components/ui/button";
import type { Inspection, ReportPreview, Screening, SearchResult, Section } from "@/lib/types";

/** The four things known about the chosen result. Nothing is shown before it is known. */
export function EvidenceSummary({
  result,
  screening,
}: {
  result: SearchResult | null;
  screening: Screening | null;
}) {
  const removed = screening?.detections.filter((item) => item.action === "removed").length ?? 0;
  const flagged = (screening?.detections.length ?? 0) - removed;
  const known = !!screening?.inspected;
  const cells: [string, string, string][] = [
    [
      "Screening",
      known ? (screening.markup_inspected ? "Done" : "Text only") : "Not run",
      known && !screening.markup_inspected ? "text-warning" : "",
    ],
    ["Removed", known ? String(removed) : "–", removed ? "text-destructive" : ""],
    ["Flagged", known ? String(flagged) : "–", flagged ? "text-warning" : ""],
    ["Trust, at search", result?.trust != null ? String(result.trust) : "–", ""],
  ];
  return (
    <section
      aria-label="Evidence summary"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <p className="border-b border-border px-4 py-2.5 text-[13px] text-subtle sm:px-5">
        {result ? (
          <>
            Evidence for <span className="font-mono text-evidence">{domainOf(result.url)}</span>
          </>
        ) : (
          "Choose a result to inspect it. What the screen did will appear here."
        )}
      </p>
      <dl className="grid grid-cols-2 sm:grid-cols-4">
        {cells.map(([name, value, tone]) => (
          <div
            key={name}
            className="border-border px-4 py-3 not-first:border-l max-sm:nth-3:border-t max-sm:nth-3:border-l-0 max-sm:nth-4:border-t sm:px-5"
          >
            <dt className="text-xs text-subtle">{name}</dt>
            <dd
              className={`mt-1 font-mono text-lg font-medium tabular-nums ${
                value === "–" || value === "Not run" ? "text-faint" : tone
              }`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function InspectPanel({
  inspection,
  section,
  disabled,
  noted,
  onOpen,
}: {
  /** Warnings already on screen above the results, so they are not said twice. */
  noted: string[];
  inspection: Inspection;
  section: Section | null;
  disabled: boolean;
  onOpen: (sliceId: string) => void;
}) {
  const { provenance } = inspection;
  const outline = [...inspection.outline].sort((a, b) => b.score - a.score);
  return (
    <Panel
      number={2}
      title="Inspect"
      aside={
        <Badge tone={inspection.status === "ok" ? "good" : "bad"}>{inspection.status}</Badge>
      }
    >
      <div className="space-y-1">
        <p className="text-base leading-6 font-semibold break-words">
          {inspection.title || "(no title)"}
        </p>
        <p className="font-mono text-xs break-all text-evidence">{inspection.url}</p>
      </div>
      {inspection.warnings
        .filter((warning) => !noted.includes(warning))
        .map((warning) => (
          <Notice key={warning} quiet>
            {warning}
          </Notice>
        ))}
      {outline.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Sections, best match first. Open one to read it.</h3>
          <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {outline.map((item, index) => (
              <li key={item.slice_id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onOpen(item.slice_id)}
                  aria-pressed={section?.slice_id === item.slice_id}
                  className="group flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-left transition-colors hover:bg-raised focus-visible:-outline-offset-2 aria-pressed:bg-higher"
                >
                  <span className="min-w-0 flex-1 basis-40 text-sm break-words">
                    {item.heading || "(text before the first heading)"}
                  </span>
                  {index === 0 && item.score > 0 && <Badge tone="good">best match</Badge>}
                  <span className="font-mono text-xs text-subtle">
                    {item.kind}, {item.chars} chars, match {item.score}
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="size-4 text-faint group-hover:text-foreground group-aria-pressed:text-primary"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {provenance && (
        <Facts
          items={[
            ["Read by", provenance.fetched_by === "corpus" ? "demo corpus" : provenance.fetched_by],
            ["Published", inspection.published_at?.slice(0, 10) ?? "not stated"],
            [
              "Fetched",
              provenance.fetched_at
                ? `${provenance.fetched_at.slice(0, 16).replace("T", " ")} UTC`
                : "not recorded",
            ],
            ["Hidden markup", provenance.markup_inspected ? "inspected" : "not inspected"],
            [
              "Content hash",
              <code key="hash" className="font-mono text-xs break-all">
                {provenance.content_hash}
              </code>,
            ],
          ]}
        />
      )}
      <Route steps={inspection.steps.filter((step) => step.step === "fetch")} />
    </Panel>
  );
}

/** How much text each reader is handed, on one scale. */
function Amount({
  label,
  chars,
  most,
  bar,
}: {
  label: string;
  chars: number;
  most: number;
  bar: string;
}) {
  return (
    <div className="space-y-1.5" title={`${label}: ${chars} characters`}>
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono tabular-nums">{chars} characters</span>
      </p>
      <div aria-hidden className="h-1.5 rounded-r bg-raised">
        <div
          className={`h-1.5 rounded-r ${bar}`}
          style={{ width: `${most ? (chars / most) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}

export function ScreeningPanel({
  screening,
  demonstration,
  report,
  disabled,
  onPreview,
  onApprove,
}: {
  screening: Screening;
  demonstration: boolean;
  report: ReportPreview | null;
  disabled: boolean;
  onPreview: () => void;
  onApprove: (approval: string) => void;
}) {
  const ordinary = screening.chars_ordinary ?? 0;
  const screened = screening.chars_screened ?? 0;
  const most = Math.max(ordinary, screened);
  const removed = screening.detections.filter((item) => item.action === "removed");
  const flagged = screening.detections.length - removed.length;
  return (
    <Panel
      number={3}
      title="Security screening"
      aside={
        screening.detections.length ? (
          <Badge tone={removed.length ? "bad" : "warn"}>
            {screening.detections.length} finding(s)
          </Badge>
        ) : (
          <Badge>no findings</Badge>
        )
      }
    >
      <div className="space-y-3">
        <Amount
          label="An ordinary extractor would pass on"
          chars={ordinary}
          most={most}
          bar="bg-faint"
        />
        <Amount label="ProofMesh passes on" chars={screened} most={most} bar="bg-evidence" />
        <p className="text-[13px] text-subtle">
          Removed: {removed.length} passage(s). Flagged and still passed on: {flagged}.
        </p>
      </div>
      {!screening.markup_inspected && (
        <Notice>This page arrived as text only, so hidden markup was not checked.</Notice>
      )}
      {screening.detections.length > 0 && (
        <ul className="max-h-96 space-y-2 overflow-y-auto">
          {screening.detections.map((item, index) => {
            const gone = item.action === "removed";
            const Icon = gone ? Ban : Flag;
            return (
              <li
                key={index}
                className={`space-y-2 rounded-r-lg border-l-2 px-4 py-3 ${
                  gone ? "border-destructive bg-destructive/6" : "border-warning bg-warning/6"
                }`}
              >
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span
                    className={`flex items-center gap-2 text-sm font-semibold ${
                      gone ? "text-destructive" : "text-warning"
                    }`}
                  >
                    <Icon aria-hidden className="size-4" />
                    {gone ? "Removed before the agent" : "Flagged, still reaches the agent"}
                  </span>
                  <span className="font-mono text-xs text-subtle">
                    rule {item.rule}, in {item.location}
                  </span>
                </p>
                <code
                  className={`block font-mono text-[13px] leading-6 break-words text-muted-foreground ${
                    gone ? "line-through decoration-destructive/70" : ""
                  }`}
                >
                  {item.excerpt}
                </code>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-r-lg border-l-2 border-evidence bg-evidence/6 px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-evidence">
          <FileCheck aria-hidden className="size-4" />
          Preserved
        </p>
        <p className="text-[13px] text-muted-foreground">
          {screened} characters pass to the agent. Open a section to read them.
        </p>
      </div>
      {demonstration && (
        <p className="text-[13px]">
          <Link href="/compare" className="inline-flex items-center gap-2 rounded text-evidence underline underline-offset-4">
            <FileSearch aria-hidden className="size-3.5" />
            See original and screened text side by side
          </Link>
        </p>
      )}
      <div className="space-y-2">
        {screening.detections.length > 0 && (
          <Caveat>
            The excerpts are shown to you only. Removed text is left out of what inspect and open
            give an agent; flagged text is not.
          </Caveat>
        )}
        <Caveat>
          A heuristic screen, not complete protection against prompt injection. No findings does not
          mean the page is safe.
        </Caveat>
      </div>
      {screening.detections.length > 0 && (
        <Button variant="outline" disabled={disabled} onClick={onPreview}>
          Preview a GitHub report
        </Button>
      )}
      {report && (
        <ReportBox
          report={report}
          trigger={`The screen removed ${removed.length} and flagged ${flagged} passage(s) on this page.`}
          disabled={disabled}
          onApprove={onApprove}
        />
      )}
    </Panel>
  );
}

export function OpenPanel({ section, noted }: { section: Section; noted: string[] }) {
  return (
    <Panel
      number={4}
      title={`Open: ${section.heading || "text before the first heading"}`}
      aside={<Badge>{section.chars} chars</Badge>}
    >
      {section.warnings
        .filter((warning) => !noted.includes(warning))
        .map((warning) => (
          <Notice key={warning} quiet>
            {warning}
          </Notice>
        ))}
      <figure className="overflow-hidden rounded-lg border border-border bg-well">
        <figcaption className="flex items-center gap-2 border-b border-border px-4 py-2 font-mono text-[11px] tracking-wide text-subtle uppercase">
          Untrusted page text, as an agent receives it
        </figcaption>
        <pre className="max-h-96 overflow-auto p-4 font-mono text-[13px] leading-7 break-words whitespace-pre-wrap">
          {section.content}
        </pre>
      </figure>
    </Panel>
  );
}
