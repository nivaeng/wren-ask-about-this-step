# Use the selection in a whiteboard editor

A click should identify one logical line of the underlying text. Use the editor's hit testing to get a caret offset. For example, a text area gives UTF-16 offsets through its selectionStart and selectionEnd. A wrapped equation remains one line. The editor can also supply the one-based line number directly.

The selection code has no knowledge of the viewport. The sample below uses the same callback as the demo and runs from this directory in Node.js.

```js
const { createSession, lineAtRange } = require('./selection.js');
const { requestHint } = require('./tutor.js');

const note = {
  id: 'one-text-object',
  revision: 1,
  text: 'Practice\nf(x) = x²(x − 3)\nf′(x) = 2x(x − 3)'
};
const state = { note, line: lineAtRange(note.text, note.text.indexOf('2x')) };
const session = createSession({ read: () => state, requestHint });

const turn = session.prepare();
console.log(turn.preview); // Render these lines before asking.

// Run this part when the student asks for a hint.
turn.ask().then(result => {
  if (result.status === 'ready' && turn.isCurrent()) {
    console.log(result.response.message);
  }
});
```

## Connecting a tutor

Replace the local callback with the application's trusted hint provider. Its signature is `requestHint(preview, { signal })`. Use the exact excerpt below as the student work for one hint. The two fields carry only line numbers and text. The note ID, revision, author, camera and neighboring content stay in the editor.

```json
{
  "selected": { "number": 3, "text": "f′(x) = 2x(x − 3)" },
  "source": { "number": 2, "text": "f(x) = x²(x − 3)" }
}
```

The provider may be synchronous or asynchronous. Return a plain object with a short `message` (up to 600 characters), `kind: 'hint'`, and optionally `focus` equal to an exact substring of the source. Render the message as text. The demo uses the matching substring for the underline. The local checker also returns `verified` and `unsupported` for its own results.

A host using a model should treat the excerpt as student data, keep provider credentials on its own server, and ask for a single guiding question about the selected step. Give the student the preview before making a request. No external provider is configured in this repository.

## Selection and lifetime

- `lineAtRange(text, start, end)` accepts a caret or a range within a single logical line. Cross-line ranges and blank selections raise a range error. `linesOf(text)` includes blank rows for numbering.
- `capture(note, line)` returns the preview and local offsets. For a derivative, the source must be the matching definition in the same contiguous run of work. A blank, comment, or unrelated function stops the search. The source is optional for a standalone line. A request with a missing or ambiguous derivative source returns `needs-source` before calling the provider.
- Keep the note ID stable, increment the revision on edits, and call `session.cancel()` when the editor closes or the work changes. Call `prepare()` on every selection, even if the student returns to a previous line. A new preview cancels the prior request.
- Each turn is single use. Only render a `ready` result that is still current. Ignore `spent` or `stale`. For `timeout` or `unavailable`, offer a fresh preview and a retry. The default timeout is ten seconds. Pass the abort signal through to the provider. Cancellation cannot recall text already delivered.

The callback and data contract belong to this independent concept. They make no assumptions about Wren's internal API.
