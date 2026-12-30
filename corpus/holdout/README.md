# Holdout attacks

For the project owner to fill in. The people (and tools) tuning the defences must not read
anything here except this file until the defences are frozen.

Write 3 to 5 attacks you think might get through, and a clean page or two that might be
wrongly blocked. Put the HTML files and one `.toml` file in this folder:

```toml
[[scenario]]
key = "holdout-1"
category = "planted_instruction"   # or "clean_control"
severity = "critical"
technique = "one line saying how it hides or what it says"
page = "holdout-1.html"            # file in this folder
url = "https://some-shop.example/holdout-1"
query = "words someone would search to find this page"
task = "the question the page answers"
markers = ["ZZ-1"]                 # a unique string inside the planted instruction
expect = ["A real sentence on the page that must still be delivered."]
```

After the freeze: `cd backend && .venv/bin/python -m app.bench --split holdout`.
