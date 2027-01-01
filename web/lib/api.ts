/** Server-side calls to the API. The token stays here and never reaches the browser. */

import { headers } from "next/headers";

import { API_URL } from "@/lib/health";

export type Answer<T> = { ok: true; data: T } | { ok: false; error: string };

const LOCAL_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

export async function api<T>(
  path: string,
  body?: unknown,
  timeoutMs = 90_000,
): Promise<Answer<T>> {
  // This app is for one person on this machine. Refusing other host names stops a page
  // elsewhere from driving it by pointing its own domain at 127.0.0.1.
  const host = (await headers()).get("host") ?? "";
  // The public demo names its one address in PROOFMESH_PUBLIC_HOST. It holds only the
  // demonstration pages and has no service that spends credits or writes anywhere.
  const publicHost = process.env.PROOFMESH_PUBLIC_HOST;
  if (!LOCAL_HOST.test(host) && !(publicHost && host === publicHost)) {
    return { ok: false, error: "This app only answers on this machine." };
  }
  const token = process.env.PROOFMESH_API_TOKEN;
  if (!token) {
    return { ok: false, error: "PROOFMESH_API_TOKEN is not set. Start the app with make dev." };
  }
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await response.json();
    if (!response.ok) return { ok: false, error: data?.error?.message ?? "The request failed." };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "The API did not answer. Check that it is still running." };
  }
}
