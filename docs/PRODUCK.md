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

## Phase 4 (31 Dec 2026, about 01:20 to 01:45 IST)

The status page no longer counts a service skipped for lack of time as a failed attempt.

- Saved workflows: searched; the four are about simulation projects and none fits.
- Network search: one service query returned no services, so it was planned without one.
- One live-web rehearsal through the MCP server (web scope), query "What's new in Python 3.14":

| Call | Result |
|---|---|
| `TAVILY_SEARCH` (find) | succeeded, 2.6 s |
| `FIRECRAWL_SCRAPE` (inspect) | cut off by Produck's size limit, 3.3 s |
| ProofMesh's own fetcher, not a Produck call | succeeded, 0.8 s |
| `open` | served from the local copy, no external call |

  Credits spent are not reported by Produck, so they are unknown. The largest section was 2,976
  characters and the page had 16 sections, so neither size limit was exercised live.
- Automated tests use a fake Produck or none. They are not integration tests of Produck.

## Submission P0 and P1 (31 Dec 2026, about 02:10 to 02:20 IST)

- Network workflow search: one service query returned no services, so it was planned without one.
- `produck_list_connections`: no apps connected.
- `produck_find_app_tools` for GitHub (read-only): the arguments ProofMesh sends to
  `GITHUB_SEARCH_ISSUES` and `GITHUB_CREATE_AN_ISSUE` match their schemas. Neither was run; both
  need GitHub connected.
- One live run of the new workflow from the web app, query "What's new in Python 3.14", with
  Tavily's failure simulated:

| Call | Result |
|---|---|
| `TAVILY_SEARCH` | not called (simulated failure) |
| `PARALLEL_SEARCH_WEB` | succeeded, 3.1 s |
| `FIRECRAWL_SCRAPE`, first page | cut off by Produck's size limit |
| `FIRECRAWL_SCRAPE`, second page | cut off by Produck's size limit |
| ProofMesh's own fetcher, both pages, not Produck calls | succeeded |

  Credits spent are not reported by Produck, so they are unknown. The size measurement
  (`make measure`) makes no Produck call.

## First real GitHub report (31 Dec 2026, 14:00 to 14:07 IST)

GitHub was connected with `produck_connect_app`; the person approved the sign-in in their own
browser. Target: a private throwaway repository, empty beforehand. Page: the fictional
demonstration page with hidden white text. All Produck calls below came from ProofMesh's code.

| Time | Call | Result |
|---|---|---|
| 14:00 | `GITHUB_SEARCH_ISSUES` (preview) | succeeded, 2.2 s; no existing report |
| | (person) | refused the draft: it read like a real finding |
| 14:05 | `GITHUB_SEARCH_ISSUES` (preview, revised wording) | succeeded, 2.4 s; no existing report |
| 14:06 | `GITHUB_SEARCH_ISSUES` (create searches again first), not recorded in the trace | no existing report |
| 14:06 | `GITHUB_CREATE_AN_ISSUE`, after approval of the shown text | issue #1 created, operation 2.5 s |
| 14:06 | preview, then a second approved create, same install | "duplicate" from the local record; no GitHub call |
| 14:07 | `GITHUB_SEARCH_ISSUES`, empty database with no local record | succeeded, 2.5 s; "duplicate", found issue #1 |

Checked with `gh`, outside Produck: the repository holds one issue; its title and body are
identical to the approved text; no labels, assignees or comments; the hidden instruction is not
in it.

Not exercised against the real service: an unclear answer to the write, a revoked connection, a
report on a live page.

At 14:15 IST, in a browser check on an empty database, the workflow made one more read-only
`GITHUB_SEARCH_ISSUES` call (succeeded, 2.6 s), showed "duplicate" and offered no approve
button.

## Final UI pass (31 Dec 2026, about 14:20 to 14:35 IST)

- Saved workflows: searched; the four are about simulation projects and none fits.
- Network search: one service query returned no services, so it was planned without one.
- The approval and filed states were viewed against a local stand-in for the Produck server.
  Nothing from that check is a Produck call.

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

## Readiness pass (31 Dec 2026, about 20:30 to 21:30 IST)

- Saved workflows: searched; the four are about simulation projects and none fits.
- Network search: one service query returned no services, so it was planned without one.
- `produck_list_connections`: GitHub connected.
- `produck_find_app_tools` (read-only): `GITHUB_GET_AN_ISSUE` exists and is connected.
- From ProofMesh's code, on a new database: `GITHUB_SEARCH_ISSUES` found the existing
  demonstration issue (2.5 s) and `GITHUB_GET_AN_ISSUE` read it back (2.1 s); title and body
  matched the draft. Nothing was written.
- Browser rehearsal from the web app: further read-only GitHub searches, and one live-web run
  with Tavily's failure simulated: `PARALLEL_SEARCH_WEB` succeeded (3.1 s), `FIRECRAWL_SCRAPE`
  was cut off by Produck's size limit on both pages, and ProofMesh's own fetcher (not a Produck
  call) read them. Credits spent are not reported.
- No issue was created.

## Visual redesign (31 Dec 2026, about 21:00 to 21:20 IST)

- Saved workflows searched (the same four, none fits); one network service query returned no
  services. Planned without one.
- Browser checks from the web app made read-only GitHub duplicate searches and one live-web run
  with Tavily's failure simulated (`PARALLEL_SEARCH_WEB` ok; `FIRECRAWL_SCRAPE` truncated;
  direct fetch, not a Produck call, ok).
- One workflow run had both `GITHUB_SEARCH_ISSUES` calls time out at 25 s. The app marked the
  drafts "Cannot be filed". Later runs succeeded. No issue was created.

## Final polish and rehearsal (31 Dec 2026)

- `produck_list_connections`: GitHub connected.
- The complete timed run made three read-only `GITHUB_SEARCH_ISSUES` calls (all ok), one
  `PARALLEL_SEARCH_WEB` (ok) and two `FIRECRAWL_SCRAPE` (both truncated). Tavily's failure was
  simulated, so it was not called. The two direct fetches are not Produck calls.
- A first attempt stopped matching the script at the workflow row: the test driver pressed the
  button before the page had changed. It also made read-only calls; the run was repeated in full.
- The Reliability page once reported "Produck unreachable"; a reload showed it linked.
- The run's stored operations hold no `GITHUB_CREATE_AN_ISSUE` call, and the report repository
  still lists only issue #1.

## Demo video recording (1 Jan 2027, about 11:10 IST)

- Live-web workflow with Tavily's failure simulated: `PARALLEL_SEARCH_WEB` succeeded,
  `FIRECRAWL_SCRAPE` was truncated, and ProofMesh's own fetcher (not a Produck call) read the page.
- After one approval in the web app, on the fictional standing-desk finding:
  `GITHUB_SEARCH_ISSUES`, then `GITHUB_CREATE_AN_ISSUE`, then `GITHUB_GET_AN_ISSUE`, all ok
  (about 7.8 s together). Title and body read back matched the draft. This is the first time create
  and read-back ran for real as one operation.
- One test issue was created (#2 in the private test repository). The write was not repeated.

## Pre-submission check (1 Jan 2027, about 12:20 IST)

- `make check` passed (237 tests, lint, types, build, smoke).
- One live-web workflow: `TAVILY_SEARCH` ok; `FIRECRAWL_SCRAPE` truncated on both pages, and
  ProofMesh's own fetcher (not a Produck call) read them.
- `GITHUB_SEARCH_ISSUES` ok for a report preview. Nothing was written to GitHub.
- The built-in agent ran on the local index with its three read-only tools.
