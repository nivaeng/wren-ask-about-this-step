/* Check my step — local math engine. No eval, input uploads or numerical sampling for grades. */
const StepEngine = (() => {
  'use strict';
  const DEMOS = [
    { id: 'product', name: 'Product rule', fn: 'x^2(x-3)', attempt: '2x(x-3)', probes: [3, 1, -1, 2] },
    { id: 'chain', name: 'Chain rule', fn: '(3x+2)^3', attempt: '3(3x+2)^2', probes: [0, 1, -1] },
    { id: 'power', name: 'Power rule', fn: '2x^3-4x+1', attempt: '6x^2-4x', probes: [0, 2, -1, 1] },
  ];
  class InputError extends Error {}
  const reject = (msg) => {
    throw new InputError(msg);
  };
  const MAX = 24,
    LIMIT = 1n << 512n;
  function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a < 0n ? -a : a;
  }
  function rational(num, den = 1n) {
    if (!den) reject('Division by zero is undefined. Change the denominator.');
    if (den < 0n) {
      num = -num;
      den = -den;
    }
    const g = gcd(num, den);
    num /= g;
    den /= g;
    if (num >= LIMIT || num <= -LIMIT || den >= LIMIT)
      reject('That number gets too large for this demo. Try a smaller coefficient.');
    return [num, den];
  }
  const ZERO = rational(0n),
    ONE = rational(1n);
  const plus = (a, b) => rational(a[0] * b[1] + a[1] * b[0], a[1] * b[1]);
  const minus = (a) => [-a[0], a[1]];
  const times = (a, b) => rational(a[0] * b[0], a[1] * b[1]);
  const inverse = (a) => rational(a[1], a[0]);
  const equals = (a, b) => a[0] === b[0] && a[1] === b[1];
  const toNumber = (a) => Number(a[0]) / Number(a[1]);
  const toString = (a) => String(a[0]) + (a[1] === 1n ? '' : '/' + String(a[1]));
  const map = (p, fn) => p.map(fn);
  const trim = (p) => {
    while (p.length > 1 && !p[p.length - 1][0]) p.pop();
    return p;
  };
  function add(a, b) {
    return trim(
      Array.from({ length: Math.max(a.length, b.length) }, (_, i) => plus(a[i] || ZERO, b[i] || ZERO)),
    );
  }
  const subtract = (a, b) => add(a, map(b, minus));
  function multiply(a, b) {
    if (a.length + b.length > MAX + 2) reject('Keep each polynomial at degree ' + MAX + ' or below.');
    const c = Array(a.length + b.length - 1).fill(ZERO);
    a.forEach((x, i) =>
      b.forEach((y, j) => {
        c[i + j] = plus(c[i + j], times(x, y));
      }),
    );
    return trim(c);
  }
  const derivative = (p) =>
    p.length === 1 ? [ZERO] : p.slice(1).map((n, i) => times(n, rational(BigInt(i + 1))));
  const same = (p, q) => p.length === q.length && p.every((n, i) => equals(n, q[i]));
  const valueAt = (p, x) => p.reduceRight((a, c) => plus(times(a, rational(BigInt(x))), c), ZERO);
  const approxAt = (p, x) => p.reduceRight((a, c) => a * x + toNumber(c), 0);
  const supers = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const toSup = (s) => String(s).replace(/[0-9]/g, (c) => supers[+c]);
  function compact(s) {
    return String(s)
      .replace(/[−–—]/g, '-')
      .replace(/[×·⋅]/g, '*')
      .replace(/÷/g, '/')
      .replace(/X/g, 'x')
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => '^' + [...s].map((c) => supers.indexOf(c)).join(''));
  }
  function display(s) {
    return compact(s)
      .trim()
      .replace(/\^(\d+)/g, (_, n) => toSup(n))
      .replace(/\s*\*\s*/g, ' · ')
      .replace(/\s*\+\s*/g, ' + ')
      .replace(/\s*-\s*/g, ' − ')
      .trim()
      .replace(/^− /, '−')
      .replace(/\( − /g, '(−');
  }
  function format(p) {
    const parts = [];
    for (let i = p.length - 1; i >= 0; i--) {
      const r = p[i];
      if (!r[0]) continue;
      const neg = r[0] < 0n;
      const n = neg ? minus(r) : r;
      let coeff = i && equals(n, ONE) ? '' : toString(n);
      if (i && n[1] !== 1n) coeff = '(' + coeff + ')';
      const term = coeff + (i ? (i === 1 ? 'x' : 'x' + toSup(i)) : '');
      parts.push((parts.length ? (neg ? ' − ' : ' + ') : neg ? '−' : '') + term);
    }
    return parts.join('') || '0';
  }
  function parse(raw) {
    if (typeof raw !== 'string') reject('Enter the right side of the equation.');
    if (raw.length > 240 || raw.replace(/\s/g, '').length > 100)
      reject('Use at most 100 characters per expression.');
    const s = compact(raw);
    if (!s.trim()) reject('Write an expression first.');
    const ts = s.match(/\d+(?:\.\d*)?|\.\d+|[^\s]/g) || [];
    if (ts.length > 80) reject('Try a shorter expression with fewer terms.');
    if (/[=]/.test(s)) reject('Enter only the expression to the right of the equals sign.');
    if (/[^0-9.x+*/^()\s-]/.test(s))
      reject(
        'I can check polynomials in x here. Other variables, roots and trig need a different checker.',
      );
    let k = 0;
    const peek = () => ts[k];
    const take = (t) => peek() === t && ++k;
    const isNum = (t) => typeof t === 'string' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(t);
    function atom() {
      if (take('x')) return [ZERO, ONE];
      if (take('(')) {
        const r = expr();
        if (!take(')')) reject('Finish the open parenthesis.');
        return r;
      }
      if (isNum(peek())) {
        const n = ts[k++],
          pair = n.split('.');
        if (n.length > 18) reject('Use a smaller number or a simple fraction.');
        return [rational(BigInt(pair.join('')), 10n ** BigInt((pair[1] || '').length))];
      }
      reject('Check the operators and parentheses. Try 2x(x-3) or 3x^2.');
    }
    function pow() {
      const a = atom();
      if (!take('^')) return a;
      if (!/^\d+$/.test(peek() || '') || +peek() > MAX)
        reject('Use a whole-number exponent from 0 through ' + MAX + '.');
      const n = +ts[k++];
      if (n === 0 && a.length === 1 && a[0][0] === 0n)
        reject('0^0 is ambiguous. Please rewrite this term.');
      if (peek() === '^') reject('Group nested powers with parentheses.');
      let p = [ONE];
      for (let i = 0; i < n; i++) p = multiply(p, a);
      return p;
    }
    function signed() {
      if (take('-')) return map(signed(), minus);
      if (take('+')) return signed();
      return pow();
    }
    function term() {
      let p = signed();
      while (k < ts.length) {
        if (take('*')) p = multiply(p, signed());
        else if (take('/')) {
          const q = signed();
          if (q.length !== 1) reject('Only division by a nonzero constant is supported.');
          if (peek() === 'x' || peek() === '(')
            reject(
              'Group the fraction first, for example (1/2)x or (x/2)x. Variable denominators are outside this demo.',
            );
          const inv = inverse(q[0]);
          p = p.map((v) => times(v, inv));
        } else if (peek() === '(' || peek() === 'x') p = multiply(p, signed());
        else break;
      }
      return p;
    }
    function expr() {
      let p = term();
      while (k < ts.length) {
        if (take('+')) p = add(p, term());
        else if (take('-')) p = subtract(p, term());
        else break;
      }
      return p;
    }
    const p = expr();
    if (k !== ts.length) reject('Check the spacing and parentheses. Use * between separate numbers.');
    return p;
  }
  const prepared = DEMOS.map((d) => ({ ...d, p: parse(d.fn), q: parse(d.attempt) }));
  const rules = {
    product: {
      title: 'Product rule',
      rule: '(uv)′ = u′v + uv′',
      text: 'Let one factor change at a time, then add those contributions.',
      ex: 'g(x) = x(x + 1)',
      worked: 'g′(x) = 1 · (x + 1) + x · 1',
      why: 'Your line includes the change in x². What does the change in (x − 3) contribute?',
    },
    chain: {
      title: 'Chain rule',
      rule: '[g(u(x))]′ = g′(u(x)) · u′(x)',
      text: 'Find the outside rate, then scale it by the rate of the inside expression.',
      ex: 'g(x) = (2x + 5)²',
      worked: 'g′(x) = 2(2x + 5) · 2',
      why: 'You differentiated the cube. How fast does the expression inside it change with x?',
    },
    power: {
      title: 'Power rule',
      rule: '(a · xⁿ)′ = a · n · xⁿ⁻¹',
      text: 'Differentiate each term separately. A constant has zero rate of change.',
      ex: 'g(x) = 4x² + 3x − 7',
      worked: 'g′(x) = 8x + 3',
      why: 'Look at the term −4x. Its slope stays the same everywhere. Does your line show that?',
    },
  };
  function explain(p, q, t, known) {
    const mode = known?.id || 'power';
    if (known && same(q, known.q)) return { tag: mode, hint: rules[mode].why };
    if (mode === 'product' && same(q, parse('x^2')))
      return {
        tag: mode,
        hint: 'You included the change in (x − 3). How does the changing x² factor affect the product?',
      };
    if (mode === 'product' && same(q, parse('2x')))
      return {
        tag: mode,
        hint: 'Multiplying just the two derivatives loses both original factors. What stays in place as each factor changes?',
      };
    if (same(q, p))
      return {
        tag: mode,
        hint: 'Your new line still describes the original function. What would describe its slope instead?',
      };
    if (p.length === 1)
      return {
        tag: 'power',
        hint: 'The function stays constant as x changes. What does its horizontal tangent tell you?',
      };
    if (known?.id === 'chain')
      return {
        tag: mode,
        hint: 'Separate the inner expression from the cube. Check the outside exponent and the inside rate in turn.',
      };
    if (known?.id === 'product')
      return {
        tag: mode,
        hint: 'Treat x² and (x − 3) as two moving parts. Check that each changes once while the other stays in place.',
      };
    let degree = Math.max(t.length, q.length) - 1;
    while (degree > 0 && equals(t[degree] || ZERO, q[degree] || ZERO)) degree--;
    if (degree === 0)
      return {
        tag: 'power',
        hint: 'Check the constant part of your derivative against the linear term of the expanded function. How does that term change?',
      };
    if (degree >= p.length)
      return {
        tag: 'power',
        hint: 'Compare the highest powers before and after differentiation. Should the degree have gone down?',
      };
    return {
      tag: 'power',
      hint:
        'Expand the function first. Look only at the x' +
        toSup(degree + 1) +
        ' term. What power and coefficient should it produce?',
    };
  }
  function analyze(fn, answer) {
    let p, q, t;
    try {
      p = parse(fn);
      t = derivative(p);
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      return { state: 'unsupported', line: 1, message: e.message };
    }
    try {
      q = parse(answer);
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      return { state: 'unsupported', line: 2, message: e.message };
    }
    if (same(q, t)) return { state: 'verified', normalized: format(q) };
    const known = prepared.find((d) => same(d.p, p));
    const why = explain(p, q, t, known);
    // A learner can enter a custom polynomial. Avoid a worked example with the same derivative.
    const { ex, worked } = rules[why.tag];
    const example =
      why.tag === 'power' && same(t, parse('8x+3'))
        ? { ex: 'g(x) = 5x³ − x', worked: 'g′(x) = 15x² − 1' }
        : { ex, worked };
    return { state: 'revisit', ...why, example, proof: counterexample(p, q, t, known?.probes || []) };
  }
  function counterexample(p, q, t, first) {
    // The grade is already known via exact coefficient equality. A point is for teaching only.
    try {
      const probes = [
        ...first,
        0,
        1,
        -1,
        2,
        -2,
        3,
        -3,
        4,
        -4,
        5,
        -5,
        6,
        -6,
        7,
        -7,
        8,
        -8,
        9,
        -9,
        10,
        -10,
        11,
        -11,
        12,
        -12,
      ];
      const x = probes.find((n) => !equals(valueAt(t, n), valueAt(q, n)));
      if (x === undefined) return null;
      const y = approxAt(p, x),
        slope = toNumber(valueAt(q, x)),
        actual = toNumber(valueAt(t, x));
      if (
        Math.abs(actual - slope) < 1e-9 ||
        Math.max(Math.abs(slope), Math.abs(actual), Math.abs(y)) > 1e7
      )
        return null;
      const radius = 0.62;
      const path = Array.from({ length: 81 }, (_, i) => {
        const z = x + (radius * (i - 40)) / 40;
        return [z, approxAt(p, z)];
      });
      const segment = [-1, 1].map((d) => [x + radius * d, y + slope * d * radius]);
      const ys = path.concat(segment).map((a) => a[1]);
      const min = Math.min(...ys),
        max = Math.max(...ys);
      if (
        !Number.isFinite(max - min) ||
        max - min < 1e-9 ||
        (Math.abs(actual - slope) * radius) / (max - min) < 0.025
      )
        return null;
      const scale = ([z, v]) => [
        +(160 + ((z - x) * 140) / radius).toFixed(2),
        +(114 - ((v - min) * 96) / (max - min)).toFixed(2),
      ];
      return {
        x,
        slope: toString(valueAt(q, x)),
        point: scale([x, y]),
        curve: path.map(scale),
        line: segment.map(scale),
      };
    } catch (e) {
      if (e instanceof InputError) return null;
      throw e;
    }
  }
  return { DEMOS, rules, analyze, display, compact, format, parse, derivative, same };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StepEngine;
