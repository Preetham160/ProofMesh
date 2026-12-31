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
  return (
    <div className="overflow-hidden rounded-lg border border-input bg-well">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold">GitHub report</h3>
        <span className="flex flex-wrap gap-2">
          {report.draft?.title.startsWith("[ProofMesh test]") && (
            <Badge tone="warn">demonstration finding</Badge>
          )}
          <Badge tone={tone}>{report.status.replaceAll("_", " ")}</Badge>
        </span>
      </div>
      <dl className="divide-y divide-border">
        <Row name="Finding">{trigger}</Row>
        <Row name="Duplicate check">{duplicate}</Row>
        {report.draft && (
          <Row name="Proposed issue">
            <p className="font-semibold">{report.draft.title}</p>
            <pre className="max-h-64 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
              {report.draft.body}
            </pre>
          </Row>
        )}
        <Row name="Approval">{approval}</Row>
        <Row name="Result">
          {report.detail && <p>{report.detail}</p>}
          {report.existing ? (
            <p className="font-mono text-[13px] break-all">{report.existing}</p>
          ) : (
            <p className="text-muted-foreground">No issue to show.</p>
          )}
        </Row>
      </dl>
      {report.status === "ready" && report.draft && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-400/30 bg-amber-400/10 px-4 py-3">
          <p className="text-sm text-amber-200">
            Not filed. Approving creates the issue on GitHub.
          </p>
          <Button
            className="h-auto min-h-10 max-w-full shrink px-4 py-2 text-left break-all whitespace-normal"
            disabled={disabled}
            onClick={() => onApprove(report.draft!.fingerprint)}
          >
            Approve: create this issue in {report.draft.repo}
          </Button>
        </div>
      )}
    </div>
  );
}
