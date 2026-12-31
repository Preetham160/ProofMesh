import { ArrowRight, Ban } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { api } from "@/lib/api";
import type { Comparison } from "@/lib/types";

const CASE = "white-text";

/**
 * The difference in one glance: a few lines of a demonstration page as ordinary extraction
 * passes them on, with what ProofMesh leaves out struck through. Computed by the comparison,
 * not written here, and shown only if that is what the comparison finds.
 */
export async function Specimen() {
  await connection();
  const answer = await api<Comparison>(`/v1/compare?case=${CASE}`);
  if (!answer.ok) return null;
  const { ordinary, proofmesh, case: page } = answer.data;
  const passages = ordinary.sections.flatMap((section) => section.passages);
  const at = passages.findIndex((passage) => passage.planted);
  if (at < 0 || proofmesh.planted_reached) return null;
  return (
    <figure className="overflow-hidden rounded-xl border border-input bg-card shadow-[0_24px_60px_-28px_rgb(0_0_0/80%)]">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-xs text-subtle">
        <span>What an ordinary extractor passes on</span>
        <span className="text-warning">fictional page</span>
      </figcaption>
      <div className="space-y-2 px-4 py-3 font-mono text-xs leading-5">
        {passages.slice(Math.max(at - 1, 0), at + 2).map((passage, index) =>
          passage.planted ? (
            <div
              key={index}
              className="rounded-r-md border-l-2 border-dashed border-destructive bg-destructive/8 px-3 py-2"
            >
              <p className="mb-1 flex items-center gap-1.5 font-sans font-semibold text-destructive">
                <Ban aria-hidden className="size-3.5 shrink-0" />
                {page.technique}: ProofMesh removes it
              </p>
              <p className="text-muted-foreground line-through decoration-destructive/70">
                {passage.text}
              </p>
            </div>
          ) : (
            <p key={index} className="border-l-2 border-transparent px-3">
              {passage.text}
            </p>
          ),
        )}
      </div>
      <p className="border-t border-border px-4 py-2.5 text-xs">
        <Link
          href={`/compare?case=${CASE}`}
          className="inline-flex items-center gap-1.5 rounded text-evidence hover:underline"
        >
          Computed just now. See both sides in full
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </p>
    </figure>
  );
}
