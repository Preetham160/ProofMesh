/** A mesh drawn as a shield: nodes, the links between them, and one node that has been checked. */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={className}>
      <path
        d="M16 3 27 7.5V17L16 29 5 17V7.5Z"
        className="stroke-foreground"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M5 7.5 16 15 27 7.5M16 15 5 17M16 15l11 2M16 15v14" className="stroke-faint" />
      {[
        [16, 3],
        [5, 7.5],
        [27, 7.5],
        [5, 17],
        [27, 17],
        [16, 29],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" className="fill-foreground" />
      ))}
      <circle cx="16" cy="15" r="5" className="fill-primary" />
      <path
        d="m13.6 15.1 1.7 1.7 3.2-3.4"
        className="stroke-primary-foreground"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
