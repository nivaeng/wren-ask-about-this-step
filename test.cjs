'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const math = require('./engine.js');
const flow = require('./workflow.js');
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const state = (fn, attempt) => math.analyze(fn, attempt).state;

test('one text object produces a precise two-line packet, independent of camera', () => {
  const note = flow.createNote();
  const packet = flow.extract(note);
  assert.equal(note.text, 'f(x) = x²(x − 3)\nf′(x) = 2x(x − 3)');
  assert.deepEqual(packet.lines, [
    { id: 'function', role: 'source', text: 'f(x) = x²(x − 3)' },
    { id: 'attempt', role: 'selected', text: 'f′(x) = 2x(x − 3)' },
  ]);
  for (const camera of [
    { x: 500, y: 200, z: 0.6 },
    { x: -4000, y: -600, z: 1.8 },
  ]) {
    const t = flow.extract({ ...note, camera, hiddenBackground: 'not selected', unrelated: 'private' });
    assert.deepEqual(packet, t);
    assert.deepEqual(flow.check(t), flow.check(packet));
  }
  assert.equal(flow.extract(note, 'function').lines.length, 1);
  assert.equal(flow.check(flow.extract(note, 'function')).state, 'source');
  assert.throws(() => {
    packet.lines[1].text = 'changed';
  }, TypeError);
  assert.throws(() => flow.extract({ ...note, text: 'only one line' }), /complete/);
  assert.throws(() => flow.extract(note, 'missing'), /missing/);
  assert.equal(flow.check({ ...packet, lines: packet.lines.slice(1) }).state, 'unsupported');
});
test('revise in place without silently reusing stale context', () => {
  const note = flow.createNote(),
    before = flow.extract(note);
  const start = flow.check(before);
  assert.equal(start.state, 'revisit');
  assert.ok(!('normalized' in start));
  assert.match(start.hint, /change in x²/);
  const next = flow.revise(note, before, '3x(x−2)');
  assert.equal(next.revision, 2);
  assert.equal(next.text, 'f(x) = x²(x − 3)\nf′(x) = 3x(x − 2)');
  assert.equal(flow.isCurrent(before, next, 'attempt'), false);
  assert.equal(flow.isCurrent(before, note, 'function'), false);
  assert.equal(flow.isCurrent(before, note, 'attempt'), true);
  assert.throws(() => flow.revise(next, before, '3x^2-6x'), /changed/);
  assert.deepEqual(flow.check(flow.extract(next)), { state: 'verified', normalized: '3x² − 6x' });
  assert.equal(flow.check(before).state, 'revisit');
});
test('editing the source updates the next check, including learner-defined functions', () => {
  let note = flow.createNote();
  note = flow.revise(note, flow.extract(note, 'function'), '4x^4 + (1/3)x^3 + 8');
  note = flow.revise(note, flow.extract(note), '16x^3+x^2');
  assert.equal(flow.check(flow.extract(note)).state, 'verified');
  assert.throws(() => flow.revise(note, flow.extract(note), 'x\n+1'), /one expression/);
  assert.throws(() => flow.revise(note, flow.extract(note), 'sin(x)'), /polynomial/);
});
test('accepted forms include unicode, grouped, expanded and equivalent decimal or rational answers', () => {
  for (const attempt of [
    '3x(x−2)',
    '3x^2-6x',
    '2x(x−3)+x²',
    '3·x·(x-2)',
    '3×X² − 6X',
    '(6x²-12x)/2',
    '(1/2)(6x^2-12x)',
    '3.00x²-6.000x',
  ]) {
    assert.equal(state('x²(x−3)', attempt), 'verified', attempt);
  }
  assert.equal(state('x³/3−(1/2)x²', 'x²−x'), 'verified');
  assert.equal(state('(.1+.2)x', '.3'), 'verified');
  assert.equal(state('5', '0'), 'verified');
  assert.equal(state('x', '1'), 'verified');
  assert.equal(state('-x^2', '-2x'), 'verified');
  assert.equal(state('(-x)^2', '2x'), 'verified');
});
test('the exact checker rejects wrong values even when a sample point happens to agree', () => {
  assert.equal(state('x²(x−3)', '2x(x-3)'), 'revisit');
  assert.equal(state('x²(x−3)', '3x^2-6x+0.00000000000001'), 'revisit');
  assert.equal(state('x²(x−3)', '3x(x−2)+x(x−1)(x−2)(x−3)'), 'revisit');
  assert.equal(state('x²(x−3)', '2x'), 'revisit');
  assert.equal(state('x²(x−3)', 'x^2'), 'revisit');
});
test('the sample graph is derived from the proposed line, not from the correct derivative', () => {
  const proof = math.analyze('x²(x−3)', '2x(x−3)').proof;
  assert.equal(proof.x, 3);
  assert.equal(proof.slope, '0');
  assert.equal(proof.line[0][1], proof.line[1][1]);
  assert.deepEqual(proof.point, proof.curve[40]);
  assert.notEqual(proof.curve[39][1], proof.curve[41][1]);
  for (const pair of proof.curve.concat(proof.line)) assert.ok(pair.every(Number.isFinite));
});
test('all example corrections and derivative styles check out', () => {
  for (const [index, answer] of ['3x(x-2)', '9(3x+2)^2', '6x²-4'].entries()) {
    const d = math.DEMOS[index],
      issue = math.analyze(d.fn, d.attempt);
    assert.equal(issue.state, 'revisit');
    assert.equal(issue.tag, d.id);
    assert.ok(issue.proof);
    assert.ok(issue.hint.endsWith('?'));
    assert.equal(state(d.fn, answer), 'verified');
  }
});
test('invalid, ambiguous, unrelated or excessive input never receives a fake verdict', () => {
  const invalid = [
    '',
    '(',
    ')',
    '1 2x',
    'x/(x-2)',
    '1/2x',
    'x/2x',
    'x/2(x+1)',
    '(x+2)/0',
    'x^-1',
    'x^2.5',
    'x^x',
    '4^2^2',
    '0^0',
    'x**3',
    'x+y',
    'sin(x)',
    'Infinity',
    'f(x)=3',
    'html',
    '<img onerror=prompt(1)>',
    'x;alert(1)',
    'x'.repeat(101),
    '(x^24)^24',
    'x^25',
    '12345678901234567890',
    '12345678901234567^24',
    'x+'.repeat(42) + '1',
  ];
  for (const raw of invalid) {
    const result = math.analyze('x²', raw);
    assert.equal(result.state, 'unsupported', raw);
    assert.equal(result.line, 2);
    assert.ok(result.message.length);
  }
  assert.equal(math.analyze('ln(x)', '1/x').line, 1);
  for (const raw of ['1/2x', 'x/2x'])
    assert.match(math.analyze('x²', raw).message, /Group the fraction/);
});
test('the highest permitted degree and long inputs stay bounded', () => {
  assert.equal(state('x^24', '24x^23'), 'verified');
  const long = Array.from({ length: 20 }, () => '(x)').join('');
  assert.equal(state(long, '20x^19'), 'verified');
  const display = math.display('1+'.repeat(35) + '1');
  assert.ok(display.length > 100);
  assert.equal(math.format(math.parse(display)), '36');
});
test('a polynomial suite covers 100 constructed derivatives and 100 near misses', () => {
  for (let i = 1; i <= 100; i++) {
    const a = (i % 7) + 1,
      b = (i % 11) + 1,
      c = (i % 5) + 1,
      n = (i % 8) + 2;
    const fn = a + 'x^' + n + '-' + b + 'x^2+' + c + 'x-17';
    const ans = a * n + 'x^' + (n - 1) + '-' + 2 * b + 'x+' + c;
    assert.equal(state(fn, ans), 'verified', fn);
    assert.equal(state(fn, ans + '+0.0000001'), 'revisit', fn);
  }
});
test('product and chain rule checks hold for 60 constructed cases each', () => {
  for (let i = 1; i <= 60; i++) {
    const a = (i % 5) + 1,
      b = (i % 9) + 1,
      n = (i % 6) + 2;
    const u = '(' + a + 'x+' + b + ')';
    assert.equal(state('x^' + n + u, n + 'x^' + (n - 1) + u + '+' + a + 'x^' + n), 'verified');
    assert.equal(state(u + '^' + n, n * a + u + '^' + (n - 1)), 'verified');
  }
});
test('a local classifier can only affect hint presentation', () => {
  const note = flow.createNote(),
    packet = flow.extract(note),
    before = flow.check(packet);
  const prompts = [
    ['Can I see this on a graph?', 'graph'],
    ['Remind me of the formula', 'rule'],
    ['Please give me another example', 'example'],
    ['Just a nudge', 'hint'],
    ['graph or rule', 'clarify'],
    ['', 'clarify'],
    ['undefined input!', 'clarify'],
  ];
  assert.equal(flow.trainingSize, 116);
  for (const [input, mode] of prompts) assert.equal(flow.route(input), mode);
  assert.deepEqual(flow.check(packet), before);
});
test('portable HTML is current, has unique IDs, uses no network, and includes all scripts', () => {
  const html = read('index.html');
  for (const name of ['styles.css', 'engine.js', 'workflow.js', 'adapter.cjs', 'ui.js'])
    assert.ok(html.includes(read(name)), name);
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of read('ui.js').matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(ids.includes(id), id);
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(
    html,
    /<script\s+src=|<link\s|fetch\s*\(|XMLHttpRequest\b|localStorage|\beval\s*\(/,
  );
});

test('a worked example changes if its answer would duplicate a custom derivative', () => {
  for (const fn of ['4x²+3x−7', '4x²+3x+100', '4x²+3x']) {
    assert.equal(math.analyze(fn, 'x').example.worked, 'g′(x) = 15x² − 1');
  }
});
test('bounded parser rejects malformed expressions or preserves the displayed meaning', () => {
  let seed = 721;
  function next(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  }
  const alphabet = 'xx0123456789+-*/.^()² ᵃ^²';
  for (let i = 0; i < 14000; i++) {
    const input = Array.from({ length: next(55) }, () => alphabet[next(alphabet.length)]).join('');
    const result = math.analyze('x^2(x-3)', input);
    if (result.state === 'unsupported') continue;
    assert.equal(math.same(math.parse(input), math.parse(math.display(input))), true, input);
  }
});

test('a reference to line 2 asks for help on that step, not a line drawing', () => {
  const q =
    'Is the second line on my page right? If not, give me one hint as a question. Please leave the answer for me to work out.';
  for (const phrase of [
    q,
    'Give me a hint about line 2',
    'What is wrong with line 2?',
    'Please explain the second line',
  ]) {
    assert.equal(flow.route(phrase), 'hint', phrase);
  }
  assert.equal(flow.route('Graph line 2'), 'graph');
  assert.equal(flow.route('Show me the tangent line'), 'graph');
});
