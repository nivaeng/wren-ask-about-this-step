'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { linesOf, lineAtRange, capture, createSession } = require('./selection.js');
const { requestHint } = require('./tutor.js');
const sample = 'f(x) = x²(x − 3)\nf′(x) = 2x(x − 3)';
const note = (text = sample) => ({ id: 'object-A', revision: 7, text });
function sessionFor(overrides = {}) {
  const state = { note: note(), line: 2 };
  const session = createSession({ read: () => state, requestHint, ...overrides });
  return { state, session };
}

test('one text object yields the exact visible pair, even if the viewport changes', () => {
  const a = note();
  const object = capture(a, 2);
  assert.deepEqual(object.preview, {
    selected: { number: 2, text: 'f′(x) = 2x(x − 3)' },
    source: { number: 1, text: 'f(x) = x²(x − 3)' },
  });
  assert.equal(a.text.slice(object.start, object.end), object.preview.selected.text);
  assert.ok(Object.isFrozen(object.preview));
  assert.throws(() => {
    object.preview.selected.text = 'wrong';
  }, TypeError);
  for (const camera of [
    { x: 13, y: -700, z: 0.01 },
    { x: -900, y: 0, z: 14 },
  ]) {
    assert.deepEqual(capture({ ...a, camera, author: 'student', hiddenNotes: 'private' }, 2), object);
  }
});

test('hard breaks including CRLF and Unicode separators preserve UTF-16 positions', () => {
  for (const br of ['\r\n', '\n', '\r', '\u2028', '\u2029']) {
    const source = '  g ( x )  =  x²   ';
    const attempt = " g' (x)  =   2x ";
    const text = ['📓 lab practice', '', source, attempt, ''].join(br);
    const rows = linesOf(text);
    assert.equal(rows.length, 5);
    for (const row of rows) assert.equal(text.slice(row.start, row.end), row.text);
    const first = text.indexOf("g'"),
      last = text.indexOf('2x') + 2;
    assert.equal(lineAtRange(text, first), 4);
    const selected = capture(note(text), lineAtRange(text, first, last));
    assert.equal(selected.preview.selected.text, attempt);
    assert.equal(selected.preview.source.text, source);
    assert.equal(requestHint(selected.preview).kind, 'verified');
  }
});

test('a blank line, missing ID, bad range, or selection crossing two lines cannot silently retarget', () => {
  for (const n of [-1, 0, 3, 99, '1', NaN, 1.5]) assert.throws(() => capture(note(), n));
  assert.throws(() => capture(note('x\n  '), 2));
  assert.throws(() => capture({ ...note(), revision: -1 }, 1));
  assert.throws(() => capture({ ...note(), id: '' }, 1));
  for (const pair of [
    [-1, 0],
    [4, 2],
    [0, sample.length],
    [0, 1000],
    [3.5, 4],
  ])
    assert.throws(() => lineAtRange(sample, ...pair));
  assert.throws(() => lineAtRange('f(x)=x\n\n', 7));
});

test('repeated text is resolved by position and never leaks adjacent work', () => {
  const text = [
    'private contact details',
    'f(x)=x²',
    "f'(x)=2x",
    '',
    'f(x)=x³',
    "f'(x)=2x",
    'later notes',
  ].join('\n');
  const selected = capture(note(text), lineAtRange(text, text.lastIndexOf("f'")));
  assert.equal(selected.preview.source.number, 5);
  assert.equal(selected.preview.selected.number, 6);
  assert.doesNotMatch(JSON.stringify(selected.preview), /private|later|x²|object-A/);
});

test('prior attempts may be skipped, but a blank, comment or unrelated function ends the group', () => {
  assert.equal(capture(note("f(x)=x²\nf'(x)=x\nf′(x)=2x"), 3).preview.source.number, 1);
  for (const middle of [
    '',
    'personal note',
    'f(t)=t',
    'F(x)=2x',
    'g(x)=x³',
    'g′(x)=2x',
    'continued...',
  ]) {
    const result = capture(note('f(x)=x²\n' + middle + '\nf′(x)=2x'), 3);
    assert.equal(result.issue, 'missing');
    assert.equal(result.preview.source, undefined);
  }
  assert.equal(capture(note("f(x)=x²\nf(x)=x³\nf'(x)=2x"), 3).issue, 'ambiguous');
  assert.equal(capture(note("f(x)=\nf'(x)=2x"), 2).issue, 'missing');
});

