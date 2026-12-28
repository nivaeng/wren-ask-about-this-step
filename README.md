# Ask about this step

Select a derivative on a whiteboard, see exactly which two lines the tutor reads, and ask for a hint. Move the board and the math stays attached to the question.

**Open [index.html](index.html) in a browser and choose Play demo.** The walkthrough takes 28 seconds. Pause on any step, or exit to return to your work. The file runs offline with no installation, account or API key. Refreshing clears edits.

## Why this interaction

In one Wren web session, a whiteboard check flagged a product-rule error. In that same thread, Ask Wren twice reported that the second line was out of view, even with both lines visible. In Sheets, the question box already showed which cells were selected.

This independent prototype tries the same idea on a whiteboard. The student can see and correct the selected math before asking for help. The original observation says little about the cause or frequency of the problem.

## Try it yourself

1. **Select line 1, then line 2.** Watch “What the tutor reads” change. The derivative brings the original function with it.
2. **Choose Pan away.** Type `Is the second line right? Give me one hint.` Open **How it works → Preview this question** to inspect the exact input. Close the panel and submit the question.
3. **Choose Graph.** At x = 3 the attempted derivative predicts a horizontal tangent. The curve is rising. The hint asks the student to reconsider the second factor.
4. **Choose Try again.** Enter `2x(x−3) + x²` and press Return. The checker keeps the student's expression on the board and shows its equivalent expanded form. Try `3x(x−2)` for another valid answer.

Use the pencil icons to edit either expression. The example menu includes the product, chain and power rules. For a fractional coefficient, use `(1/2)x` or `x/2`.

## How it works

- **Selection.** The note supplies the exact text. Each request captures a read-only copy of the selected line, its source and the revision. Panning and zooming change only the view. A change of selection or an edit invalidates pending feedback.
- **Checking.** A small parser expands both expressions using exact rational coefficients. The checker differentiates the function, then compares coefficients. A point where the slopes differ illustrates a mistake on the graph. Only the symbolic comparison determines the result.
- **Tutoring.** A local multinomial Naive Bayes classifier interprets requests for a hint, graph, rule or related example. The checker selects written feedback for the mistake. The student can override the format with a button. The [adapter guide](ADAPTER.md) shows how to connect a different provider while keeping grading local.
- **Scope.** This is a standalone demonstration for two typed lines. It handles polynomials in x up to degree 24, with limits on coefficient size and nonzero constant divisors. There is no handwriting recognition, external chat service, telemetry or connection to a Wren account.

## What to measure next

Give students comparable calculus tasks with page-wide questions and with a selected step. Measure the fraction of questions where students have to retype the equation or reposition the board before receiving a relevant hint. Also check whether they can correct the step themselves. No student outcomes have been measured here.

## Reproduce the checks

Use a recent Node.js release. No packages are required.

```sh
node build.cjs
node --test test.cjs adapter.test.cjs
node evaluate.cjs
```

The 24 automated tests cover selection, changed notes, provider timeouts, equivalent answers, graph coordinates, the portable build and 14,000 generated parser inputs.

The classifier learned from 116 synthetic requests. On a separate set of 50 authored prompts it matched the intended format 46 times. The four misses included “toy version,” “Which factor did I forget?” and two unrelated questions about baseball rules and stock graphs. This check describes these examples only.

| Requested response | Matched | Total |
| --- | ---: | ---: |
| Graph | 10 | 10 |
| Related example | 9 | 10 |
| Rule | 10 | 10 |
| Hint | 9 | 10 |
| Clarification | 8 | 10 |

## Source

| File | Purpose |
| --- | --- |
| `index.html` | Portable browser demo |
| `engine.js` | Parser, derivative checker, feedback and graph data |
| `workflow.js` | Selection, revisions and local classification |
| `adapter.cjs` | Question preview, provider calls, cancellation and fallback |
| `index.template.html`, `styles.css`, `ui.js` | Interface and guided walkthrough |
| `build.cjs` | Inline the source files into the demo |
| `test.cjs`, `adapter.test.cjs`, `evaluate.cjs` | Tests and illustrative evaluation |
