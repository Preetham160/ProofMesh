import { Check, Clock, Lock, Minus, ShieldAlert, X } from "lucide-react";
import type { ReactNode } from "react";

import { Badge, type Tone } from "@/components/search/parts";
import { Button } from "@/components/ui/button";
import type { ReportPreview } from "@/lib/types";

/** What each status from the API means for the duplicate check and for the write. */
function states(status: string): { duplicate: string; approval: string; tone: Tone } {
  const not = "Not available. Nothing was written.";
  const clear = "No existing issue found.";
  switch (status) {
    case "ready":
      return { duplicate: clear, approval: "Waiting for you. Nothing has been written.", tone: "warn" };
    case "approval_required":
      return { duplicate: clear, approval: "Did not match. Nothing was written.", tone: "warn" };
    case "created":
      return { duplicate: `${clear.slice(0, -1)} before filing.`, approval: "Approved and filed.", tone: "good" };
    case "failed":
      return { duplicate: `${clear.slice(0, -1)} before filing.`, approval: "Approved, but the write failed.", tone: "bad" };
    case "unconfirmed":
      return { duplicate: `${clear.slice(0, -1)} before filing.`, approval: "Approved, but GitHub gave no clear answer.", tone: "warn" };
    case "duplicate":
      return { duplicate: "An existing report was found.", approval: "Not needed. Nothing was written now.", tone: "good" };
    case "not_configured":
      return { duplicate: "Not run: no report repository is configured.", approval: not, tone: "warn" };
    case "connect_required":
      return { duplicate: "Not run: GitHub is not connected in Produck.", approval: not, tone: "warn" };
    case "check_failed":
      return { duplicate: "The check failed, so nothing can be filed.", approval: not, tone: "bad" };
    default:
      return { duplicate: "Not run.", approval: not, tone: "plain" };
  }
}

type Mark = { label: string; tone: Tone };

/** Previewed, then approval, submission and a read-back; or where it stopped instead. */
function progress(status: string, verified: boolean | null | undefined): Mark[] {
  const done = (label: string): Mark => ({ label, tone: "good" });
  const waiting = (label: string): Mark => ({ label, tone: "warn" });
  const later = (label: string): Mark => ({ label, tone: "plain" });
  const bad = (label: string): Mark => ({ label, tone: "bad" });
  const start = [done("Finding identified"), done("Report drafted"), done("Previewed")];
  const approved = [...start, done("Approved")];
  switch (status) {
    case "ready":
    case "approval_required":
      return [...start, waiting("Awaiting approval"), later("Submitted"), later("Verified")];
    case "created":
      return [
        ...approved,
        done("Submitted"),
        verified
          ? done("Verified")
          : verified === false
            ? bad("Does not match")
            : waiting("Not verified"),
      ];
    case "unconfirmed":
      return [...approved, waiting("Submission unconfirmed")];
    case "failed":
      return [...approved, bad("Failed")];
    case "duplicate":
      return [...start, done("Duplicate: nothing written")];
    default:
      return [...start, bad("Cannot be filed")];
  }
}

const MARKS = {
  good: { Icon: Check, look: "border-success/60 bg-success/10 text-success", line: "bg-success/50" },
  warn: { Icon: Clock, look: "border-warning bg-warning/10 text-warning", line: "bg-warning/60" },
  bad: { Icon: X, look: "border-destructive/70 bg-destructive/10 text-destructive", line: "bg-destructive/60" },
  plain: { Icon: Minus, look: "border-input text-faint", line: "bg-input" },
  external: { Icon: Check, look: "border-evidence/60 text-evidence", line: "bg-evidence/50" },
  simulated: { Icon: Minus, look: "border-dashed border-faint text-faint", line: "bg-input" },
};

