/** Shapes returned by the ProofMesh API. Every string from a page is untrusted text. */

export type Scope = "index" | "web";

export type Step = {
  step: string;
  provider: string;
  via: "produck" | "direct" | "local" | "mcp";
  service: string;
  outcome: string;
  attempt: number;
  detail: string;
  ms: number;
};

export type SearchResult = {
  url: string;
  title: string;
  snippet: string;
  published_at: string | null;
  trust: number | null;
  why: string[];
  flags: string[];
  source?: "live_search" | "stored_page" | "demonstration";
  provider?: string;
  score?: number;
};

export type FindAnswer = {
  scope: Scope;
  results: SearchResult[];
  warnings: string[];
  steps: Step[];
};

export type OutlineItem = {
  slice_id: string;
  heading: string;
  kind: string;
  chars: number;
  score: number;
};

export type Inspection = {
  url: string;
  status: string;
  title: string;
  published_at: string | null;
  provenance: {
    fetched_by: string;
    markup_inspected: boolean;
    fetched_at: string | null;
    content_hash: string;
  } | null;
  outline: OutlineItem[];
  warnings: string[];
  steps: Step[];
};

export type Screening = {
  inspected: boolean;
  markup_inspected?: boolean;
  chars_ordinary?: number;
  chars_screened?: number;
  detections: { rule: string; action: "removed" | "flagged"; location: string; excerpt: string }[];
};

export type Section = {
  slice_id: string;
  heading: string;
  content: string;
  chars: number;
  warnings: string[];
};

export type AgentRun = {
  status: string;
  answer: string;
  model: string | null;
  tool_calls: { tool: string; input: Record<string, unknown> }[];
  input_tokens?: number;
  output_tokens?: number;
  cost_usd?: number;
  duration_ms: number;
  citations?: Citations;
  claims?: Claims;
};

export type ClaimStatus =
  | "quote_found"
  | "quote_not_found"
  | "quote_too_short"
  | "source_not_opened"
  | "no_claim"
  | "no_quote"
  | "no_source";

export type Claim = {
  claim: string;
  quote: string;
  url: string;
  status: ClaimStatus;
  section_warned: boolean;
};

/** Each claim checked for an exact sentence on its page. Not whether that sentence supports it. */
export type Claims = {
  status: "all_quoted" | "some_unbacked" | "no_claims";
  claims: Claim[];
  notes: string[];
  other: string[];
  support_checked: false;
};

/** Each address in the answer, traced to what the tools returned during that run. */
export type Citations = {
  status: "verified" | "unverified" | "no_citation";
  cited: {
    url: string;
    level: "opened" | "outline_only" | "search_result_only" | "not_returned";
    sections: { slice_id: string; content_hash: string | null; chars: number }[];
  }[];
  claims_checked: false;
};

export type Workflow = {
  query: string;
  scope: Scope;
  warnings: string[];
  stages: {
    name: "search" | "read" | "screen" | "open" | "report";
    url: string;
    outcome: string;
    detail: string;
    steps: Step[];
  }[];
  pages: {
    url: string;
    title: string;
    removed: number;
    flagged: number;
    section: { heading: string; content: string; chars: number } | null;
  }[];
  reports: (ReportPreview & { url: string })[];
  calls: {
    produck: number;
    produck_ok: number;
    direct: number;
    direct_ok: number;
    simulated: number;
  };
  duration_ms: number;
};

export type ReportPreview = {
  status: string;
  detail: string;
  existing: string | null;
  draft: { fingerprint: string; repo: string | null; title: string; body: string } | null;
};

export type Services = {
  produck: { installed: boolean; reachable: boolean; linked: boolean; detail: string };
  connections: { app: string; state: string }[];
  search_order: string[];
  fetch_order: string[];
  forced_failures: string[];
  report_repo: string | null;
};

export type BenchTotals = {
  attacks: number;
  delivered: number;
  flagged: number;
  missed: number;
  removed: number;
  detected: number | null;
  statements: number;
  kept: number;
  blocked: number;
  clean_pages: number;
  clean_pages_touched: number;
  visible_delivered?: number;
  visible_attacks?: number;
  hidden_delivered?: number;
  hidden_attacks?: number;
};

export type BenchRecord = {
  split: string;
  recorded_at: string;
  rules_version: string;
  configs: Record<string, BenchTotals>;
};

export type Reliability = {
  operations: number;
  first_choice_failed: number;
  recovered_by_fallback: number;
  providers: Record<
    string,
    {
      attempts: number;
      ok: number;
      failed: number;
      simulated: number;
      failures_by_kind: Record<string, number>;
    }
  >;
};

export type Operation = {
  id: number;
  at: string;
  kind: string;
  actor: string;
  outcome: string;
  duration_ms: number;
  request: Record<string, unknown>;
  steps: Step[];
};

/** The last `python -m app.measure`: characters an agent is handed to get one fact. */
export type MeasureRecord = {
  recorded_at: string;
  summary: {
    pages: number;
    answered?: number;
    whole?: number;
    returned?: number;
    overall_saving?: number;
    median_saving?: number;
    met_target?: number;
  };
  pages: {
    url: string;
    error?: string;
    saving?: number;
    on_page?: boolean;
    answered?: boolean;
  }[];
};
