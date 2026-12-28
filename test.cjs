'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const math = require('./engine.js');
const selection = require('./selection.js');
const tutor = require('./tutor.js');
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const state = (fn, attempt) => math.analyze(fn, attempt).state;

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
  const display = '1 + '.repeat(35) + '1';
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
test('generated parser inputs are rejected or round-trip through exact coefficients', () => {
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
    const parsed = math.parse(input);
    const printed = math.format(parsed);
    assert.equal(math.same(parsed, math.parse(printed)), true, input);
  }
});

const getHint = (text, line = 2) =>
  tutor.requestHint(selection.capture({ id: 'exercise', revision: 1, text }, line).preview);

test('the original test gives one question and identifies the missing factor', () => {
  const result = getHint('f(x) = x²(x − 3)\nf′(x) = 2x(x − 3)');
  assert.equal(result.kind, 'hint');
  assert.equal(result.focus, '(x − 3)');
  assert.match(result.message, /differentiated x²/);
  assert.match(result.message, /\?$/);
  assert.doesNotMatch(result.message, /3x²|3x\(x|\+ x²/);
});

test('changing the omitted product term reverses the hint and underline', () => {
  const problem = 'g(x) = (2x+3)(x−5)\ng′(x) = ';
  const first = getHint(problem + '2(x−5)');
  const second = getHint(problem + '2x+3');
  assert.equal(first.focus, '(x−5)');
  assert.equal(second.focus, '(2x+3)');
  assert.notEqual(first.message, second.message);
  assert.equal(getHint(problem + '4x−7').kind, 'verified');
  assert.equal(getHint(problem + '2(x−5)+(2x+3)').kind, 'verified');
});

test('a repeated derivative line is checked against its own function', () => {
  const text = 'f(x) = x²(x−3)\nf′(x) = 2x(x−3)\n\nf(x) = (2/3)x³−3x²\nf′(x) = 2x(x−3)';
  assert.equal(getHint(text, 2).kind, 'hint');
  assert.equal(getHint(text, 5).kind, 'verified');
});

test('parameterized product mistakes are diagnosed across two changing factors', () => {
  for (let a = 2; a < 10; a++)
    for (let b = 1; b < 10; b++) {
      const u = '(' + a + 'x+1)',
        v = '(x-' + b + ')';
      const problem = 'p(x)=' + u + v + "\np'(x)=";
      assert.equal(getHint(problem + a + v).focus, v);
      assert.equal(getHint(problem + u).focus, u);
      assert.equal(getHint(problem + a + v + '+' + u).kind, 'verified');
    }
});

test('a source alone supports a starting hint without exposing the attempted answer', () => {
  const hint = getHint('f(x) = x²(x-3)\nf′(x) = 10000', 1);
  assert.equal(hint.kind, 'hint');
  assert.match(hint.message, /product/);
  assert.doesNotMatch(hint.message, /10000/);
});

test('non-product work has its own explanation and exact check', () => {
  const text = 'k(x) = (5x − 2)^4\nk′(x) = ';
  assert.equal(getHint(text + '4(5x−2)^3').focus, '5x − 2');
  assert.equal(getHint(text + '20(5x−2)^3').kind, 'verified');
  assert.match(getHint('f(x) = 3x³ + x\nf′(x) = 9x²').message, /constant/);
  assert.equal(getHint('f(x) = 9\nf′(x) = 0').kind, 'verified');
  assert.equal(getHint('f(x) = sin(x)\nf′(x) = cos(x)').kind, 'unsupported');
  assert.equal(getHint('notes go here', 1).kind, 'unsupported');
});

test('the portable page includes current code and local fonts, with networking disabled', () => {
  const html = read('index.html');
  for (const name of ['selection.js', 'engine.js', 'tutor.js', 'ui.js', 'styles.css'])
    assert.ok(html.includes(read(name)), name);
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of read('ui.js').matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(ids.includes(id), id);
  assert.equal(html.match(/data:font\/woff2;base64,/g).length, 3);
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(
    html,
    /<script\s+src=|<link\s|fetch\s*\(|XMLHttpRequest\b|localStorage|\beval\s*\(|innerHTML/,
  );
  assert.doesNotMatch(html, /Play demo|Pan away|How it works|Next example|Local classifier/);
});
