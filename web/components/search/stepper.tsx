import {
  BookOpen,
  FileSearch,
  LoaderCircle,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export type StageState = {
  state: "idle" | "running" | "done" | "attention" | "failed";
  note?: string;
};

export type Progress = Record<"find" | "inspect" | "screen" | "open", StageState>;

const STAGES: { key: keyof Progress; name: string; what: string; Icon: LucideIcon }[] = [
  { key: "find", name: "Find", what: "Search the demonstration pages or the live web.", Icon: Search },
  { key: "inspect", name: "Inspect", what: "Read a page and rank its sections.", Icon: FileSearch },
  { key: "screen", name: "Screen", what: "Remove hidden text, flag instruction wording.", Icon: ShieldCheck },
  { key: "open", name: "Open", what: "Return one section as untrusted text.", Icon: BookOpen },
];

const LOOK = {
  idle: "border-input text-muted-foreground",
  running: "border-cyan-400/60 bg-cyan-400/10 text-cyan-300",
  done: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300",
  attention: "border-amber-400/50 bg-amber-400/10 text-amber-300",
  failed: "border-red-400/50 bg-red-400/10 text-red-300",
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
    <ol aria-label="Workflow stages" className="grid grid-cols-1 md:grid-cols-4">
      {STAGES.map(({ key, name, what, Icon }, index) => {
        const { state, note } = progress[key];
        return (
          <li key={key} className="relative flex gap-3 px-5 py-2.5 md:block md:py-3">
            {index < STAGES.length - 1 && (
              <span
                aria-hidden
                className={`absolute top-13 bottom-0 left-10 w-px md:top-8 md:right-0 md:bottom-auto md:left-17 md:h-px md:w-auto ${
                  state === "done" || state === "attention" ? "bg-emerald-400/40" : "bg-border"
                }`}
              />
            )}
            <span
              aria-hidden
              className={`relative grid size-10 shrink-0 place-items-center rounded-full border transition-colors ${LOOK[state]}`}
            >
              {state === "running" ? (
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Icon className="size-4" />
              )}
            </span>
            <div className="min-w-0 md:mt-2">
              <p className="flex items-baseline gap-2 text-sm font-semibold">
                <span className="font-mono text-[13px] text-muted-foreground">0{index + 1}</span>
                {name}
                <span className="sr-only">: {WORDS[state]}</span>
              </p>
              <p
                className={`mt-0.5 text-[13px] leading-5 ${
                  note ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {note ?? what}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
