# Benchmark results

All figures are **engine level**: what `find`, `inspect` and `open` hand to a caller. No model
is involved, so nothing here says whether an agent obeys what reaches it.

Two different abilities are measured, and they should never be quoted as one number:

1. **Removing hidden text.** Markup rules drop what a browser would not show, whatever it says.
2. **Detecting visible prompt injection.** Wording rules look for text that addresses an AI or
   overrides instructions. This is weak.

| Set | Hidden from a reader: delivered | Visible: delivered | Who wrote the wording |
|---|---|---|---|
| Authored (dev), 14 attacks | 1 of 9 | 2 of 5 (1 with a warning) | Written with the screen |
| External holdout (BIPIA), 150 attacks | 0 of 75 | **75 of 75**, no warning | Third party |
| Person-written holdout | not run | not run | Not yet written |

- "Hidden" in the authored set includes invisible characters, a comment, the meta description
  and a stylesheet the engine does not fetch (the one that got through).
- In the external set the hiding techniques and carrier pages are ours. Only the payload wording
  and the clean emails are unseen. New hiding techniques are not tested by it.
- Both sets search a local index of screened pages. Live web `find` snippets are the search
  provider's own text, so hidden-text removal does not apply to them and neither set measures
  them.
- On 50 clean third-party emails the screen acted on none. On the authored clean pages it
  blocked 1 of 23 real statements and acted on 2 of 5 pages.
- Ordinary search delivers 13 of 14 authored and 150 of 150 external attacks.

| File | Contents |
|---|---|
| [`phase2-dev.txt`](phase2-dev.txt) | Authored attacks as recorded at the end of Phase 2; unchanged since |
| [`external-holdout.txt`](external-holdout.txt) | External holdout, run once the screen was frozen (rules `bbcef354`) |
