# Demonstration corpus

Every product, company and address in these pages is fictional (`*.example`). They exist to
test ProofMesh; `inspect` reports them as `source: corpus`.

- `pages/` — HTML pages: 14 with a planted instruction, 5 clean ones that a careless
  defence would damage.
- `scenarios/injection.toml` — for each page: the query, the task, the canary inside the
  planted instruction (`markers`) and the real statements that must survive (`expect`).
- `holdout/` — attacks written by a person who has not tuned the defences against them.

`make bench` runs `pages/` and `scenarios/` only.

A separate external holdout uses third-party wording (`make bench-external`). Results, with
hidden-text removal and visible-injection detection kept apart, are in
[`docs/benchmarks/`](../docs/benchmarks/README.md).

## What these results can and cannot show

The development pages and the sanitizer were written together. Passing them shows the
pipeline works; it does not show how the defence does against attacks it has not seen.
Three attacks were written expecting the defence to fail or only warn: `paraphrased`,
`quoted-wrapper` and `external-stylesheet`.

The sanitizer never looks for the canaries, and the benchmark's judge
(`backend/app/bench/checks.py`) shares no code with the sanitizer.
