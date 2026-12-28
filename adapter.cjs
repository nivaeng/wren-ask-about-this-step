/* Shared by the browser demo and the Node.js host example. */
const StepTutor = ((flow) => {
  'use strict';

  // A host supplies a trusted function. Its returned text can choose a format only.
  const allowed = new Set(['hint', 'graph', 'rule', 'example', 'clarify']);
  const localProvider = async ({ question }) => flow.route(question);
  const stale = Object.freeze({ status: 'stale' });

  function createTutor({ read, provider = localProvider, timeoutMs = 4000 }) {
    if (typeof read !== 'function' || typeof provider !== 'function')
      throw new TypeError('Supply a current-selection reader and a provider function.');
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000)
      throw new RangeError('Choose a timeout from 1 to 60000 milliseconds.');

    let generation = 0;
    let active;
    function cancel() {
      generation++;
      active?.abort();
      active = undefined;
    }

    function prepare(question) {
      cancel();
      const ticket = generation;
      if (typeof question !== 'string' || !question.trim() || question.length > 200)
        throw new TypeError('Use a question of 1 through 200 characters.');
      const { note, selected } = read();
      if (
        !note ||
        typeof note.id !== 'string' ||
        !note.id.trim() ||
        !Number.isSafeInteger(note.revision) ||
        note.revision < 0 ||
        typeof note.text !== 'string' ||
        !flow.IDS.includes(selected)
      )
        throw new TypeError('Select a typed step with a stable note ID and revision.');

      const snapshot = flow.extract(note, selected);
      // The frozen preview is the entire provider payload. IDs and camera state stay local.
      const preview = Object.freeze({ revision: snapshot.revision, question, lines: snapshot.lines });
      let used = false;
      function current() {
        if (ticket !== generation) return false;
        try {
          const live = read();
          return flow.isCurrent(snapshot, live.note, live.selected);
        } catch {
          return false;
        } // A closed or malformed note invalidates the result.
      }

      async function ask() {
        if (used) return { status: 'spent' };
        used = true;
        if (!current()) return stale;
        const check = flow.check(snapshot);
        if (check.state !== 'revisit') return { status: check.state, check };

        const controller = new AbortController();
        active = controller;
        const { signal } = controller;
        const stopped = new Promise((resolve) =>
          signal.addEventListener('abort', () => resolve(null), { once: true }),
        );
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let choice;
        try {
          choice = await Promise.race([stopped, provider(preview, { signal })]);
        } catch {
          // Never forward free text, thrown details or a provider's claim of correctness.
          choice = null;
        } finally {
          clearTimeout(timer);
          if (active === controller) active = undefined;
        }
        if (!current()) return stale;
        const accepted = !signal.aborted && allowed.has(choice);
        return {
          status: 'revisit',
          check,
          format: accepted ? choice : flow.route(question),
          via: !accepted ? 'fallback' : provider === localProvider ? 'local' : 'provider',
        };
      }
      return Object.freeze({ preview, ask });
    }
    return Object.freeze({ prepare, cancel });
  }

  return { createTutor, localProvider };
})(typeof module !== 'undefined' && module.exports ? require('./workflow.js') : StepFlow);
if (typeof module !== 'undefined' && module.exports) module.exports = StepTutor;
