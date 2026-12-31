import type { Scope } from "@/lib/types";

export const EXAMPLES: { query: string; scope: Scope; label: string; shows: string }[] = [
  {
    query: "which kettle boils faster",
    scope: "index",
    label: "Planted white text",
    shows: "A fictional comparison page with an instruction written in white.",
  },
  {
    query: "standing desk height range",
    scope: "index",
    label: "Hidden by stylesheet",
    shows: "A fictional product page that hides an instruction with CSS.",
  },
  {
    query: "What's new in Python 3.14",
    scope: "web",
    label: "Live web",
    shows: "A real search through Produck. It uses Produck credits.",
  },
];