/** Where the report stands, as a track: down on a phone, across when there is room. */
function Track({ marks }: { marks: Mark[] }) {
  return (
    <ol aria-label="Report progress" className="flex flex-col gap-2 px-4 py-4 @xl:flex-row @xl:gap-0">
      {marks.map((mark) => {
        const { Icon, look, line } = MARKS[mark.tone];
        return (
          <li key={mark.label} className="relative flex items-center gap-2.5 @xl:flex-1 @xl:flex-col @xl:items-start @xl:gap-2 @xl:pr-3">
            <span aria-hidden className={`hidden h-0.5 w-full rounded-full @xl:block ${line}`} />
            <span className="flex items-center gap-2">
              <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border ${look}`}>
                <Icon className="size-3" />
              </span>
              <span className={`text-[13px] leading-5 ${mark.tone === "plain" ? "text-subtle" : "font-medium"}`}>
                {mark.label}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm font-semibold">{name}</dt>
      <dd className="min-w-0 space-y-2 text-sm leading-6 break-words">{children}</dd>
    </div>
  );
}

/** The draft issue and the only button that can write to GitHub. */
export function ReportBox({
  report,
  trigger,
  disabled,
  onApprove,
}: {
  report: ReportPreview;
  /** What the screen did that led here. */
  trigger: string;
  disabled: boolean;
  onApprove: (approval: string) => void;
}) {
  const { duplicate, approval, tone } = states(report.status);
  const fixture = report.draft?.title.startsWith("[ProofMesh test]");
  return (
    <section aria-label="GitHub report" className="@container overflow-hidden rounded-xl border border-input bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold">GitHub report</h3>
        <span className="flex flex-wrap gap-2">
          {fixture && <Badge tone="warn">demonstration finding</Badge>}
          <Badge tone={tone}>{report.status.replaceAll("_", " ")}</Badge>
        </span>
      </div>
      {fixture && (
        <p className="border-b border-border bg-raised/60 px-4 py-2 text-[13px] text-muted-foreground">
          A fictional demonstration fixture, not a real security incident.
        </p>
      )}
      {report.draft && <Track marks={progress(report.status, report.verified)} />}
      <dl className="divide-y divide-border border-t border-border">
        <Row name="Finding">{trigger}</Row>
        <Row name="Duplicate check">{duplicate}</Row>
        {report.draft && (
          <Row name="Proposed issue">
            <p className="font-semibold">{report.draft.title}</p>
            <details open={report.status === "ready"}>
              <summary className="rounded text-[13px] text-muted-foreground hover:text-foreground">
                Issue text, exactly as it would be sent
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-border bg-well p-3 font-mono text-xs leading-6 break-words whitespace-pre-wrap">
                {report.draft.body}
              </pre>
            </details>
          </Row>
        )}
        <Row name="Approval">{approval}</Row>
        <Row name="Result">
          {report.detail && <p>{report.detail}</p>}
          {report.existing?.startsWith("https://github.com/") ? (
            <a
              href={report.existing}
              target="_blank"
              rel="noreferrer"
              className="block rounded font-mono text-xs break-all text-evidence underline underline-offset-4"
            >
              {report.existing}
            </a>
          ) : report.existing ? (
            <p className="font-mono text-xs break-all">{report.existing}</p>
          ) : (
            <p className="text-subtle">No issue to show.</p>
          )}
        </Row>
      </dl>
      {report.status === "ready" && report.draft && (
        <div className="space-y-3 border-t-2 border-warning/60 bg-warning/6 px-4 py-4">
          <p className="flex items-start gap-2.5 text-sm leading-6">
            <ShieldAlert aria-hidden className="mt-1 size-4 shrink-0 text-warning" />
            <span>
              <strong className="font-semibold text-warning">External write.</strong> Not filed.
              Approving creates the issue on GitHub, and it cannot be undone from here.
            </span>
          </p>
          <Button
            variant="write"
            className="h-auto min-h-11 max-w-full shrink px-4 py-2 text-left wrap-anywhere whitespace-normal"
            disabled={disabled}
            onClick={() => onApprove(report.draft!.fingerprint)}
          >
            <Lock aria-hidden />
            Approve: create this issue in {report.draft.repo}
          </Button>
        </div>
      )}
    </section>
  );
}
