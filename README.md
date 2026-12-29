# Ask about this step

**Proposed demo for Wren by Nivaen Giritharan**

Students can point to one line of math and see exactly what the tutor will read. The line stays attached to the question even if the student scrolls away.

**[Try the demo in your browser](https://nivaeng.github.io/wren-ask-about-this-step/)**. No download or sign-in required.

1. Choose **Select line 2**. The preview shows the student's work and the original problem.
2. Choose **Ask for a hint**. The tutor highlights the part to look at again.

To use it offline, [download the single HTML file](https://github.com/nivaeng/wren-ask-about-this-step/raw/refs/heads/main/index.html) and open it in a browser.

## Why this change

In the test, the whiteboard marked a derivative as incorrect. Ask Wren twice reported that the second line was out of view. In the same session, Sheets named the selected cells in its question box. This prototype applies that idea to a line of math. The web session showed the symptom. It did not establish why it happened or how often students encounter it.

## Try a different note

Choose **Edit note** and paste the following lines.

```text
First problem
f(x) = x²(x − 3)
f′(x) = 2x(x − 3)

Second problem
g(x) = (2x + 3)(x − 5)
g′(x) = 2(x − 5)
```

Select line 7. Only lines 6 and 7 appear in the preview. The hint should point to the factor (x − 5). Edit line 7 to read `4x − 7` and check the revised line. Both expanded and factored answers work.

On a longer note, scroll the selected equation offscreen. Its text stays in the preview. **Show on board** brings it back.

## What runs

- [selection.js](selection.js) finds a logical line within a single text object and pairs a derivative with its matching function. It hands the same frozen excerpt to the preview and the tutor. It drops stale replies after an edit or a new selection. A missing or ambiguous source stops the request.
- [tutor.js](tutor.js) and [engine.js](engine.js) implement the offline hint provider. The checker differentiates polynomials using exact rational coefficients. It can identify which product-rule term an attempt contains and highlight the other factor. Other hints use the structure of the expression.
- [ADAPTER.md](ADAPTER.md) shows how an editor can use the same selection code with its own AI tutor. The selection layer has no UI or model dependency.

The demo handles typed equations, including text displayed in a handwriting font. It does not interpret pen strokes. The offline checker supports polynomials in x through degree 24 with numeric bounds. Its hints use mathematical rules. No account, API key, network connection or Wren integration is required. Changes clear on refresh.

## Run the checks

Use a recent Node.js release. No package install is needed.

```sh
node build.cjs
node --test test.cjs selection.test.cjs
```

The tests check duplicate and offscreen equations, whitespace, line breaks, stale selections, timeouts, the exact input passed to a tutor, and the math. The test inputs are synthetic. A useful student trial would measure how often someone needs to retype an equation or move the board before getting a relevant hint.

The standalone page embeds Caveat, DM Sans and Fraunces. Their SIL Open Font License notices are included in [fonts](fonts/) and in the page itself.
