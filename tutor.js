/* The local tutor only sees the two preview fields. A host can supply its own
   requestHint(preview, {signal}) instead, with no change to selection.js. */
const OfflineTutor = ((lines, math) => {
  'use strict';

  const unsupported = (message) => ({ kind: 'unsupported', message });
  function requestHint({ selected, source }) {
    const attempt = lines.equation(selected.text);
    if (!attempt || attempt.variable.toLowerCase() !== 'x') {
      return unsupported(
        'This demo can give hints for polynomials in x. Select a line like f(x) = x² or its derivative.',
      );
    }
    if (!attempt.derivative) {
      const result = math.start(attempt.expression);
      if (result.error) return unsupported(result.error);
      return { kind: 'hint', message: result.hint, focus: result.focus };
    }
    const original = source && lines.equation(source.text);
    if (
      !original ||
      original.derivative ||
      original.name !== attempt.name ||
      original.variable !== attempt.variable
    ) {
      return unsupported('Place the matching function directly above this derivative.');
    }
    const result = math.analyze(original.expression, attempt.expression);
    if (result.state === 'unsupported') {
      const row = result.line === 1 ? source : selected;
      return unsupported('Check line ' + row.number + '. ' + result.message);
    }
    if (result.state === 'verified') {
      return {
        kind: 'verified',
        message: 'Line ' + selected.number + ' matches the derivative of line ' + source.number + '.',
      };
    }
    return { kind: 'hint', message: result.hint, focus: result.focus };
  }
  return { requestHint };
})(
  typeof module !== 'undefined' && module.exports ? require('./selection.js') : LineSelection,
  typeof module !== 'undefined' && module.exports ? require('./engine.js') : StepEngine,
);
if (typeof module !== 'undefined' && module.exports) module.exports = OfflineTutor;
