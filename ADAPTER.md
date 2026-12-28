# Ask about this step

A host editor can show students exactly which lines a tutor would receive. The adapter checks the math locally, then lets a provider choose a teaching format. The browser demo uses this adapter with the included classifier. It makes no network requests and needs no packages.

## Run a local turn

Run this in Node.js from the source directory. The default provider uses the included text classifier.

```js
const flow = require('./workflow.js');
const {createTutor} = require('./adapter.cjs');

const state = {note: flow.createNote('product'), selected: 'attempt'};
const tutor = createTutor({read: () => state});
const turn = tutor.prepare('Can I see this on a graph?');
console.log(turn.preview); // Display this before the student chooses Ask.

turn.ask().then(result => {
  if (result.status === 'revisit' && result.format === 'graph') {
    console.log(result.via, result.check.proof.x); // local 3
  }
});
```

## Connect an existing tutor

Supply a synchronous `read()` that returns the current selection. The example expects a typed note with a stable string ID, a nonnegative integer revision and two lines such as `f(x) = x²(x − 3)` and `f′(x) = 2x(x − 3)`, separated by a newline. Select `attempt` for the derivative or `function` for the original. Increment the revision with each edit.

Pass your trusted `provider` function to `createTutor({read, provider})`. Its signature is `async (preview, {signal}) => format`. It receives the same frozen preview the student saw, containing the question, revision and exact text of the selected lines. The fixed line labels describe their roles. The note ID, author, camera, other notes and computed answer stay local. The question itself may contain personal information. Ask only after the student reviews the preview.

Return one string from `hint`, `graph`, `rule`, `example` or `clarify`. The host renders the corresponding local material. For `clarify`, show the format choices. If a graph is unavailable, use the local hint. Free-form output, errors and timeouts fall back to the local classifier. The default timeout is four seconds. Honor the abort signal to stop work promptly.

| Result status | Host action |
|---|---|
| `revisit` | Use the format and the local check. The `via` field identifies the provider, local classifier or fallback. |
| `verified`, `source`, `unsupported` | Show the local result. No provider was called. |
| `stale`, `spent` | Discard the result. Prepare a new preview if needed. |

Each preview is single-use. The adapter rechecks selection, note ID, revision and text before and after the provider call. A new preview cancels the previous turn. Call `tutor.cancel()` when the student changes selections, edits the note or leaves the editor, including when the selection could switch away and back. Cancellation cannot retract data already delivered to an external provider.

Run `node --test adapter.test.cjs` for the integration tests.
