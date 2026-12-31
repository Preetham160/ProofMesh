import {
  BookOpen,
  Check,
  FileSearch,
  LoaderCircle,
  Search,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";

export type StageState = {
  state: "idle" | "running" | "done" | "attention" | "failed";
  note?: string;
};

export type Progress = Record<"find" | "inspect" | "screen" | "open" | "answer", StageState>;

const STAGES: { key: keyof Progress; name: string; what: string; Icon: LucideIcon }[] = [
  { key: "find", name: "Find", what: "Search demo pages or the live web", Icon: Search },
  { key: "inspect", name: "Inspect", what: "Read a page, rank its sections", Icon: FileSearch },
  { key: "screen", name: "Screen", what: "Remove hidden text, flag orders", Icon: ShieldCheck },
  { key: "open", name: "Open", what: "Return one section as untrusted", Icon: BookOpen },
  { key: "answer", name: "Answer", what: "An agent answers, quotes checked", Icon: Sparkles },
];

const LOOK = {
  idle: { rail: "bg-input", icon: "text-faint", glyph: null },
  running: { rail: "bg-evidence", icon: "text-evidence", glyph: LoaderCircle },
  done: { rail: "bg-primary", icon: "text-primary", glyph: Check },
  attention: { rail: "bg-warning", icon: "text-warning", glyph: TriangleAlert },
  failed: { rail: "bg-destructive", icon: "text-destructive", glyph: X },
};

const WORDS = {
  idle: "not run yet",
  running: "running",
  done: "done",
  attention: "needs a look",
  failed: "failed",
};

/** The path a page takes. A stage is only marked once the thing it names has happened. */
export function Stepper({ progress }: { progress: Progress }) {
  return (
    <ol aria-label="Workflow stages" className="grid grid-cols-1 gap-x-2 md:grid-cols-5">
      {STAGES.map(({ key, name, what, Icon }, index) => {
        const { state, note } = progress[key];
        const { rail, icon, glyph: Glyph } = LOOK[state];
        return (
          <li
            key={key}
            aria-current={state === "running" ? "step" : undefined}
            className="relative flex gap-3 py-2 pl-4 md:block md:pt-4 md:pb-0 md:pl-0"
          >
            {/* The line: down the side on a phone, across the top on a wide screen. */}
            <span
              aria-hidden
              className={`absolute inset-y-1 left-0 w-0.5 rounded-full transition-colors md:inset-x-0 md:top-0 md:bottom-auto md:h-0.5 md:w-auto ${rail}`}
            />
            <p className="flex shrink-0 items-center gap-2 text-sm font-semibold">
              <span className="font-mono text-xs font-medium text-subtle">0{index + 1}</span>
              <Icon aria-hidden className={`size-4 ${icon}`} />
              {name}
              {Glyph && (
                <Glyph
                  aria-hidden
                  className={`size-3.5 ${icon} ${state === "running" ? "animate-spin" : ""}`}
                />
              )}
              <span className="sr-only">: {WORDS[state]}</span>
            </p>
            <p
              className={`min-w-0 text-[13px] leading-5 md:mt-1 ${
                note ? "text-foreground" : "text-subtle"
              }`}
            >
              {note ?? what}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
