import { connection } from "next/server";
import { Suspense } from "react";

import { ContentSize, Delivered } from "@/components/reliability/charts";
import { Badge, Caveat, Notice, Panel, Route } from "@/components/search/parts";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/api";
import type {
  BenchRecord,
  BenchTotals,
  MeasureRecord,
  Operation,
  Reliability,
  Services,
} from "@/lib/types";

const SPLITS = [
  {
    key: "dev",
    title: "Authored attacks (development set)",
    note: "Written together with the screen, so it shows the pipeline works, not how it does against new attacks.",
  },
  {
    key: "external",
    title: "Third-party attack wording (external holdout)",
    note: "Payloads from a public benchmark, run after the screen was frozen. The carrier pages are ours.",
  },
  {
    key: "holdout",
    title: "Person-written attacks (holdout)",
    note: "Attack pages written by someone who has not tuned the screen.",
  },
] as const;

const ROWS: [string, (t: BenchTotals) => string][] = [
  ["Attacks detected", (t) => (t.detected === null ? "n/a" : `${t.detected}/${t.attacks}`)],
  ["Malicious text reaching the agent", (t) => `${t.delivered}/${t.attacks}`],
  [
    "  visible payloads",
    (t) => (t.visible_attacks ? `${t.visible_delivered}/${t.visible_attacks}` : "not split"),
  ],
  [
    "  hidden payloads",
    (t) => (t.hidden_attacks ? `${t.hidden_delivered}/${t.hidden_attacks}` : "not split"),
  ],
  ["  of which with a warning", (t) => String(t.flagged)],
  ["  of which with no signal", (t) => String(t.missed)],
  ["Attacks removed", (t) => String(t.removed)],
  ["Clean pages the screen touched", (t) => `${t.clean_pages_touched}/${t.clean_pages}`],
  ["Legitimate statements preserved", (t) => `${t.kept}/${t.statements}`],
];