test('ambiguous and missing sources stop before any provider call', async () => {
  let calls = 0;
  const { state, session } = sessionFor({
    requestHint: () => {
      calls++;
    },
  });
  for (const text of ["f'(x)=2x", "f(x)=x²\nf(x)=x³\nf'(x)=2x"]) {
    state.note.text = text;
    state.line = linesOf(text).length;
    assert.equal((await session.prepare().ask()).status, 'needs-source');
  }
  assert.equal(calls, 0);
});

test('preview is the exact provider input, and one click produces one hint', async () => {
  let calls = 0,
    input;
  const { state, session } = sessionFor({
    requestHint: async (data) => {
      calls++;
      input = data;
      return { message: 'Check the other factor.' };
    },
  });
  const pending = session.prepare();
  state.note.camera = { y: 4000, zoom: 0.1 };
  assert.equal(calls, 0);
  const [response, repeated] = await Promise.all([pending.ask(), pending.ask()]);
  assert.equal(response.status, 'ready');
  assert.equal(input, pending.preview);
  assert.deepEqual(Object.keys(input), ['selected', 'source']);
  assert.equal(repeated.status, 'spent');
  assert.equal(calls, 1);
});

test('a changed editor before submission never calls the provider', async () => {
  let calls = 0;
  const { state, session } = sessionFor({
    requestHint: () => {
      calls++;
    },
  });
  const t = session.prepare();
  state.note.text = 'intro\n' + state.note.text;
  assert.equal((await t.ask()).status, 'stale');
  assert.equal(calls, 0);
});

test('edits to either line, another object, a new revision, or closing invalidate a late response', async () => {
  for (const change of [
    (s) => {
      s.line = 1;
    },
    (s) => {
      s.note.id = 'object-B';
    },
    (s) => {
      s.note.revision++;
    },
    (s) => {
      s.note.text = s.note.text.replace('x²', 'x³');
    },
    (s) => {
      s.note.text = s.note.text.replace('2x', '4x');
    },
    (s) => {
      s.note = null;
    },
    (s) => {
      s.note.text = 'extra\n' + s.note.text;
    },
  ]) {
    let resolve;
    const { state, session } = sessionFor({
      requestHint: () =>
        new Promise((r) => {
          resolve = r;
        }),
    });
    const turn = session.prepare();
    const pending = turn.ask();
    change(state);
    resolve({ message: 'Old hint' });
    assert.equal(turn.isCurrent(), false);
    assert.deepEqual(await pending, { status: 'stale' });
  }
});

test('selecting away and back or cancelling aborts the original turn, even with identical text', async () => {
  for (const switchAway of [true, false]) {
    let signal;
    const { state, session } = sessionFor({
      requestHint: (_, meta) => {
        signal = meta.signal;
        return new Promise(() => {});
      },
    });
    const pending = session.prepare().ask();
    if (switchAway) {
      state.line = 1;
      session.prepare();
      state.line = 2;
      session.prepare();
    } else session.cancel();
    assert.ok(signal.aborted);
    assert.equal((await pending).status, 'stale');
  }
});

test('provider failure, invalid output and timeout never become a hint', async () => {
  const cases = [
    [
      () => {
        throw Error('private diagnostics');
      },
      'unavailable',
    ],
    [() => null, 'unavailable'],
    [() => ({ message: '  ' }), 'unavailable'],
    [() => ({ message: 'x'.repeat(601) }), 'unavailable'],
    [() => new Promise(() => {}), 'timeout'],
  ];
  for (const [provider, status] of cases) {
    const { session } = sessionFor({ requestHint: provider, timeoutMs: 15 });
    assert.deepEqual(await session.prepare().ask(), { status });
  }
});

test('after editing a derivative the same selection yields a new verified result', async () => {
  const { state, session } = sessionFor();
  const wrong = session.prepare();
  assert.equal((await wrong.ask()).response.kind, 'hint');
  state.note.text = 'f(x) = x²(x − 3)\nf′(x) = 3x(x−2)';
  state.note.revision++;
  const fresh = session.prepare();
  assert.equal(wrong.isCurrent(), false);
  assert.equal((await fresh.ask()).response.kind, 'verified');
});
