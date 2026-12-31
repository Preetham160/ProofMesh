import { ShieldAlert } from "lucide-react";

import { Badge, Caveat, Facts, Notice, Panel, Route } from "@/components/search/parts";
import { ReportBox } from "@/components/search/report";
import { Button } from "@/components/ui/button";
import type { Inspection, ReportPreview, Screening, Section } from "@/lib/types";

export function InspectPanel({
  inspection,
  section,
  disabled,
  onOpen,
}: {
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
        <p className="font-mono text-[13px] break-all text-cyan-300">{inspection.url}</p>
      </div>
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
              <code key="hash" className="font-mono break-all">
                {provenance.content_hash}
              </code>,
            ],
          ]}
        />
      )}
      {inspection.warnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      <Route steps={inspection.steps.filter((step) => step.step === "fetch")} />
      {outline.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Sections, best match first. Open one to read it.</h3>
          <ul className="max-h-72 overflow-y-auto rounded-lg border border-border">
            {outline.map((item, index) => (
              <li key={item.slice_id} className="not-first:border-t not-first:border-border">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onOpen(item.slice_id)}
                  aria-pressed={section?.slice_id === item.slice_id}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-emerald-400/10"
                >
                  <span className="min-w-0 flex-1 basis-40 text-sm break-words">
                    {item.heading || "(text before the first heading)"}
                  </span>
                  {index === 0 && item.score > 0 && <Badge tone="good">best match</Badge>}
                  <span className="font-mono text-[13px] text-muted-foreground">
                    {item.kind} · {item.chars} chars · match {item.score}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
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
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono tabular-nums">{chars} characters</span>
      </p>
      <div aria-hidden className="h-2 rounded-full bg-muted">
        <div
          className={`h-2 rounded-full ${bar}`}
          style={{ width: `${most ? (chars / most) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}

export function ScreeningPanel({
  screening,
  report,
  disabled,
  onPreview,
  onApprove,
}: {
  screening: Screening;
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
      <div className="space-y-3 rounded-lg bg-well p-4">
        <Amount
          label="An ordinary extractor would pass on"
          chars={ordinary}
          most={most}
          bar="bg-slate-500"
        />
        <Amount label="ProofMesh passes on" chars={screened} most={most} bar="bg-emerald-400" />
        <p className="text-[13px] text-muted-foreground">
          Removed: {removed.length} passage(s). Flagged and still passed on: {flagged}.
        </p>
      </div>
      {!screening.markup_inspected && (
        <Notice>This page arrived as text only, so hidden markup was not checked.</Notice>
      )}
      {screening.detections.length > 0 && (
        <ul className="max-h-80 space-y-3 overflow-y-auto">
          {screening.detections.map((item, index) => {
            const gone = item.action === "removed";
            return (
              <li
                key={index}
                className={`space-y-2 rounded-lg border p-4 ${
                  gone ? "border-red-400/30 bg-red-400/5" : "border-amber-400/30 bg-amber-400/5"
                }`}
              >
                <p className="flex flex-wrap items-center gap-2">
                  <ShieldAlert
                    aria-hidden
                    className={`size-4 ${gone ? "text-red-400" : "text-amber-400"}`}
                  />
                  <span className="mr-1 text-sm font-semibold">
                    {gone ? "Removed before the agent" : "Flagged, still reaches the agent"}
                  </span>
                  <Badge tone={gone ? "bad" : "warn"}>{item.rule}</Badge>
                  <Badge>in {item.location}</Badge>
                </p>
                <code className="block font-mono text-[13px] leading-5 break-words text-muted-foreground">
                  {item.excerpt}
                </code>
              </li>
            );
          })}
        </ul>
      )}
      {screening.detections.length > 0 && (
        <Caveat>
          The excerpts are shown to you only. Removed text is left out of what inspect and open give
          an agent; flagged text is not.
        </Caveat>
      )}
      <Caveat>
        A heuristic screen, not complete protection against prompt injection. No findings does not
        mean the page is safe.
      </Caveat>
      {screening.detections.length > 0 && (
        <Button variant="outline" className="h-10 px-4" disabled={disabled} onClick={onPreview}>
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

export function OpenPanel({ section }: { section: Section }) {
  return (
    <Panel
      number={4}
      title={`Open: ${section.heading || "text before the first heading"}`}
      aside={<Badge>{section.chars} chars</Badge>}
    >
      {section.warnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      <div className="overflow-hidden rounded-lg border border-border">
        <p className="border-b border-border bg-muted px-4 py-2 text-[13px] font-medium">
          Untrusted page text, as an agent receives it
        </p>
        <pre className="max-h-96 overflow-auto bg-well p-4 font-mono text-sm leading-7 break-words whitespace-pre-wrap">
          {section.content}
        </pre>
      </div>
    </Panel>
  );
}
