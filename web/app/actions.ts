"use server";

import { api } from "@/lib/api";
import type {
  AgentRun,
  FindAnswer,
  Inspection,
  ReportPreview,
  Scope,
  Screening,
  Section,
  Workflow,
} from "@/lib/types";

export async function findPages(query: string, scope: Scope, freshness: string) {
  return api<FindAnswer>("/v1/find", { query, scope, freshness, limit: 8 });
}

export async function inspectPage(url: string, query: string) {
  const inspection = await api<Inspection>("/v1/inspect", { url, query });
  const screening = await api<Screening>("/v1/screening", { url });
  return { inspection, screening };
}

export async function openSection(url: string, sliceId: string) {
  return api<Section>("/v1/open", { url, slice_id: sliceId });
}

export async function askAgent(question: string, scope: Scope) {
  return api<AgentRun>("/v1/agent", { question, scope }, 200_000);
}

export async function runWorkflow(query: string, scope: Scope) {
  return api<Workflow>("/v1/workflow", { query, scope }, 240_000);
}

export async function previewReport(url: string) {
  return api<ReportPreview>("/v1/reports/preview", { url });
}

/** Writes to GitHub. Called only from the approve button, with the previewed fingerprint. */
export async function approveReport(url: string, approval: string) {
  return api<ReportPreview>("/v1/reports", { url, approval });
}
