export type Health = {
  status: "ok" | "unavailable";
  version: string;
  database: {
    reachable: boolean;
    schema_revision: string | null;
    search_index: boolean;
  };
};

export const API_URL = process.env.API_URL || "http://127.0.0.1:8100";

/** Returns null when the API cannot be reached or does not answer with a health report. */
export async function getHealth(): Promise<Health | null> {
  try {
    const response = await fetch(`${API_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    // 503 carries a report too: the API is up but its database is not ready.
    if (!response.ok && response.status !== 503) return null;
    return (await response.json()) as Health;
  } catch {
    return null;
  }
}
