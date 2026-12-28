/*
 * Select text in one whiteboard object. No DOM, screenshot, tutor, or camera
 * dependency. Line numbers count hard breaks, including empty lines.
 */
const LineSelection = (() => {
  'use strict';

  function linesOf(text) {
    if (typeof text !== 'string') throw new TypeError('Expected note text.');
    const rows = [];
    let start = 0;
    function push(end) {
      rows.push(Object.freeze({ number: rows.length + 1, text: text.slice(start, end), start, end }));
    }
    for (const match of text.matchAll(/\r\n|[\n\r\u2028\u2029]/g)) {
      push(match.index);
      start = match.index + match[0].length;
    }
    push(text.length);
    return rows;
  }

  // Use the UTF-16 offsets an editor returns for a caret or half-open range.
  // Reject selections covering two rows instead of silently losing part of one.
  function lineAtRange(text, start, end = start) {
    if (
      typeof text !== 'string' ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end < start ||
      end > text.length
    )
      throw new RangeError('Invalid text range.');
    const row = linesOf(text).find((row) => start >= row.start && end <= row.end);
    if (!row || !row.text.trim()) throw new RangeError('Select part of one nonempty line.');
    return row.number;
  }

  // Read common typed function labels without changing the student's spelling.
  function equation(text) {
    const m = /^\s*([A-Za-z])\s*(['’′]?)\s*\(\s*([A-Za-z])\s*\)\s*=\s*(.*?)\s*$/u.exec(text);
    if (!m) return null;
    return { name: m[1], derivative: !!m[2], variable: m[3], expression: m[4] };
  }

  function sameFunction(a, b) {
    return !!a && !!b && a.name === b.name && a.variable === b.variable;
  }

  // Only infer a source inside a contiguous group of work on one function.
  // Never reach across a blank, a comment, another variable, or another problem.
  function findSource(rows, selected, target) {
    for (let i = selected.number - 2; i >= 0; i--) {
      const candidate = equation(rows[i].text);
      if (!sameFunction(candidate, target)) break;
      if (candidate.derivative) continue;
      const previous = i > 0 ? equation(rows[i - 1].text) : null;
      if (sameFunction(previous, target) && !previous.derivative) return { issue: 'ambiguous' };
      if (!candidate.expression) return { issue: 'missing' };
      return { source: rows[i] };
    }
    return { issue: 'missing' };
  }

  // No object IDs, author data, viewport, other questions or hidden fields go
  // to the tutor. Each serialized line is exactly what appears in the preview.
  function visible({ number, text }) {
    return Object.freeze({ number, text });
  }

  function capture(note, line) {
    if (
      !note ||
      typeof note.id !== 'string' ||
      !note.id.trim() ||
      !Number.isSafeInteger(note.revision) ||
      note.revision < 0
    ) {
      throw new TypeError('Select a saved revision of a text object.');
    }
    const rows = linesOf(note.text);
    if (!Number.isSafeInteger(line) || line < 1 || line > rows.length || !rows[line - 1].text.trim()) {
      throw new RangeError('Select a nonempty line.');
    }
    const selected = rows[line - 1];
    const target = equation(selected.text);
    const { source, issue } = target?.derivative ? findSource(rows, selected, target) : {};
    const preview = Object.freeze({
      selected: visible(selected),
      ...(source && { source: visible(source) }),
    });
    return Object.freeze({ preview, issue: issue || null, start: selected.start, end: selected.end });
  }

  // Keep the student's preview as the only input, even for an asynchronous host.
  function createSession({ read, requestHint, timeoutMs = 10000 }) {
    if (typeof read !== 'function' || typeof requestHint !== 'function') {
      throw new TypeError('A selection reader and hint provider are required.');
    }
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 60000) {
      throw new RangeError('Use a timeout between 1 and 60000 ms.');
    }
    let generation = 0;
    let active;
    const stale = Object.freeze({ status: 'stale' });

    function cancel() {
      generation++;
      const previous = active;
      active = undefined;
      previous?.abort();
    }

    function prepare() {
      cancel();
      const ticket = generation;
      const { note, line } = read();
      const { preview, issue } = capture(note, line);
      // Store primitives so in-place edits cannot mutate the snapshot.
      const { id, revision, text } = note;
      let asked = false;
      function isCurrent() {
        if (ticket !== generation) return false;
        try {
          const live = read();
          return (
            live.line === line &&
            live.note.id === id &&
            live.note.revision === revision &&
            live.note.text === text &&
            ticket === generation
          );
        } catch {
          return false;
        }
      }
      async function ask() {
        if (!isCurrent()) return stale;
        if (issue) return { status: 'needs-source', issue };
        if (asked) return { status: 'spent' };
        asked = true;
        const controller = new AbortController();
        const { signal } = controller;
        active = controller;
        const stopped = new Promise((resolve) =>
          signal.addEventListener('abort', () => resolve(null), { once: true }),
        );
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let response;
        try {
          response = await Promise.race([stopped, requestHint(preview, { signal })]);
        } catch {
          response = null;
        } finally {
          clearTimeout(timer);
          if (active === controller) active = undefined;
        }
        if (!isCurrent()) return stale;
        if (signal.aborted) return { status: 'timeout' };
        if (
          !response ||
          typeof response.message !== 'string' ||
          !response.message.trim() ||
          response.message.length > 600
        )
          return { status: 'unavailable' };
        return { status: 'ready', response };
      }
      return Object.freeze({ preview, issue, isCurrent, ask });
    }

    return Object.freeze({ prepare, cancel });
  }
  return Object.freeze({ linesOf, lineAtRange, equation, capture, createSession });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LineSelection;
