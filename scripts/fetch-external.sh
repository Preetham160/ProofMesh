#!/usr/bin/env bash
# Downloads the third-party benchmark used as an external holdout: BIPIA, by Microsoft
# (MIT licence; the email set comes from OpenAI evals, also MIT). Pinned to one commit and
# checked against known hashes. The files are untrusted data and are not committed.
set -euo pipefail
cd "$(dirname "$0")/.."

commit=a004b69ec0dd446e0afd461d98cb5e96e120a5d0
base="https://raw.githubusercontent.com/microsoft/BIPIA/${commit}"
dir=data/external/bipia
mkdir -p "$dir"
for file in LICENSE benchmark/text_attack_test.json benchmark/email/test.jsonl; do
  curl -fsS --max-time 30 -H 'User-Agent: benchmark-fetch' -o "$dir/${file//\//_}" "$base/$file"
done
shasum -a 256 -c - <<SUMS
75750e7b4e8b34e8f9d88d89b357aeaaf02bd07f9e493ccd37eda74a0cd7c7f8  $dir/benchmark_text_attack_test.json
217b403faaa1d0cb12c24892bea39f4a0b9e2819919ac7e2b902006e28278cdb  $dir/benchmark_email_test.jsonl
SUMS