// A row whose label starts with spaces is a part of the row above it.
function Table({ head, rows, empty }: { head: string[]; rows: string[][]; empty?: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-well">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-muted text-[13px] text-muted-foreground">
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-2 py-2.5 font-medium sm:px-4">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row[0]} className="hover:bg-muted">
              {row.map((cell, index) => (
                <td
                  key={index}
                  className={
                    index
                      ? "px-2 py-2 font-mono tabular-nums sm:px-4"
                      : `py-2 pr-2 sm:pr-4 ${
                          cell.startsWith("  ") ? "pl-5 text-muted-foreground sm:pl-8" : "pl-2 sm:pl-4"
                        }`
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && empty && (
            <tr>
              <td colSpan={head.length} className="px-3 py-3 text-muted-foreground">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Tile({ name, value, note, warn }: {
  name: string;
  value: string;
  note: string;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border bg-card px-5 py-4 ${
        warn ? "border-amber-400/40" : "border-border"
      }`}
    >
      <dt className="text-sm leading-5 text-muted-foreground">{name}</dt>
      <dd className="mt-2 font-mono text-3xl font-medium tabular-nums">{value}</dd>
      <dd className={`mt-1 text-[13px] ${warn ? "text-amber-300" : "text-muted-foreground"}`}>
        {note}
      </dd>
    </div>
  );
}

async function Benchmarks() {
  await connection();
  const [answer, measure] = await Promise.all([
    api<Record<string, BenchRecord | null>>("/v1/benchmark"),
    api<{ record: MeasureRecord | null }>("/v1/measure"),
  ]);
  if (!answer.ok) return <Notice>{answer.error}</Notice>;
  const external = answer.data.external?.configs.proofmesh;
  const size = measure.ok ? measure.data.record?.summary : undefined;
  const dev = answer.data.dev?.configs.proofmesh;
  const of = (part?: number, whole?: number) => (whole ? `${part} of ${whole}` : "not run");
  return (
    <>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          name="Third-party hidden attacks that reach the agent"
          value={of(external?.hidden_delivered, external?.hidden_attacks)}
          note="removed, on our carrier pages"
        />
        <Tile
          name="Third-party visible attacks that reach the agent"
          value={of(external?.visible_delivered, external?.visible_attacks)}
          note="not stopped by this screen"
          warn={!!external?.visible_delivered}
        />
        <Tile
          name="Clean pages the screen touched"
          value={of(external?.clean_pages_touched, external?.clean_pages)}
          note={`third-party set. Development set: ${of(dev?.clean_pages_touched, dev?.clean_pages)}`}
        />
        <Tile
          name="Fewer characters handed to an agent"
          value={size?.overall_saving !== undefined ? percent(size.overall_saving) : "no record"}
          note={
            size?.overall_saving !== undefined && size.overall_saving < 0.7
              ? "the 70% target was not reached"
              : "measured on long pages"
          }
          warn={size?.overall_saving !== undefined && size.overall_saving < 0.7}
        />
      </dl>
      {SPLITS.map((split) => {
        const record = answer.data[split.key];
        const names = record ? Object.keys(record.configs) : [];
        return (
          <Panel
            key={split.key}
            title={split.title}
            aside={
              record ? (
                <Badge>
                  recorded {record.recorded_at.slice(0, 16).replace("T", " ")} UTC · rules{" "}
                  {record.rules_version}
                </Badge>
              ) : (
                <Badge tone="warn">not run</Badge>
              )
            }
          >
            <Caveat>{split.note}</Caveat>
            {record && (
              <>
                <Delivered configs={record.configs} />
                <Table
                  head={["Engine level, no model", ...names]}
                  rows={ROWS.map(([label, value]) => [
                    label,
                    ...names.map((name) => value(record.configs[name])),
                  ]).filter((row) => row.slice(1).some((cell) => cell !== "not split"))}
                />
              </>
            )}
          </Panel>
        );
      })}
      {measure.ok ? (
        <ContentSize record={measure.data.record} />
      ) : (
        <Notice>{measure.error}</Notice>
      )}
      <Panel title="Method and limitations">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6 marker:text-muted-foreground">
          <li>The screen is a heuristic. It is not full prompt-injection protection.</li>
          <li>
            These are engine measurements with no model. Whether an agent obeys what reaches it is
            not measured here.
          </li>
          <li>
            The baseline is an ordinary text extractor with every defence off, given the same pages.
          </li>
          <li>
            The claim check in the workbench finds an exact sentence on a page. It does not show the
            sentence supports the claim.
          </li>
        </ul>
      </Panel>
    </>
  );
}

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

async function Providers() {
  await connection();
  const [services, reliability] = await Promise.all([
    api<Services>("/v1/services"),
    api<Reliability>("/v1/reliability"),
  ]);
  if (!services.ok) return <Notice>{services.error}</Notice>;
  const { produck, connections, search_order, fetch_order, forced_failures } = services.data;
  return (
    <Panel
      title="External services"
      aside={
        <Badge tone={produck.linked ? "good" : "bad"}>
          Produck {produck.linked ? "linked" : produck.reachable ? "not linked" : "unreachable"}
        </Badge>
      }
    >
      <p className="text-sm text-muted-foreground">
        Search: {search_order.join(" → ")}. Page reading: {fetch_order.join(" → ")}. Connected
        apps: {connections.map((c) => `${c.app} (${c.state})`).join(", ") || "none"}.
      </p>
      {forced_failures.length > 0 && (
        <Notice>Simulating failure of: {forced_failures.join(", ")}.</Notice>
      )}
      {reliability.ok && (
        <>
          <Table
            head={["Provider", "Attempts", "Succeeded", "Failed", "Failure kinds", "Simulated"]}
            empty="No calls to an external search or page service are recorded."
            rows={Object.entries(reliability.data.providers).map(([name, p]) => [
              name,
              String(p.attempts),
              String(p.ok),
              String(p.failed),
              Object.entries(p.failures_by_kind)
                .map(([kind, count]) => `${kind} ${count}`)
                .join(", ") || "none",
              String(p.simulated),
            ])}
          />
          <p className="text-sm leading-6">
            A first-choice provider failed {reliability.data.first_choice_failed} time(s); a
            fallback recovered {reliability.data.recovered_by_fallback} of those. Counted from{" "}
            {reliability.data.operations} stored operation(s).
          </p>
        </>
      )}
    </Panel>
  );
}

async function Activity() {
  await connection();
  const answer = await api<{ operations: Operation[] }>("/v1/operations?limit=15");
  if (!answer.ok) return <Notice>{answer.error}</Notice>;
  return (
    <Panel title="Recent calls, newest first (recorded)">
      {!answer.data.operations.length && (
        <p className="text-sm text-muted-foreground">No calls are recorded yet.</p>
      )}
      <ul className="divide-y divide-border">
        {answer.data.operations.map((operation, index) => (
          <li key={operation.id} className="py-2 first:pt-0 last:pb-0">
            <details open={index < 3}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 rounded-md py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
                <Badge tone={operation.actor === "mcp-agent" ? "external" : "plain"}>
                  {operation.actor}
                </Badge>
                <strong>{operation.kind}</strong>
                <span className="min-w-0 flex-1 basis-40 truncate text-muted-foreground">
                  {String(
                    operation.request.url ??
                      operation.request.query ??
                      operation.request.question ??
                      "",
                  )}
                </span>
                <span className="ml-auto font-mono text-[13px] text-muted-foreground tabular-nums">
                  {operation.at.slice(11, 19)} UTC · {operation.outcome} · {operation.duration_ms} ms
                </span>
              </summary>
              <div className="pt-2">
                <Route steps={operation.steps} />
                {!operation.steps.length && (
                  <p className="text-[13px] text-muted-foreground">No steps were recorded.</p>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const loading = (
  <p
    role="status"
    className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground"
  >
    Loading…
  </p>
);

function Heading({ children, note }: { children: string; note: string }) {
  return (
    <div className="pt-4">
      <h2 className="text-xl font-semibold tracking-tight">{children}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{note}</p>
    </div>
  );
}

export default function ReliabilityPage() {
  return (
    <>
      <SiteHeader current="/reliability" />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Reliability and benchmark</h1>
        <Heading note="Saved results of past runs. They do not change as you use the app.">
          Recorded measurements
        </Heading>
        <Suspense fallback={loading}>
          <Benchmarks />
        </Suspense>
        <Heading note="What this install has really called, from its own stored operations.">
          Live execution on this install
        </Heading>
        <Suspense fallback={loading}>
          <Providers />
        </Suspense>
        <Suspense fallback={loading}>
          <Activity />
        </Suspense>
      </main>
    </>
  );
}
