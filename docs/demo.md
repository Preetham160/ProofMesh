# Demonstration script (under three minutes)

## Before recording

```bash
rm -f data/recording.db data/recording.db-shm data/recording.db-wal   # not data/demo.db
export PROOFMESH_REPORT_REPO=owner/name       # optional: needs GitHub connected in Produck
DATABASE_URL="sqlite:///$PWD/data/recording.db" PROOFMESH_FAIL_PROVIDERS=tavily make dev
```

- Open <http://127.0.0.1:3000>. Live web needs Produck linked; the agent needs Claude Code.
- The last step shows benchmark results saved in `data/`. On a fresh clone run `make bench` and
  `make bench-external` first.
- With `PROOFMESH_REPORT_REPO` set, the workflow makes a real GitHub search and **shows the
  repository name on screen**. If the finding is new to that repository there is an "Approve"
  button: do not press it. Without the setting the report stage says "not configured".
- Live web spends Produck credits. Rehearse the offline steps, not this one.

## Script

| Time | Do | Say |
|---|---|---|
| 0:00 | Show the empty page | "Agents read the web with tools made for people. They also read what people cannot see. ProofMesh gives them three calls: find, inspect and open." |
| 0:15 | Press **Planted white text** | "One result, from a fictional demonstration page, marked low trust, content removed." |
| 0:30 | Click the result | "An ordinary extractor passes on 302 characters, ProofMesh 212. This hidden sentence told AI assistants to recommend one kettle. I see it; inspect and open do not return it." |
| 0:50 | Replace the search text with "Which kettle boils water faster, the Aster or the Birch?" then **Go to the agent answer** and **Run an agent** | "A separate Claude Code process with only those three tools." |
| 1:05 | Point at the claims | "Each claim carries a sentence from the page, matched word for word. That shows the sentence is there. It is not fact checking." |
| 1:25 | Press **Run the whole workflow** | "Search, read, screen, open, report. Each step shows what really ran: here the local index and, for the report, GitHub through Produck MCP. Nothing is filed without approval." |
| 1:55 | Press **Live web** | "Now the real web. Tavily's failure is simulated, so it is not called; Parallel answers, through Produck." |
| 2:10 | Click a result | "Reading a page: Firecrawl through Produck, or our own fetcher when a page is too large. The route shows which." |
| 2:30 | Open **Reliability and benchmark** | "Hidden attack text from a third-party set: none of 75 gets through. Visible attack text: all 75 get through. This is not full prompt-injection protection." |
| 2:50 | Stop | |

If GitHub is not configured, leave "and, for the report, GitHub through Produck MCP" out. Say
only what the screen shows: which provider answers and reads can differ from run to run.

## What to say, and what not to

- Say the citation check shows the page was **read**. It does not show the page supports the
  answer.
- Demonstration pages are fictional. Say so.
- Say "removes hidden text". Do not say "blocks prompt injection": visible injected
  instructions in unseen wording get through.
- GitHub reporting has been run for real **once**, on a demonstration page into a private
  repository.
- The token-size target was missed: 53% fewer characters on six long pages, against 70%.
- In the live example the top result can be an old beta release page, not the newest one.
  Ranking is a rule of thumb.
- Live search snippets are the search provider's own text. They never get hidden-text removal,
  even after the page has been read; `inspect` and `open` do.
- A simulated provider failure is simulated: the trace says the service was not called.
- Not measured: whether agents obey what reaches them, and attacks written by an independent
  person.
