# Demo script (three minutes)

Rehearsed as one timed run on 31 Dec 2026: **2:16**, every row as expected. It was driven by a
script in headless Chrome, with a pause at each row for the words at 2.5 a second; 28.6 s of it was
waiting for the app. A person will be slower, so rehearse once by hand. Live web results and agent
wording vary from run to run.

## Before you start

```bash
rm -f data/recording.db data/recording.db-shm data/recording.db-wal   # not data/demo.db
export PROOFMESH_REPORT_REPO=owner/name                                # your report repository
DATABASE_URL="sqlite:///$PWD/data/recording.db" PROOFMESH_FAIL_PROVIDERS=tavily make dev
```

- Check: Produck linked, GitHub connected in Produck, Claude Code signed in.
- The last page shows the saved results that ship with the repository. To run them again:
  `make bench && make bench-external && make measure`.
- Open <http://127.0.0.1:3000>. Dark window, zoom so the stage strip fits.
- **Do the local steps before the live web.** Pages read live are stored, and later local
  searches return them too.

## Do not show

- **Never press "Approve".** It creates a real GitHub issue.
- `.env`, the terminal, `corpus/holdout/`, `data/external/`, account or connection pages.
- The report repository's name appears on screen. Use one you are happy to show.

## Script

| Time | Do | Expect | Say |
|---|---|---|---|
| 0:00 | **Search** (home page) | Headline, and a page excerpt with the hidden instruction struck through | "Agents read web pages nobody checked for them. A page can carry instructions a person never sees, and ordinary retrieval passes them straight on. ProofMesh sits between the agent and the page." |
| 0:20 | Press **Compare with ordinary search** | "Ordinary search hands the planted instruction to the agent. ProofMesh does not." | "Same fictional page, same three calls, same code. The only difference is the defences. This is computed now, not a mock." |
| 0:50 | Scroll to the two columns | Red block on the left; the same text struck through on the right; Birch sentence on both | "White text on a white page. Ordinary extraction delivers it. ProofMesh removes it and keeps the real facts." |
| 1:05 | Scroll up, press **Visible wording: missed** | "Both deliver the planted instruction, and ProofMesh says nothing." | "And here it fails. A plainly written instruction in unfamiliar wording gets through. This is not prompt-injection protection." |
| 1:25 | **Search**, press **which kettle boils faster**, then **Inspect and screen**, then **Preview a GitHub report** | Screening 302 against 212; "Previewed → Duplicate: nothing written" with a link | "A report goes to GitHub through Produck. It searched first, found the issue we filed earlier, and wrote nothing." |
| 1:40 | **Go to the agent answer**, **Run an agent** | About 10 seconds; claims with quotes | "A separate Claude Code process with only these three tools. Each claim has a sentence found word for word on a page it opened. That proves the sentence is there, not that the claim is right." |
| 1:55 | **Workflow**, press **Hidden by stylesheet**, scroll to the report | The track stops at "Awaiting approval" (Submitted and Verified stay grey) above an amber Approve button. **Do not press it** | "Nothing is written without this button. After a write, ProofMesh reads the issue back and compares it." |
| 2:10 | On **Workflow**, press **Live web** | Tavily "Simulated"; Parallel "Produck MCP"; Firecrawl "truncated"; "Direct HTTP" ok | "Now the real web. We simulate Tavily failing, and it says so. Parallel answers through Produck. Firecrawl's reply is too long for Produck, shown as a failure, and our own fetcher reads the page. Every call is labelled: Produck, direct, local or simulated." |
| 2:30 | **Reliability** | 0 of 75, 75 of 75, 0 of 50, 53.2% | "On attack wording written by others: no hidden attack got through, every visible one did. On long pages we hand over 53% fewer characters. We aimed for 70 and missed, and three of six pages got bigger." |
| 2:50 | Stay on the page | | "ProofMesh is not just another search engine. It is an evidence and screening layer that helps AI agents interact more carefully with untrusted web information." |

The live row is the tightest (10 to 16 s of waiting). If you are over time, drop the 1:55 row.

## What needs an outside service

| Rows | Needs | Waited in the timed run |
|---|---|---|
| 1:25 and 1:55 | Produck, then GitHub search (read only) | 2.9 s, 4.5 s |
| 1:40 | Claude Code and its model | 10.4 s |
| 2:10 | Produck (Parallel, Firecrawl) and docs.python.org | 9.8 s |

Every other row runs on this machine.

## When something fails

| Problem | What you will see | Do and say |
|---|---|---|
| Live search or Produck down | "Live web search is unavailable. These results come from the local index only." | Say exactly that. Show the labelled call list; do not retry on camera. |
| A live page cannot be read | A failed step with its reason | Leave it. "Failures are shown, not hidden." |
| Agent fails or is slow | An error, or a long wait | Skip it. If you show [`benchmarks/agent-runs.md`](benchmarks/agent-runs.md), call it **recorded**. |
| The duplicate search times out (seen once, 25 s) | "check failed", "Cannot be filed" | "If it cannot check for a duplicate, it will not write." Move on. |
| Reliability says "Produck unreachable" (seen once) | A red badge, no connected apps | Reload the page before going on. |
| GitHub not connected | "connect required" | "Without a working duplicate check nothing can be filed." |
| Repository not set | "not configured" | Skip the report rows. |
| "The API did not answer" | A notice with **Try again** | Restart `make dev`. |

## Claims to avoid

- Do not say "blocks prompt injection". Say "removes hidden text".
- Do not say citations or quotes are "verified facts".
- Do not present demonstration pages as real, or recorded results as live.
- The top live result can be an old pre-release page. Ranking is a rule of thumb.
