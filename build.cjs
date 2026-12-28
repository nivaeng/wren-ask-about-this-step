const fs = require('node:fs');
const path = require('node:path');
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf-8');
let html = read('index.template.html');
for (const [key, name] of Object.entries({
  CSS: 'styles.css',
  ENGINE: 'engine.js',
  WORKFLOW: 'workflow.js',
  ADAPTER: 'adapter.cjs',
  UI: 'ui.js',
})) {
  const token = '/* ' + key + ' */';
  if (!html.includes(token)) throw Error('Missing ' + key + ' placeholder');
  html = html.replace(token, () => read(name));
}
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html built (' + Buffer.byteLength(html) + ' bytes).');
