// Produce one offline, distributable page with its font notices included.
const fs = require('node:fs');
const path = require('node:path');
const read = (name, format = 'utf8') => fs.readFileSync(path.join(__dirname, name), format);
let html = read('index.template.html');
const faces = { caveat: '400 700', 'dm-sans': '100 1000', fraunces: '100 900' };
const fonts = Object.entries(faces)
  .map(([name, weights]) => {
    const data = read('fonts/' + name + '.woff2', 'base64');
    const license = read('fonts/' + name + '-OFL.txt');
    return (
      '/* ' +
      license +
      ' */\n@font-face{font-family:' +
      name +
      ';font-weight:' +
      weights +
      ';font-display:swap;src:url(data:font/woff2;base64,' +
      data +
      ') format("woff2")}'
    );
  })
  .join('\n');
const parts = {
  FONTS: fonts,
  CSS: read('styles.css'),
  SELECTION: read('selection.js'),
  ENGINE: read('engine.js'),
  TUTOR: read('tutor.js'),
  UI: read('ui.js'),
};
for (const [key, content] of Object.entries(parts)) {
  const marker = '/* ' + key + ' */';
  if (html.split(marker).length !== 2) throw new Error('Expected one ' + key + ' slot');
  html = html.replace(marker, () => content);
}
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html built (' + Buffer.byteLength(html) + ' bytes).');
