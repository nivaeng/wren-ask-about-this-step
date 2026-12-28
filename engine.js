/* Exact single-variable polynomial checks for the offline example. */
const StepEngine = (() => {
  'use strict';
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
  // Find a product as the student actually wrote it. A split is safe only
  // when both factors depend on x and their product equals the entire source.
  function factors(expression, polynomial) {
    let depth = 0;
    for (let i = 0; i < expression.length; i++) {
      const char = expression[i];
      const explicit = '*×·⋅'.includes(char);
      if (i > 0 && depth === 0 && (explicit || char === '(' || /[xX]/.test(char))) {
        const left = expression.slice(0, i).trim();
        const right = expression.slice(i + (explicit ? 1 : 0)).trim();
        if (/[xX]/.test(left) && /[xX]/.test(right)) {
          try {
            const u = parse(left),
              v = parse(right);
            if (u.length > 1 && v.length > 1 && same(multiply(u, v), polynomial)) {
              return { left, right, u, v };
            }
          } catch (error) {
            if (!(error instanceof InputError)) throw error;
          }
        }
      }
      if (char === '(') depth++;
      if (char === ')') depth--;
    }
    return null;
  }

  function composition(expression, p) {
    const m = /^\s*\((.*)\)\s*\^\s*(\d+)\s*$/.exec(compact(expression));
    if (!m || +m[2] < 2) return null;
    try {
      const inner = parse(m[1]);
      if (inner.length < 2 || !same(parse('(' + m[1] + ')^' + m[2]), p)) return null;
      if (same(derivative(inner), [ONE])) return null;
      return {
        focus: expression.slice(expression.indexOf('(') + 1, expression.lastIndexOf(')')).trim(),
      };
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return null;
    }
  }

  function diagnose(fn, p, q, answer) {
    const product = factors(fn, p);
    if (product) {
      const { left, right, u, v } = product;
      const first = multiply(derivative(u), v);
      const second = multiply(u, derivative(v));
      if (same(q, first) || same(q, second)) {
        const [done, missing] = same(q, first) ? [left, right] : [right, left];
        return {
          hint:
            'You differentiated ' +
            done +
            '. What term do you get if you keep ' +
            done +
            ' and differentiate ' +
            missing +
            '?',
          focus: missing,
        };
      }
      if (same(q, multiply(derivative(u), derivative(v)))) {
        return {
          hint: 'You multiplied the two derivatives. How could you let one factor change at a time?',
        };
      }
      return { hint: 'Both factors change with x. Have you included a term for each one?' };
    }
    if (p.length === 1)
      return { hint: 'The function stays constant. What is the slope of a horizontal line?' };
    if (same(q, p))
      return { hint: 'This still gives the value of the function. What would give its slope?' };
    const nested = composition(fn, p);
    if (nested)
      return {
        hint:
          'The inside of the power is ' +
          nested.focus +
          '. How does its derivative enter the chain rule?',
        focus: nested.focus,
      };
    let degree = Math.max(answer.length, q.length) - 1;
    while (degree > 0 && equals(answer[degree] || ZERO, q[degree] || ZERO)) degree--;
    if (degree >= p.length)
      return {
        hint: 'Check the highest power of x. What should happen to its exponent when you differentiate?',
      };
    if (degree === 0)
      return {
        hint: 'Check the constant in your derivative. What slope comes from the linear term of the original function?',
      };
    if (!(answer[degree] || ZERO)[0])
      return {
        hint:
          'Which term of the original could have produced the ' +
          (degree === 1 ? 'x' : 'x' + toSup(degree)) +
          ' term in your derivative?',
      };
    return {
      hint:
        'Look at the x' +
        toSup(degree + 1) +
        ' term after expanding. What happens to its coefficient and exponent?',
    };
  }

  function analyze(fn, attempt) {
    let p, answer, q;
    try {
      p = parse(fn);
      answer = derivative(p);
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return { state: 'unsupported', line: 1, message: error.message };
    }
    try {
      q = parse(attempt);
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return { state: 'unsupported', line: 2, message: error.message };
    }
    if (same(q, answer)) return { state: 'verified', normalized: format(answer) };
    try {
      return { state: 'revisit', ...diagnose(fn, p, q, answer) };
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return {
        state: 'revisit',
        hint: 'Try expanding the original expression, then check the powers one by one.',
      };
    }
  }

  function start(fn) {
    try {
      const p = parse(fn);
      if (factors(fn, p)) return { hint: 'This is a product. Which two factors change as x changes?' };
      const nested = composition(fn, p);
      if (nested)
        return {
          hint: 'Start with the outer power. What expression is inside it?',
          focus: nested.focus,
        };
      if (p.length === 1) return { hint: 'What slope does a constant function have?' };
      return {
        hint: 'Start with the highest power of x. How does its exponent change when you differentiate?',
      };
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return { error: error.message };
    }
  }

  return Object.freeze({ analyze, start, parse, format, same, derivative });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StepEngine;
