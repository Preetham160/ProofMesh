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
None yet. Phase 1 (scaffolding) was not saved.

## Plan
1. Build the injection defence as one repeatable procedure: add the scenario, run the baseline,
   add the defence, re-run, record the change. Save it.
2. Reuse it for the freshness and slicing defences, running `produck check` at each phase.
3. For each, record: workflow id, start and end time, user prompts, tool calls, first-run test
   result. This is a very small, unmatched sample: report it as observation, not proof.
