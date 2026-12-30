import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Badge, Notice, Panel, Route } from "@/components/search/parts";
import { api } from "@/lib/api";
import type { BenchRecord, BenchTotals, Operation, Reliability, Services } from "@/lib/types";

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

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            {head.map((cell) => (
              <th key={cell} className="py-1.5 pr-4 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-border/50">
              {row.map((cell, index) => (
                <td
                  key={index}
                  className={`py-1.5 pr-4 whitespace-pre ${index ? "font-mono" : ""}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Benchmarks() {
  await connection();
  const answer = await api<Record<string, BenchRecord | null>>("/v1/benchmark");
  if (!answer.ok) return <Notice>{answer.error}</Notice>;
  return SPLITS.map((split) => {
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
        <p className="text-xs text-muted-foreground">{split.note}</p>
        {record && (
          <Table
            head={["Engine level, no model", ...names]}
            rows={ROWS.map(([label, value]) => [
              label,
              ...names.map((name) => value(record.configs[name])),
            ]).filter((row) => row.slice(1).some((cell) => cell !== "not split"))}
          />
        )}
      </Panel>
    );
  });
}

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
          <p className="text-sm">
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
      {answer.data.operations.map((operation) => (
        <div key={operation.id} className="space-y-1.5 border-b border-border/50 pb-3">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={operation.actor === "mcp-agent" ? "good" : "plain"}>
              {operation.actor}
            </Badge>
            <strong>{operation.kind}</strong>
            <span className="min-w-0 truncate text-muted-foreground">
              {String(operation.request.url ?? operation.request.query ?? operation.request.question ?? "")}
            </span>
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              {operation.at.slice(11, 19)} UTC · {operation.outcome} · {operation.duration_ms} ms
            </span>
          </p>
          <Route steps={operation.steps} />
        </div>
      ))}
    </Panel>
  );
}

const loading = <p className="text-sm text-muted-foreground">Loading…</p>;

export default function ReliabilityPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Reliability and benchmark</h1>
        <Link href="/" className="text-sm underline-offset-4 hover:underline">
          Back to search
        </Link>
      </header>
      <Suspense fallback={loading}>
        <Benchmarks />
      </Suspense>
      <Suspense fallback={loading}>
        <Providers />
      </Suspense>
      <Suspense fallback={loading}>
        <Activity />
      </Suspense>
    </main>
  );
}
