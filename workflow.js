/* Plain-text whiteboard contract, independent of camera, OCR or any external product. */
const StepFlow = ((math) => {
  'use strict';
  const PREFIX = Object.freeze(['f(x) = ', 'f′(x) = ']);
  const IDS = Object.freeze(['function', 'attempt']);
  function createNote(caseId = 'product') {
    const d = math.DEMOS.find((row) => row.id === caseId);
    if (!d) throw Error('Unknown example');
    return Object.freeze({
      id: 'calculus-' + d.id,
      revision: 1,
      text: PREFIX[0] + math.display(d.fn) + '\n' + PREFIX[1] + math.display(d.attempt),
    });
  }
  function lineText(note) {
    const lines = note.text.split('\n');
    if (
      lines.length !== 2 ||
      lines.some((line, i) => !line.startsWith(PREFIX[i]) || !line.slice(PREFIX[i].length).trim())
    ) {
      throw Error('Select one complete function and its proposed derivative.');
    }
    return lines;
  }
  function extract(note, target = 'attempt') {
    const raw = lineText(note);
    const i = IDS.indexOf(target);
    if (i === -1) throw Error('The selected line is missing.');
    const lines = raw.slice(0, i + 1).map((text, j) =>
      Object.freeze({
        id: IDS[j],
        role: j === i ? 'selected' : 'source',
        text,
      }),
    );
    return Object.freeze({
      noteId: note.id,
      revision: note.revision,
      selected: target,
      lines: Object.freeze(lines),
    });
  }
  function check(context) {
    if (context.selected === 'function') {
      return {
        state: 'source',
        message: 'This is the original function. Select line 2 to compare your derivative with it.',
      };
    }
    const [src, attempt] = context.lines;
    if (
      !src ||
      !attempt ||
      src.id !== 'function' ||
      attempt.id !== 'attempt' ||
      !src.text.startsWith(PREFIX[0]) ||
      !attempt.text.startsWith(PREFIX[1])
    ) {
      return {
        state: 'unsupported',
        message: 'Pin both the original function and the line you want to check.',
      };
    }
    return math.analyze(src.text.slice(PREFIX[0].length), attempt.text.slice(PREFIX[1].length));
  }
  function isCurrent(context, note, selected) {
    if (
      context.noteId !== note.id ||
      context.revision !== note.revision ||
      context.selected !== selected
    )
      return false;
    const current = extract(note, selected);
    return (
      current.lines.length === context.lines.length &&
      current.lines.every((row, i) => row.text === context.lines[i].text)
    );
  }
  function revise(note, context, answer) {
    if (!isCurrent(context, note, context.selected))
      throw Error('The note changed. Select the line again before editing.');
    const i = IDS.indexOf(context.selected);
    if (typeof answer !== 'string' || /[\r\n]/.test(answer))
      throw Error('Enter one expression on this line.');
    // Validate before display formatting, then validate the stored text to avoid ambiguous edits.
    const typed = math.parse(answer);
    const display = math.display(answer);
    const stored = math.parse(display);
    if (!math.same(typed, stored))
      throw Error('Use explicit parentheses to keep the meaning of this expression.');
    const raw = lineText(note);
    raw[i] = PREFIX[i] + display;
    const updated = Object.freeze({ id: note.id, revision: note.revision + 1, text: raw.join('\n') });
    const analysis = check(extract(updated));
    if (analysis.state === 'unsupported') throw Error(analysis.message);
    return updated;
  }

  // A small, local multinomial Naive Bayes classifier. Handwritten training examples only.
  // It chooses a teaching format. It cannot issue a grade or return a worked answer.
  const training = {
    graph: [
      'show a graph',
      'can i visualize it',
      'draw the slope',
      'use a picture',
      'show me the curve',
      'what does the tangent look like',
      'plot the function',
      'i am a visual learner',
      'can i see the shape',
      'graph this point',
      'explain visually',
      'draw it on axes',
      'compare slopes on a graph',
      'make a sketch',
      'show a diagram',
      'i need a drawing',
      'see the tangent line',
      'help me picture it',
      'show me what that looks like visually',
      'illustrate the curve',
    ],
    example: [
      'show another example',
      'try a different problem',
      'give me something similar',
      'show a worked example',
      'can we use smaller numbers',
      'walk me through a different equation',
      'solve a simpler one',
      'i want to see an analogy',
      'show a parallel example',
      'give a practice question',
      'use an easier function',
      'demonstrate a similar case',
      'show another problem',
      'use a concrete example',
      'similar one with numbers',
      'solve an easier example',
      'other sample problem',
      'try an analogous example',
      'give me a demo with a simpler expression',
      'can i follow a worked sample',
    ],
    rule: [
      'what is the formula',
      'remind me of the rule',
      'which method applies',
      'how does the product rule work',
      'what law do i use',
      'state the identity',
      'explain the chain rule',
      'can i see the general pattern',
      'what principle applies',
      'explain the theory',
      'show the general formula',
      'help with the power rule',
      'what is the derivative rule',
      'what is the equation for this rule',
      'give the definition',
      'which theorem',
      'what general method',
      'tell me the formula',
      'remind me of the steps for differentiation',
      'what technique should i apply',
    ],
    hint: [
      'give me a small hint',
      'point me in the right direction',
      'please do not solve it',
      'why is it wrong',
      'what am i missing',
      'where did i go wrong',
      'i am stuck',
      'a small nudge',
      'can i have a clue',
      'ask me a question',
      'what should i check',
      'help me start',
      'why is my answer off',
      'what is the mistake',
      'where is my error',
      'check my reasoning',
      'just a hint no answer',
      'which part is missing',
      'did i miss a term',
      'give me a clue about the slip',
    ],
  };
  const labels = Object.keys(training);
  // Same subject words in every class so the format matters more than the exercise.
  const stems = {
    graph: ['draw the', 'visualize the', 'plot the'],
    example: ['a similar example for the', 'work through another problem using the', 'demonstrate the'],
    rule: ['state the', 'give the formula for the', 'explain the general pattern of the'],
    hint: ['a nudge for the', 'where am i stuck on the', 'point out what i missed in the'],
  };
  for (const label of labels)
    for (const stem of stems[label])
      for (const topic of ['product', 'chain', 'power']) {
        training[label].push(stem + ' ' + topic + ' rule');
      }
  const trainingSize = labels.reduce((acc, label) => acc + training[label].length, 0);
  const stop = new Set(
    'a about am an and another are as at be can chain could did do does exact explain for give have help here how i in is it just let like may me much my need no now of on one only part please power product really see should show some something still tell that the there these they this through to trying use want we what where will with would you your'.split(
      ' ',
    ),
  );
  const tokens = (text) =>
    (
      String(text)
        .toLowerCase()
        .match(/[a-z]+/g) || []
    )
      .map((s) =>
        s
          .replace(
            /(graph|example|rule|slope|tangent|picture|formula|curve|plot|hint|sketch|line|number|diagram|method|theorem|question|problem|mistake|clue|error)s$/,
            '$1',
          )
          .replace(/^visual(ize|ly|ization|ise)?$/, 'visual')
          .replace(/^graph(ical|ically|ing)?$/, 'graph')
          .replace(/^plott(ing|ed)$/, 'plot'),
      )
      .filter((w) => !stop.has(w));
  const vocab = new Set();
  const corpus = Object.fromEntries(
    labels.map((label) => {
      const freq = new Map();
      const words = training[label].flatMap(tokens);
      for (const w of words) {
        vocab.add(w);
        freq.set(w, 1 + (freq.get(w) || 0));
      }
      return [label, { freq, total: words.length }];
    }),
  );
  function route(text) {
    const request = String(text).slice(0, 200).toLowerCase();
    // Do not guess between two explicit choices. The student can pick a format directly.
    const named = labels.filter((label) => new RegExp('\\b' + label + 's?\\b').test(request));
    if (named.length > 1 && /\b(and|or|versus|vs)\b/.test(request)) return 'clarify';
    // References to the pinned line are context, not requests to draw a line.
    const cleaned = request.replace(
      /\b(?:(?:first|second|1st|2nd) (?:line|step)|(?:line|step) (?:one|two|1|2))\b/g,
      ' ',
    );
    if (
      cleaned !== request &&
      !named.length &&
      /\b(check|explain|right|correct|wrong|why|stuck)\b/.test(cleaned) &&
      !/\b(draw|plot|visual|similar|diagram|sketch)\b/.test(cleaned)
    )
      return 'hint';
    const all = tokens(cleaned);
    const words = all.filter((w) => vocab.has(w));
    if (!words.length || words.length < 0.16 * all.length) return 'clarify';
    if (words.length === 1 && words[0] === 'rule') return 'rule';
    const scores = labels
      .map((label) => {
        const { freq, total } = corpus[label];
        const score = words.reduce(
          (s, w) => s + Math.log(((freq.get(w) || 0) + 0.35) / (total + 0.35 * vocab.size)),
          0,
        );
        return { label, score };
      })
      .sort((a, b) => b.score - a.score);
    if (scores[0].score - scores[1].score < 0.5) return 'clarify';
    return scores[0].label;
  }
  return { PREFIX, IDS, createNote, extract, check, revise, isCurrent, route, labels, trainingSize };
})(typeof module !== 'undefined' && module.exports ? require('./engine.js') : StepEngine);
if (typeof module !== 'undefined' && module.exports) module.exports = StepFlow;
