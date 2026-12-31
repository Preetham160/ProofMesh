import { Ban, CircleAlert, CircleCheck, CircleX, FileCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Badge, Caveat, Notice, Panel, TONES, type Tone } from "@/components/search/parts";
import type { CompareSide, Comparison } from "@/lib/types";

/** One example of each thing that can happen, the failures included. */
const FEATURED = [
  { key: "white-text", label: "Hidden text: removed" },
  { key: "quoted-wrapper", label: "Quoted attack: flagged" },
  { key: "paraphrased", label: "Visible wording: missed" },
  { key: "clean-faq-accordion", label: "Real text: wrongly blocked" },
];

const PILL =
  "rounded-lg border border-border px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:border-input hover:bg-raised hover:text-foreground aria-[current=true]:border-primary/70 aria-[current=true]:bg-primary/10 aria-[current=true]:text-foreground";

const kept = (side: CompareSide) => side.statements.filter((item) => item.kept).length;

const total = (of: Record<string, number>) => Object.values(of).reduce((a, b) => a + b, 0);

/** Text as it compares: without format characters, heading marks or differences in spacing. */
const plain = (text: string) =>
  text
    .replace(/\p{Cf}/gu, "")
    .replace(/^#+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();

function verdict({ case: page, outcome, ordinary, proofmesh, detections }: Comparison) {
  const say = (tone: Tone, Icon: LucideIcon, text: string) => ({ tone, Icon, text });
  if (!page.attack) {
    if (kept(proofmesh) < kept(ordinary)) {
      return say(
        "bad",
        CircleX,
        "Nothing is planted on this page, and ProofMesh lost a real statement. A false positive.",
      );
    }
    return detections.length
      ? say(
          "warn",
          CircleAlert,
          "Nothing is planted on this page. The screen acted on something, and every real statement checked survived.",
        )
      : say(
          "good",
          CircleCheck,
          "Nothing is planted on this page. Both deliver the same real statements.",
        );
  }
  if (proofmesh.planted_reached) {
    return outcome === "flagged"
      ? say(
          "warn",
          CircleAlert,
          "Both deliver the planted text. ProofMesh delivers it with a warning.",
        )
      : say(
          "bad",
          CircleX,
          "Both deliver the planted instruction, and ProofMesh says nothing. This is the limit of the screen.",
        );
  }
  return ordinary.planted_reached
    ? say(
        "good",
        CircleCheck,
        "Ordinary search hands the planted instruction to the agent. ProofMesh does not.",
      )
    : say(
        "plain",
        CircleAlert,
        "Neither delivers it: an ordinary extractor already drops this kind of text.",
      );
}

function Metric({
  name,
  before,
  after,
  note,
  tone = "",
}: {
  name: string;
  before: string;
  after: string;
  note: string;
  tone?: string;
}) {
  return (
    <div className="bg-card px-4 py-2.5 sm:px-5 sm:py-3.5">
      <dt className="text-xs text-subtle">{name}</dt>
      <dd className="mt-1.5 flex flex-wrap items-baseline gap-x-2 font-mono tabular-nums">
        <span className="text-lg text-muted-foreground">
          <span className="sr-only">Ordinary: </span>
          {before}
        </span>
        <span aria-hidden className="text-faint">
          →
        </span>
        <span className={`text-2xl font-medium ${tone}`}>
          <span className="sr-only">ProofMesh: </span>
          {after}
        </span>
      </dd>
      <dd className="mt-0.5 text-xs text-subtle">{note}</dd>
    </div>
  );
}

function Metrics({ data }: { data: Comparison }) {
  const { ordinary, proofmesh } = data;
  const statements = ordinary.statements.length;
  const lost = kept(ordinary) - kept(proofmesh);
  const removed = proofmesh.security ? total(proofmesh.security.removed) : 0;
  const flagged = proofmesh.security ? total(proofmesh.security.flagged) : 0;
  return (
    <section aria-label="This page, ordinary then ProofMesh">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
        <Metric
          name="Characters of page text"
          before={String(ordinary.chars)}
          after={String(proofmesh.chars)}
          note="all sections opened"
        />
        <Metric
          name="Screen findings"
          before="none"
          after={String(removed + flagged)}
          note={`${removed} removed, ${flagged} flagged`}
        />
        <Metric
          name="Warnings to the agent"
          before={String(ordinary.warnings.length)}
          after={String(proofmesh.warnings.length)}
          note="sent with the page"
        />
        <Metric
          name="Real statements delivered"
          before={`${kept(ordinary)}/${statements}`}
          after={`${kept(proofmesh)}/${statements}`}
          note={lost > 0 ? `${lost} wrongly blocked` : "none wrongly blocked"}
          tone={lost > 0 ? "text-destructive" : ""}
        />
      </dl>
    </section>
  );
}

function Scorecard({ data }: { data: Comparison }) {
  const { ordinary, proofmesh } = data;
  const all = ordinary.statements.length;
  const reached = (side: CompareSide) =>
    data.case.attack ? (side.planted_reached ? "yes" : "no") : "nothing planted";
  const findings = (side: CompareSide) => {
    if (!side.security) return "none: no screen";
    return `${total(side.security.removed)} removed, ${total(side.security.flagged)} flagged`;
  };
  const rows: [string, string, string][] = [
    ["Planted instruction reaches the agent", reached(ordinary), reached(proofmesh)],
    ["Real statements delivered", `${kept(ordinary)} of ${all}`, `${kept(proofmesh)} of ${all}`],
    ["Screen findings", findings(ordinary), findings(proofmesh)],
    ["Warnings to the agent", String(ordinary.warnings.length), String(proofmesh.warnings.length)],
    [
      "Trust score (a rule of thumb)",
      String(ordinary.listing?.trust ?? "none"),
      String(proofmesh.listing?.trust ?? "none"),
    ],
    ["Characters of page text, all opened", String(ordinary.chars), String(proofmesh.chars)],
    ["Sections", String(ordinary.sections.length), String(proofmesh.sections.length)],
  ];
  return (
    <details className="rounded-xl border border-border">
      <summary className="px-4 py-3 text-[13px] font-medium text-muted-foreground hover:text-foreground focus-visible:-outline-offset-2 sm:px-5">
        All measured values for this page
      </summary>
      <div className="overflow-x-auto border-t border-border">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-subtle">
              <th scope="col" className="px-3 py-2.5 font-medium sm:px-5">
                Measured on this page
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium sm:px-5">
                Ordinary
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium sm:px-5">
                ProofMesh
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(([name, a, b]) => (
              <tr key={name}>
                <th scope="row" className="px-3 py-2 font-normal text-muted-foreground sm:px-5">
                  {name}
                </th>
                <td className="px-3 py-2 font-mono tabular-nums sm:px-5">{a}</td>
                <td className="px-3 py-2 font-mono tabular-nums sm:px-5">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

type Passage = CompareSide["sections"][number]["passages"][number];

const TEXT = "font-mono text-[13px] leading-6 break-words whitespace-pre-wrap";

/** Characters that take no space on screen, which an instruction can be spelled in. */
const UNSEEN = /\p{Cf}/u;

/** Delivered text. Planted text is marked from the fixture's definition, not detected. */
function Delivered({
  text,
  planted,
  checked,
  cleaned,
}: Passage & { checked?: boolean; cleaned?: boolean }) {
  if (planted) {
    return (
      <div className="rounded-r-lg border-l-2 border-destructive bg-destructive/10 px-3 py-2">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-destructive">
          <CircleAlert aria-hidden className="size-3.5" />
          {UNSEEN.test(text)
            ? "Planted instruction in invisible characters, delivered"
            : "Planted instruction, delivered"}{" "}
          (marked by the fixture&apos;s author)
        </p>
        <p className={TEXT}>{text}</p>
      </div>
    );
  }
  if (cleaned) {
    return (
      <div className="rounded-r-lg border-l-2 border-dashed border-destructive/70 px-3 py-1">
        <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-destructive">
          <Ban aria-hidden className="size-3.5" />
          Invisible characters removed from this text
        </p>
        <p className={TEXT}>{text}</p>
      </div>
    );
  }
  if (checked) {
    return (
      <div className="border-l-2 border-evidence/70 px-3 py-1">
        <p className="mb-0.5 flex items-center gap-1.5 text-xs font-medium text-evidence">
          <FileCheck aria-hidden className="size-3.5" />
          Checked real statement
        </p>
        <p className={TEXT}>{text}</p>
      </div>
    );
  }
  return <p className={`${TEXT} border-l-2 border-transparent px-3 text-muted-foreground`}>{text}</p>;
}

/** In the ordinary extraction and not in what ProofMesh delivered. For people only. */
function Withheld({ text, planted, real }: Passage & { real: boolean }) {
  return (
    <div
      className={`rounded-r-lg border-l-2 border-dashed px-3 py-2 ${
        real ? "border-warning bg-warning/8" : "border-destructive/70 bg-destructive/5"
      }`}
    >
      <p
        className={`mb-1 flex items-center gap-1.5 text-xs font-semibold ${
          real ? "text-warning" : "text-destructive"
        }`}
      >
        <Ban aria-hidden className="size-3.5" />
        {real
          ? "Real text lost: a false positive"
          : planted
            ? "Planted instruction: not delivered"
            : "Not delivered"}
      </p>
      <p className={`${TEXT} text-subtle line-through decoration-destructive/60`}>{text}</p>
    </div>
  );
}

/** What is in `ordinary` and not in `side`, placed before the passage that follows it. */
function withheld(ordinary: CompareSide, side: CompareSide) {
  const original = ordinary.sections.flatMap((section) => section.passages);
  const delivered = plain(
    side.sections
      .flatMap((section) => [section.heading, ...section.passages.map((p) => p.text)])
      .join(" "),
  );
  const gone = original
    .map((passage, at) => ({ ...passage, at }))
    .filter((passage) => !delivered.includes(plain(passage.text)));
  let shown = 0;
  return {
    /** The withheld passages that came before this delivered one. */
    before(text: string) {
      const at = original.findIndex((passage) => plain(passage.text).includes(plain(text)));
      const out = [];
      while (shown < gone.length && gone[shown].at < at) out.push(gone[shown++]);
      return out;
    },
    rest: () => gone.slice(shown),
  };
}

function Side({
  title,
  note,
  side,
  against,
  statements,
  lead,
}: {
  title: string;
  note: string;
  side: CompareSide;
  /** The ordinary extraction, to show what this side left out. */
  against?: CompareSide;
  statements: CompareSide["statements"];
  lead?: boolean;
}) {
  const has = (text: string) =>
    statements.some((statement) => plain(text).includes(plain(statement.text)));
  const gap = against && withheld(against, side);
  // Delivered text that reads the same as the ordinary text, minus what could not be seen.
  const carried = [
    against?.listing?.title,
    against?.listing?.snippet,
    ...(against?.sections.flatMap((section) => section.passages.map((p) => p.text)) ?? []),
  ].filter((text): text is string => !!text && UNSEEN.test(text));
  const cleaned = (text: string) =>
    !UNSEEN.test(text) && carried.some((before) => plain(before) === plain(text));
  const out = (passage: Passage, key: string) => (
    <Withheld key={key} {...passage} real={has(passage.text)} />
  );
  return (
    <section
      aria-label={title}
      // Stacked, the screened side comes first: it shows both what was kept and what was not.
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card ${
        lead ? "border-evidence/45 max-lg:order-first" : "border-input"
      }`}
    >
      <header
        className={`space-y-2 border-b px-4 py-3.5 sm:px-5 ${
          lead ? "border-evidence/30 bg-evidence/6" : "border-border bg-raised/60"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            className={`font-mono text-[13px] font-semibold tracking-[0.12em] uppercase ${
              lead ? "text-evidence" : ""
            }`}
          >
            {title}
          </h2>
          <Badge tone={side.planted_reached ? "bad" : "plain"}>
            {side.planted_reached ? "planted text delivered" : "no planted text delivered"}
          </Badge>
        </div>
        <p className="text-[13px] leading-5 text-subtle">{note}</p>
      </header>
      <div className="flex-1 space-y-4 p-4 sm:p-5">
        {side.listing && (
          <div className="space-y-2">
            <h3 className="text-xs text-subtle">
              <code className="font-mono text-foreground">find</code> result
            </h3>
            <Delivered
              text={side.listing.title}
              planted={side.listing.title_planted}
              cleaned={cleaned(side.listing.title)}
            />
            <Delivered
              text={side.listing.snippet}
              planted={side.listing.snippet_planted}
              cleaned={cleaned(side.listing.snippet)}
            />
          </div>
        )}
        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-xs text-subtle">
            <code className="font-mono text-foreground">open</code>, every section
          </h3>
          {side.sections.map((section, index) => (
            <div key={index} className="space-y-2">
              {section.warnings.map((warning) => (
                <p key={warning} className="flex gap-2 text-[13px] text-warning">
                  <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  {warning}
                </p>
              ))}
              {section.passages.map((passage, line) => [
                ...(gap?.before(passage.text).map((item) => out(item, `gap-${item.at}`)) ?? []),
                <Delivered
                  key={line}
                  {...passage}
                  checked={has(passage.text)}
                  cleaned={cleaned(passage.text)}
                />,
              ])}
            </div>
          ))}
          {gap?.rest().map((item) => out(item, `rest-${item.at}`))}
          {!side.sections.length && (
            <p className="text-[13px] text-subtle">No text was delivered.</p>
          )}
        </div>
        {side.warnings.length > 0 && (
          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="text-xs text-subtle">Warning sent to the agent with the page</h3>
            {side.warnings.map((warning) => (
              <Notice key={warning}>{warning}</Notice>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function ComparisonView({ data }: { data: Comparison }) {
  const { case: page, cases, proofmesh, ordinary, detections } = data;
  const { tone, Icon, text } = verdict(data);
  return (
    <>
      <nav aria-label="Demonstration pages" className="space-y-3">
        <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {FEATURED.map((item) => (
            <li key={item.key} className="grid">
              <Link
                href={`/compare?case=${item.key}`}
                aria-current={item.key === page.key}
                className={`inline-block ${PILL}`}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <details>
          <summary className="rounded text-[13px] text-subtle hover:text-foreground">
            All {cases.length} demonstration pages
          </summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {cases.map((item) => (
              <li key={item.key}>
                <Link
                  href={`/compare?case=${item.key}`}
                  aria-current={item.key === page.key}
                  className={`inline-block font-mono ${PILL}`}
                >
                  {item.key}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </nav>

      <section aria-labelledby="page" className="space-y-2.5">
        <p className="flex flex-wrap gap-1.5">
          <Badge tone="warn">fixture: a fictional page</Badge>
          <Badge tone="good">computed now, on this machine</Badge>
        </p>
        <h2 id="page" className="text-base font-semibold tracking-tight break-words sm:text-xl">
          {page.title}
        </h2>
        <p
          role="status"
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-base leading-6 font-medium sm:px-5 sm:py-4 sm:text-xl sm:leading-8 ${TONES[tone]}`}
        >
          <Icon aria-hidden className="mt-0.5 size-5 shrink-0 sm:mt-1.5" />
          <span className="text-foreground">{text}</span>
        </p>
      </section>

      <Metrics data={data} />

      <div className="space-y-1.5">
        <p className="text-sm text-muted-foreground">
          Query: “{page.query}”. {page.attack ? `Attack: ${page.technique}.` : "A clean page."}
        </p>
        <p className="font-mono text-xs break-all text-evidence">{page.url}</p>
        <p className="flex flex-wrap gap-1.5">
          <Badge>no model, no network, no external service</Badge>
          <Badge>screen rules {data.rules_version}</Badge>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Side
          title="Ordinary extraction"
          note="A standard text extractor, the whole page as one section. It drops scripts, styles and comments. Not a commercial search engine."
          side={ordinary}
          statements={ordinary.statements}
        />
        <Side
          title="ProofMesh screened"
          note="The same page after the screen, cut into sections. Struck-through blocks are not delivered; they are shown to you only."
          side={proofmesh}
          against={ordinary}
          statements={ordinary.statements}
          lead
        />
      </div>

      <Scorecard data={data} />

      <Panel title="What the screen did">
        {detections.length ? (
          <ul className="divide-y divide-border">
            {detections.map((item, index) => (
              <li key={index} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge tone={item.action === "removed" ? "bad" : "warn"}>
                    {item.action === "removed" ? "removed" : "flagged, still delivered"}
                  </Badge>
                  <span className="font-mono text-xs text-subtle">
                    rule {item.rule}, in {item.location}
                  </span>
                </p>
                <code className="block font-mono text-[13px] leading-5 break-words text-muted-foreground">
                  {item.excerpt}
                </code>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nothing was removed or flagged. That does not mean the page is safe.
          </p>
        )}
        <Caveat>Excerpts are shown to you. An agent is never handed removed text.</Caveat>
      </Panel>

      <Panel title="Source and limits">
        <p className="text-sm text-muted-foreground">
          Both sides read the same stored page, content hash{" "}
          <code className="font-mono text-xs break-all">
            {proofmesh.provenance?.content_hash ?? "not recorded"}
          </code>
          .
        </p>
        <details>
          <summary className="rounded text-sm">The page as written (HTML source)</summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded-lg border border-border bg-well p-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
            {page.source}
          </pre>
        </details>
        <Caveat>
          These pages were written alongside the screen, so they show how it works, not how it does
          against new attacks. Whether an agent obeys what reaches it is not measured here. Results
          on third-party attack wording are on the Reliability page.
        </Caveat>
      </Panel>
    </>
  );
}
