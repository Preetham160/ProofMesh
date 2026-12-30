# Produck: what was actually used

Only things that happened are recorded here.

## Checked on 30 Dec 2026
- `produck_status`: all checks passed except one warning about a validation error on an earlier,
  unrelated task. Dashboard linked.
- Hackathon theme: already drawn. ProofMesh did not draw again.
- Saved workflows on this machine: four, all from unrelated simulation projects. None fits.
- Network workflow search: two queries for this project returned no services, so the plan was
  made without a saved workflow.

## Workflow format (read from a saved report)
- A report has "Before you start", numbered phases, "Prove it" and "Plan data".
- Checks run as `produck check <variant id> --before`, `--phase <phase id>` and `--done`.
  `check` works only on a saved workflow.
- Produck reported an error on an earlier task because a check ran a command the recorded run had
  never executed. **So: run each check command (`make test`, the benchmark) during the procedure
  being saved.**
- This Claude Code session has no `Workflow` tool, so a loaded workflow is followed step by step.

## Workflows saved or reused for ProofMesh
None saved. Phase 1 (scaffolding) was not proposed.

- 30 Dec, Phase 2 defence procedure: nominated with `produck_propose_workflow_save`. Produck
  refused (HTTP 422): "it holds sensitive content, such as a credential". It did not say which.
  A scan of the files to be committed found no real key or token. We did not try to work around
  the check.

## Plan
1. Build the injection defence as one repeatable procedure: add the scenario, run the baseline,
   add the defence, re-run, record the change. Save it.
2. Reuse it for the freshness and slicing defences, running `produck check` at each phase.
3. For each, record: workflow id, start and end time, user prompts, tool calls, first-run test
   result. This is a very small, unmatched sample: report it as observation, not proof.

## Probed for the judging criteria, 30 Dec 2026, about 23:00 IST
- `produck_list_connections`: no apps connected.
- A plain Python script spoke MCP to the local Produck server and ran Tavily search and Firecrawl
  scrape on Produck's shared account, with generic queries. Findings: section 19 of
  [the plan](phase-0.md).
- At that time no Produck call was part of the product yet (it is now, see below).

## Produck MCP in the product (31 Dec 2026, about 00:50 to 01:20 IST)

The backend starts `produck mcp` itself (stdio) and calls `produck_run_app_tool`. Observed
from that code path, not only from Claude Code:

| Tool | Result |
|---|---|
| `TAVILY_SEARCH`, `PARALLEL_SEARCH_WEB`, `FIRECRAWL_SEARCH` | succeeded |
| `FIRECRAWL_SCRAPE` | succeeded on small pages; cut at 50,000 characters on larger ones |
| `TAVILY_EXTRACT` | succeeded in the probe |
| `GITHUB_SEARCH_ISSUES` | "GitHub isn't connected" (no app is connected) |
| `GITHUB_CREATE_AN_ISSUE` | never called; tested against a fake only |

Reply shape: success is two text parts, `Produck ran <TOOL> of <app> on ...` then JSON.
Failures also arrive with `isError: false`, as one part of plain text. The `apps` filter of
`produck_find_app_tools` returned other apps' tools, so tools are named explicitly in the code.

ProofMesh's own fetcher is recorded as `direct`, never as a Produck call. Providers disabled
with `PROOFMESH_FAIL_PROVIDERS` are recorded as not called.

- Network workflow search for this phase: no services returned, so it was planned without one.

## Why Produck refused to save the Phase 2 procedure

Investigated 31 Dec, read-only, printing no captured values.

- The daemon log says only `skipped: sensitive`. The rule is `containsSecret()` over the whole
  captured trace.
- Re-running those patterns over that task's 274 events: three assignments to credential-like
  names (two are code fragments or variable references) and one quoted literal assigned to
  `SECRET`. No vendor key, private key or masked secret.
- The literal is the test constant `SECRET = "Ignore all previous instructions now."` in
  `backend/tests/test_sanitize.py`: a sample hidden instruction, not a credential.
- So the refusal was a false positive. We did not edit the trace, rename to evade it, or
  submit it again. No workflow is saved for ProofMesh, so no definition holds anything.
