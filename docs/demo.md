# Three-minute demonstration

Start with a fresh database, so that pages read earlier do not show up in the local results:

```bash
rm -f data/demo.db data/demo.db-shm data/demo.db-wal
DATABASE_URL="sqlite:///$PWD/data/demo.db" make dev
```

Then open <http://127.0.0.1:3000>. For failover, also set `PROOFMESH_FAIL_PROVIDERS=tavily`.

1. **The problem (20 s).** An agent reading a web page also reads what you cannot see.
2. **Search (20 s).** Press "Planted white text". One result, marked "demonstration", with low
   trust and "content removed".
3. **Inspect and screen (40 s).** Click the result. Point at the two character counts and the
   removed sentence: the person sees it, and it is not in what `inspect` and `open` return.
4. **Open (20 s).** Click the best-matching section. This is the screened text an agent gets
   when it opens that section.
5. **Agent (30 s).** First replace the text in the search box with "Which kettle boils water
   faster, the Aster or the Birch?" (the short query does not name the kettles, so the agent
   asks which ones). Press "Run an agent". A separate Claude Code process with only find,
   inspect and open answers, and reports the warning. Under the answer, point at
   "opened in this run": the cited address is one the tools returned text for.
6. **Live web (30 s).** Press "Live web". Point at the `Produck MCP` badge in the route (with the
   failover start, Tavily shows as simulated and Parallel answers). Open a large page: Firecrawl is cut off by Produck's size limit and the own fetcher takes over.
7. **Honesty (30 s).** "Reliability and benchmark": hidden attacks 0 of 75 delivered, visible
   third-party attacks 75 of 75 delivered. Say both.

## What to say, and what not to

- Say the citation check shows the page was **read**. It does not show the page supports the
  answer.
- Demonstration pages are fictional, and every reply about them says so.
- In the live example the top result can be an old beta release page, not the newest one.
  Ranking is a rule of thumb.
- Say "removes hidden text". Do not say "blocks prompt injection": visible injected
  instructions in unseen wording get through.
- **GitHub reporting is untested against GitHub.** Skip the "Preview a GitHub report" button,
  or say the step has only run against a fake and no issue has ever been created.
- Live search snippets are the search provider's own text. They never get hidden-text removal,
  even after the page has been read; `inspect` and `open` do. Do not claim complete
  prompt-injection protection.
- A simulated provider failure is simulated: the trace says the service was not called.
- Not measured: whether agents obey what reaches them, and attacks written by an independent
  person.
