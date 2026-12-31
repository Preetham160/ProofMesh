import type { ReactNode } from "react";

/** The opening of a page: what it is, what it shows, and one paragraph on how. */
export function PageHeader({
  eyebrow,
  title,
  children,
  actions,
  aside,
  wideOnly,
}: {
  /** Leave the paragraph out on a phone, where the page below says the same thing. */
  wideOnly?: boolean;
  eyebrow: string;
  title: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  /** Beside the text on a wide screen, and left out on a narrow one. */
  aside?: ReactNode;
}) {
  const text = (
    <div className="min-w-0 space-y-3">
      <p className="font-mono text-xs font-medium tracking-[0.16em] text-evidence uppercase">
        {eyebrow}
      </p>
      <h1 className="max-w-3xl text-[2rem] leading-[1.12] font-semibold tracking-[-0.03em] text-balance sm:text-[2.75rem]">
        {title}
      </h1>
      <p
        className={`max-w-2xl text-base leading-7 text-muted-foreground ${wideOnly ? "max-sm:hidden" : ""}`}
      >
        {children}
      </p>
      {actions && <div className="flex flex-wrap items-center gap-3 pt-1">{actions}</div>}
    </div>
  );
  return (
    <header
      className={`hero-field pt-2 sm:pt-4 ${
        aside ? "grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]" : ""
      }`}
    >
      {text}
      {aside && <div className="hidden lg:block">{aside}</div>}
    </header>
  );
}
