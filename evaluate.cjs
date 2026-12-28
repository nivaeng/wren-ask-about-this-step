/* Separate illustrative prompts, drafted after fixing the model and its thresholds.
 * This is a small synthetic smoke test, not a benchmark of real student language.
 */
const flow = require('./workflow.js');
const holdout = {
  graph: [
    'Overlay my slope on the original curve.',
    'Would a sketch make it clearer?',
    'Can we zoom in on where these lines touch?',
    'I learn by looking at pictures.',
    'Is there a way to show this graphically?',
    'Draw what is happening near three.',
    'Let me see both on the same axes.',
    'Can you plot this expression at x equals one?',
    'Does that line look tangent?',
    'Give me a visual explanation instead of words.',
  ],
  example: [
    'Could we do a simpler case next to this one?',
    'Work a similar derivative out for me.',
    'I would rather see a sample solution.',
    'Switch the numbers so I can try it myself.',
    'Is there an example with a different exponent?',
    'What would you do for another problem like mine?',
    'Could you demonstrate it on an easier polynomial?',
    'Walk me through an analogous calculation.',
    'Can you work out a toy version?',
    'Can we practice this on something else first?',
  ],
  rule: [
    'Which identity did we learn for that?',
    'What formula fits my setup?',
    'Generalize that method, please.',
    'Is there a named rule I have forgotten?',
    'What does the theorem say in symbols?',
    'Which technique applies to these factors?',
    'Can I review the theory first?',
    'Remind me what to memorize for these.',
    'What is the general pattern for composites?',
    'How should I apply the differentiation rule here?',
  ],
  hint: [
    'Point to the error without fixing it.',
    'Please hint at the next step.',
    'Which factor did I forget?',
    'Where did my reasoning break?',
    'A nudge is enough, thanks.',
    'I cannot tell why this failed.',
    'Which term am I missing here?',
    'Narrow it down to one mistake.',
    'Ask something that gets me unstuck.',
    'Give me the tiniest possible clue.',
  ],
  clarify: [
    'A graph or an example, whichever.',
    'Do I need a hint and a rule?',
    'Choose between an example and a graph.',
    'Maybe a rule or a hint would help.',
    'Hello there!',
    'Is it going to snow tonight?',
    'Can you translate this to French?',
    'Tell me a story about a blue whale.',
    'What are the rules of baseball?',
    'Could you graph stock prices?',
  ],
};
let total = 0,
  correct = 0,
  abstain = 0;
for (const [expected, prompts] of Object.entries(holdout)) {
  let n = 0;
  for (const prompt of prompts) {
    const result = flow.route(prompt);
    total++;
    if (result === expected) {
      n++;
      correct++;
    } else {
      if (result === 'clarify') abstain++;
      console.log('  Expected ' + expected + ', received ' + result + ' — ' + prompt);
    }
  }
  console.log(expected + ' ' + n + '/' + prompts.length);
}
console.log('Overall ' + correct + '/' + total + ' including correct clarification requests.');
console.log('Additional abstentions on in-domain inputs: ' + abstain + '.');
