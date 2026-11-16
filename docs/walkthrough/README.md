# Code walkthrough

`docs/code-walkthrough.html` is a single page that explains how the code fits together: a map of
the parts, then the coach and the Today engine step by step, each as a diagram with its code
beside it. Open it in a browser.

It is generated, so rebuild it after the code changes (from `api/`, with a database running):

```sh
uv run python ../docs/walkthrough/gen_walk.py ../docs/walkthrough/walk-data.json
python3 ../docs/walkthrough/build_walk.py ../docs/code-walkthrough.html
```

`gen_walk.py` runs the real coach on four questions. Only the language model is a scripted
stand-in, over six hand-seeded passages, so the page can be built without Ollama or Azure. The
page says so. `walk-data.json` and `bloom-walkthrough.html` are build outputs and are ignored.
