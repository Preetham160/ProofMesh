# Known limitations

ProofMesh reduces what some hidden instructions can do. It is **not** prompt-injection
protection, and everything it returns is still untrusted.

## The screen

- **Visible instructions in unfamiliar wording get through.** On third-party attack wording it
  caught none of 75 visible payloads.
- Text hidden by external stylesheets or by scripts is not seen as hidden.
- A page read as text only (the Tavily fallback) has no markup to inspect. It is labelled.
- **Live search snippets** are the provider's text. They get the invisible-character and wording
  rules only, never hidden-markup removal, even after the same page has been inspected.
- Quoted or code-block instructions are **delivered**, with a warning.
- It can remove real text: content collapsed until a click, white text whose dark background
  comes from an external stylesheet, and sentences in articles about AI that read like orders.
- The slicer needs heading elements. A page without them comes back whole.

## What the labels mean

- **Trust** is a rule of thumb from whether a page states a date and whether the screen acted.
  It is not a probability. A page carrying a planted instruction that the screen missed scores
  0.7.
- **Citation check** (built-in agent only): the page was opened in that run. Not that it supports
  the answer.
- **Quote check:** the quoted sentence is on the page, word for word. Not that it supports the
  claim or is true. Sentence ends are judged by punctuation: a quote cut just after an
  abbreviation such as "approx." can still pass.
- **Agent notes** are shown as unchecked. An agent has also added advice that no tool returned
  ([run 6](benchmarks/agent-runs.md)).

## Data kept and logged

- Search queries, agent questions and requested addresses are stored in clear in the local
  database (`data/`), and pages that were read are stored whole.
- An agent answer's words are not stored.
- Each step is logged. A failure's detail can hold up to 200 characters of a service's reply, so
  an unexpected reply shape could put part of one in the log and the database.
- Live queries and addresses are sent to the search and scraping services.

## GitHub reports

- A report on a live page is titled "Planted instructions found", which claims more than a
  heuristic can know.
- The draft names the page's address, which the page's author chose.
- Approval names the finding (address and content), not the exact wording of the draft.
- One issue has been created for real. Reading it back was added afterwards and was checked
  against that issue with a read only. **Create followed by read-back has not run for real** as
  one operation, and unclear or failed writes are tested against a fake only.

## Not measured, not built

- Whether an agent obeys what reaches it. No ordinary-search against ProofMesh agent comparison.
- Attacks written by a person who has not tuned the screen: not yet written.
- Token savings: figures are characters.
- MCP clients other than Claude Code and the official Python client are untried.
- Single-user local tool. Do not expose it to a network.
