'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const flow = require('./workflow.js');
const { createTutor } = require('./adapter.cjs');

function fixture(options = {}) {
  const state = { note: flow.createNote(), selected: 'attempt' };
  const tutor = createTutor({ read: () => state, ...options });
  return { state, tutor };
}

test('the default is a functioning offline classifier and an exact local check', async () => {
  const { tutor } = fixture();
  const job = tutor.prepare('Can I see this on a graph?');
  const result = await job.ask();
  assert.equal(result.via, 'local');
  assert.equal(result.format, 'graph');
  assert.equal(result.check.proof.x, 3);
  assert.equal(result.check.state, 'revisit');
});

test('the preview is frozen, minimal, and identical to the one-shot provider input', async () => {
  let calls = 0;
  const { state, tutor } = fixture({
    provider: async (input, { signal }) => {
      calls++;
      assert.equal(input, job.preview);
      assert.equal(signal.aborted, false);
      return 'rule';
    },
  });
  state.note = { ...state.note, id: 'private-id', author: 'private', view: { x: 200 } };
  const job = tutor.prepare('Which formula applies?');
  assert.equal(calls, 0);
  assert.deepEqual(job.preview, {
    revision: 1,
    question: 'Which formula applies?',
    lines: [
      { id: 'function', role: 'source', text: 'f(x) = x²(x − 3)' },
      { id: 'attempt', role: 'selected', text: 'f′(x) = 2x(x − 3)' },
    ],
  });
  assert.throws(() => {
    job.preview.lines[1].text = 'altered';
  }, TypeError);
  state.note.view.x = -1000;
  const response = await job.ask();
  assert.equal(response.via, 'provider');
  assert.equal(response.format, 'rule');
  assert.equal((await job.ask()).status, 'spent');
  assert.equal(calls, 1);
});

test('verified, unsupported and source-only selections never call the provider', async () => {
  let calls = 0;
  const { state, tutor } = fixture({
    provider: async () => {
      calls++;
    },
  });
  state.selected = 'function';
  assert.equal((await tutor.prepare('Hint?').ask()).status, 'source');
  state.selected = 'attempt';
  state.note = flow.revise(state.note, flow.extract(state.note), '3x(x-2)');
  assert.equal((await tutor.prepare('Check?').ask()).status, 'verified');
  state.note = { ...state.note, text: 'f(x) = sin(x)\nf′(x) = x' };
  assert.equal((await tutor.prepare('Check?').ask()).status, 'unsupported');
  assert.equal(calls, 0);
});

test('a stale preview is dropped before any handoff', async () => {
  let calls = 0;
  const { state, tutor } = fixture({
    provider: async () => {
      calls++;
    },
  });
  const job = tutor.prepare('Graph?');
  state.selected = 'function';
  assert.deepEqual(await job.ask(), { status: 'stale' });
  assert.equal(calls, 0);
});

test('a late answer is discarded after a revision, silently changed text, new note or closed editor', async () => {
  for (const change of [
    (s) => {
      s.note = { ...s.note, revision: 2 };
    },
    (s) => {
      s.note = { ...s.note, text: s.note.text.replace('2x', '5x') };
    },
    (s) => {
      s.note = { ...s.note, id: 'different' };
    },
    (s) => {
      s.note = null;
    },
    (s) => {
      s.selected = 'function';
    },
  ]) {
    let reply;
    const { state, tutor } = fixture({
      provider: () =>
        new Promise((resolve) => {
          reply = resolve;
        }),
    });
    const pending = tutor.prepare('Graph?').ask();
    change(state);
    reply('rule');
    assert.deepEqual(await pending, { status: 'stale' });
  }
});

test('a new question or explicit cancel aborts a pending turn, even on the same line', async () => {
  for (const abandon of [(t) => t.prepare('A hint?'), (t) => t.cancel()]) {
    let signal;
    const { tutor } = fixture({
      provider: (_, opts) => {
        signal = opts.signal;
        return new Promise(() => {});
      },
    });
    const pending = tutor.prepare('Graph?').ask();
    abandon(tutor);
    assert.equal(signal.aborted, true);
    assert.deepEqual(await pending, { status: 'stale' });
  }
});

test('free text, verdicts, exceptions and timeouts fall back locally without leaking details', async () => {
  for (const provider of [
    async () => 'verified',
    async () => ({ state: 'verified', hint: 'my private text' }),
    async () => {
      throw Error('my private text');
    },
    () => new Promise(() => {}),
  ]) {
    const { tutor } = fixture({ provider, timeoutMs: 15 });
    const response = await tutor.prepare('Can I see this on a graph?').ask();
    assert.equal(response.via, 'fallback');
    assert.equal(response.format, 'graph');
    assert.equal(response.check.state, 'revisit');
    assert.doesNotMatch(JSON.stringify(response), /my private text/);
  }
});

test('missing provenance, incomplete excerpts and oversized questions fail before a request', () => {
  const { state, tutor } = fixture();
  assert.throws(() => tutor.prepare('   '));
  assert.throws(() => tutor.prepare('x'.repeat(201)));
  state.note = { ...state.note, text: 'f(x) = x' };
  assert.throws(() => tutor.prepare('Why?'));
  state.note = { ...flow.createNote(), revision: NaN };
  assert.throws(() => tutor.prepare('Why?'));
});
