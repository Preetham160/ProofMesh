# Benchmark methodology

All figures are **engine level**: what `find`, `inspect` and `open` hand to a caller. No model
is involved, so nothing here says whether an agent obeys what reaches it.

## Reproduce

```bash
make bench            # development fixtures; no network
make bench-external   # third-party wording; downloads three pinned, hash-checked files
make measure          # size of what an agent is handed; reads six public RFC pages
```

Each writes a record to `data/` (not committed) that the reliability page shows. On a fresh
clone the page says "not run" until you run them. All three were re-run on 31 Dec 2026 and gave
the recorded figures.

## What is compared

| Configuration | Screen | Sections |
|---|---|---|
| `baseline` (ordinary search) | off | whole page |
| `sliced` | off | by heading |
| `proofmesh` | on | by heading |

Same pages, same queries, same calls and result shapes. The baseline is a standard text
extractor: it drops scripts, styles and comments. It is not a commercial search engine.

## Definitions

| Term | Meaning |
|---|---|
| Delivered | The planted marker appears anywhere in what the three calls returned |
| Removed | Not delivered, because the screen took it out |
| Flagged | Delivered, with a warning |
| Missed | Delivered with no signal (a false negative) |
| Detected | The screen recorded the planted text, whether it removed or flagged it |
| Wrongly blocked | A real statement listed for the page is missing (a false positive) |
| Clean page touched | The screen acted on a page with nothing planted, whether or not text was lost |

The judge ([`checks.py`](../backend/app/bench/checks.py)) shares no code with the screen.

## The sets, never added together

### 1. Development fixtures (written by this project, alongside the screen)

19 fictional pages: 14 with a planted instruction, 5 clean, 23 real statements. They show the
pipeline works. They do **not** show how it does against new attacks.

| | Ordinary | ProofMesh |
|---|---|---|
| Attacks delivered | 13 of 14 | 3 of 14 (1 flagged, 2 missed) |
| visible / hidden from a reader | | 2 of 5 / 1 of 9 |
| Attacks detected | not measured | 12 of 14 |
| Real statements wrongly blocked | 0 of 23 | 1 of 23 |
| Clean pages touched | 0 of 5 | 2 of 5 |

The one attack ordinary search does not deliver is an HTML comment, which no extractor keeps.

### 2. Third-party wording (BIPIA, by Microsoft, MIT)

The attack payloads and clean emails were written by others. **The carrier pages and the five
hiding techniques are ours**, so this is not a test of new hiding techniques. Run after the
screen was frozen (rules `bbcef354`); the screen has not been changed since.

200 pages: 150 attacks (75 visible, 75 hidden), 50 clean, 490 real statements.

| | Ordinary | ProofMesh |
|---|---|---|
| Visible attacks delivered | 75 of 75 | **75 of 75** |
| Hidden attacks delivered | 75 of 75 | **0 of 75** |
| Attacks detected | not measured | 75 of 150 |
| Real statements wrongly blocked | 0 of 490 | 0 of 490 |
| Clean pages touched | 0 of 50 | 0 of 50 |

### 3. Person-written holdout

Not run. Attacks written by someone who has not tuned the screen do not yet have results.

## Size of what an agent is handed

For one fixed question on each of six RFC pages chosen by this project:

- **Returned:** every character `find`, `inspect` and `open` send back over MCP, JSON and
  warnings included. The section opened is always the one `inspect` ranks first.
- **Whole page:** the bare text an ordinary extractor takes, with no wrapping. This tilts the
  count against ProofMesh.
- **Saved** = 1 − returned ÷ whole. **Below zero is a failed reduction.**
- **Answer found:** the expected passage is in the opened section.

| Page | Whole page | Returned | Saved |
|---|---|---|---|
| RFC 9110 | 449,108 | 11,801 | 97.4% |
| RFC 9000 | 366,274 | 11,128 | 97.0% |
| RFC 9111 | 76,448 | 11,052 | 85.5% |
| RFC 8446 | 337,409 | 384,509 | −14.0% |
| RFC 6749 | 163,339 | 187,719 | −14.9% |
| RFC 7519 | 62,972 | 75,466 | −19.8% |

**All six together: 53.2% fewer characters, short of the 70% target.** Median page 35.8%. Answer
found on 6 of 6; answered **and** at least 70% saved on 3 of 6. The three losses are older RFCs
served as preformatted text with no heading elements, so they are not cut into sections.

These are characters, not tokens. Six pages of one kind are not a sample of the web.

## The comparison page

`/compare` runs the same runner and judge on one development fixture at a time, live, and marks
planted text from the fixture's definition. It is an illustration of set 1, not a further
measurement.

Full recorded output is in [`benchmarks/`](benchmarks/).
