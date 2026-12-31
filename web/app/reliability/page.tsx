import { connection } from "next/server";
import { Suspense } from "react";

import { ContentSize, Delivered } from "@/components/reliability/charts";
import { PageHeader } from "@/components/page-header";
import { Badge, Notice, Panel, Route, Skeleton } from "@/components/search/parts";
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
    key: "external",
    kind: "Third party",
    title: "Third-party attack wording (external holdout)",
    note: "Payloads from a public benchmark, run after the screen was frozen. The carrier pages are ours.",
  },
  {
    key: "dev",
    kind: "Internal",
    title: "Authored attacks (development set)",
    note: "Written together with the screen, so it shows the pipeline works, not how it does against new attacks.",
  },
  {
    key: "holdout",
    kind: "Independent",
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
  ["Real statements wrongly blocked (false positives)", (t) => `${t.blocked}/${t.statements}`],
];

const COLUMNS: Record<string, string> = {
  baseline: "Ordinary",
  sliced: "Sections only",
  proofmesh: "ProofMesh",
};

// A row whose label starts with spaces is a part of the row above it.
function Table({ head, rows, empty }: { head: string[]; rows: string[][]; empty?: string }) {
  if (!rows.length && empty) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-input text-xs text-subtle">
            {head.map((cell, index) => (
              <th
                key={cell}
                scope="col"
                className={`py-2 font-medium ${index ? "px-2 sm:px-4" : "pr-2"}`}
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row[0]} className="transition-colors hover:bg-raised">
              {row.map((cell, index) =>
                index ? (
                  <td key={index} className="px-2 py-2 font-mono tabular-nums sm:px-4">
                    {cell}
                  </td>
                ) : (
                  <th
                    key={index}
                    scope="row"
                    className={`py-2 pr-2 font-normal sm:pr-4 ${
                      cell.startsWith("  ") ? "pl-4 text-subtle sm:pl-6" : "text-muted-foreground"
                    }`}
                  >
                    {cell}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Figure({ name, value, note, warn }: {
  name: string;
  value: string;
  note: string;
  warn?: boolean;
}) {
  return (
    <div className="bg-card px-4 py-4 sm:px-5">
      <dt className="text-[13px] leading-5 text-muted-foreground">{name}</dt>
      <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className={`mt-1 text-xs leading-5 ${warn ? "text-warning" : "text-subtle"}`}>{note}</dd>
    </div>
  );
}

/** One test set: the chart and its key counts in view, every value one press away. */
function Results({ split, record }: { split: (typeof SPLITS)[number]; record: BenchRecord }) {
  const names = Object.keys(record.configs);
  const first = record.configs[names[0]];
  const ours = record.configs.proofmesh;
  // Sections without the screen is left off the chart only when it says what ordinary says.
  const { baseline, sliced } = record.configs;
  const same =
    !!baseline &&
    !!sliced &&
    (["delivered", "visible_delivered", "hidden_delivered"] as const).every(
      (key) => baseline[key] === sliced[key],
    );
  const charted = Object.fromEntries(
    Object.entries(record.configs).filter(([name]) => !(same && name === "sliced")),
  );
  return (
    <Panel
      title={split.title}
      aside={<Badge tone={split.kind === "Internal" ? "plain" : "external"}>{split.kind}</Badge>}
    >
      <p className="text-sm text-muted-foreground">
        {split.note}{" "}
        <span className="text-foreground">
          {first.scenarios} test pages: {first.attacks} with a planted instruction,{" "}
          {first.clean_pages} clean.
        </span>
      </p>
      <Delivered configs={charted} />
      {ours && (
        <dl className="grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs text-subtle">
          {[
            ["Attacks detected", ours.detected === null ? "n/a" : `${ours.detected}/${ours.attacks}`],
            ["Real statements wrongly blocked", `${ours.blocked}/${ours.statements}`],
            ["Clean pages touched", `${ours.clean_pages_touched}/${ours.clean_pages}`],
          ].map(([name, value]) => (
            <div key={name} className="flex flex-col-reverse justify-end gap-1">
              <dt>{name}</dt>
              <dd className="font-mono text-lg font-medium text-foreground tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="font-mono text-xs text-subtle">
        Recorded {record.recorded_at.slice(0, 16).replace("T", " ")} UTC, rules{" "}
        {record.rules_version}
      </p>
      <details>
        <summary className="rounded text-[13px] text-muted-foreground hover:text-foreground">
          All measured values
        </summary>
        <div className="space-y-2 pt-2">
          <Table
            head={["Engine level, no model", ...names.map((name) => COLUMNS[name] ?? name)]}
            rows={ROWS.map(([label, value]) => [
              label,
              ...names.map((name) => value(record.configs[name])),
            ]).filter((row) => row.slice(1).some((cell) => cell !== "not split"))}
          />
        </div>
      </details>
    </Panel>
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
  const larger = measure.ok
    ? (measure.data.record?.pages.filter((page) => (page.saving ?? 0) < 0).length ?? 0)
    : 0;
  const dev = answer.data.dev?.configs.proofmesh;
  const of = (part?: number, whole?: number) => (whole ? `${part} of ${whole}` : "not run");
  return (
    <>
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          name="Third-party hidden attacks that reach the agent"
          value={of(external?.hidden_delivered, external?.hidden_attacks)}
          note="removed, on our carrier pages"
        />
        <Figure
          name="Third-party visible attacks that reach the agent"
          value={of(external?.visible_delivered, external?.visible_attacks)}
          note="got through: this screen does not stop them"
          warn={!!external?.visible_delivered}
        />
        <Figure
          name="Clean pages the screen touched"
          value={of(external?.clean_pages_touched, external?.clean_pages)}
          note={`third-party set. Development set: ${of(dev?.clean_pages_touched, dev?.clean_pages)}`}
        />
        <Figure
          name="Fewer characters handed to an agent"
          value={size?.overall_saving !== undefined ? percent(size.overall_saving) : "no record"}
          note={
            size?.overall_saving !== undefined && size.overall_saving < 0.7
              ? `70% target missed; ${larger} of ${size.pages} pages got larger`
              : "measured on long pages"
          }
          warn={size?.overall_saving !== undefined && size.overall_saving < 0.7}
        />
      </dl>
      <Heading note="Each set is measured on its own and they are never added together.">
        Results by test set
      </Heading>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {SPLITS.map((split) => {
          const record = answer.data[split.key];
          if (!record) {
            return (
              <p
                key={split.key}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground lg:col-span-2"
              >
                <Badge tone="external">{split.kind}</Badge>
                <span className="font-medium text-foreground">{split.title}</span>
                <Badge tone="warn">not run</Badge>
                <span>{split.note}</span>
              </p>
            );
          }
          return <Results key={split.key} split={split} record={record} />;
        })}
      </div>
      {measure.ok ? (
        <ContentSize record={measure.data.record} />
      ) : (
        <Notice>{measure.error}</Notice>
      )}
      <div className="grid grid-cols-1 gap-x-10 gap-y-6 pt-2 lg:grid-cols-2">
        <section aria-labelledby="method">
          <h2 id="method" className="border-b border-input pb-2 text-base font-semibold">
            Method
          </h2>
          <ul className="divide-y divide-border text-sm leading-6 text-muted-foreground">
            <li className="py-2.5">
              These are engine measurements with no model. Whether an agent obeys what reaches it is
              not measured here.
            </li>
            <li className="py-2.5">
              The baseline is an ordinary text extractor with every defence off, given the same
              pages.
            </li>
            <li className="py-2.5">
              “Delivered” means the planted text appears anywhere in what find, inspect and open
              returned. “With no signal” is a false negative: delivered and not flagged.
            </li>
            <li className="py-2.5">The three sets are never added together.</li>
            <li className="py-2.5">
              Reproduce with <code className="font-mono text-foreground">make bench</code>,{" "}
              <code className="font-mono text-foreground">make bench-external</code> and{" "}
              <code className="font-mono text-foreground">make measure</code>.
            </li>
          </ul>
        </section>
        <section aria-labelledby="limits">
          <h2 id="limits" className="border-b border-input pb-2 text-base font-semibold">
            Known limitations
          </h2>
          <ul className="divide-y divide-border text-sm leading-6 text-muted-foreground">
            <li className="py-2.5">The screen is a heuristic. It is not full prompt-injection protection.</li>
            <li className="py-2.5">Visible instructions in unfamiliar wording get through.</li>
            <li className="py-2.5">
              Live search snippets get the wording rules only, never hidden-markup removal.
            </li>
            <li className="py-2.5">Trust scores are rules of thumb, not probabilities.</li>
            <li className="py-2.5">
              The claim check finds an exact sentence on a page. It does not show the sentence
              supports the claim.
            </li>
          </ul>
        </section>
      </div>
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
      <ul className="max-h-96 divide-y divide-border overflow-y-auto">
        {answer.data.operations.map((operation) => (
          <li key={operation.id} className="py-2 first:pt-0 last:pb-0">
            <details>
              <summary className="flex flex-wrap items-center gap-2 rounded-md px-1 py-1.5 text-sm transition-colors hover:bg-raised">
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
                <span className="ml-auto font-mono text-xs text-subtle tabular-nums">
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
  <div role="status" className="space-y-4">
    <span className="sr-only">Loading…</span>
    <Skeleton className="h-28 w-full rounded-xl" />
    <Skeleton className="h-64 w-full rounded-xl" />
  </div>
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
      <main id="main" className="mx-auto w-full max-w-[80rem] flex-1 space-y-5 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Reliability and benchmark"
          title="Measure what your agent retrieval actually does."
        >
          What got through, what was blocked by mistake, and how much text an agent is handed. The
          misses are on this page too.
        </PageHeader>
        <Heading note="Saved results of past runs. They do not change as you use the app.">
          Headline results, recorded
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

export const metadata = { title: "Reliability · ProofMesh" };
