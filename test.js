// node test.js — comprueba el lector de enlaces de YouTube y el filtro de enlaces.
const assert = require('assert');
const { ytId, safeUrl, slug } = require('./app.js');

const id = 'dQw4w9WgXcQ';
for (const u of [
  `https://www.youtube.com/watch?v=${id}`,
  `https://youtube.com/watch?feature=share&v=${id}&t=10`,
  `https://youtu.be/${id}?si=abc`,
  `https://www.youtube.com/shorts/${id}`,
  `https://www.youtube.com/live/${id}`,
  `https://m.youtube.com/watch?v=${id}`,
]) assert.strictEqual(ytId(u), id, u);
assert.strictEqual(ytId('https://vimeo.com/123'), null);
assert.strictEqual(ytId(''), null);

assert.strictEqual(safeUrl('javascript:alert(1)'), '#');
assert.strictEqual(safeUrl('https://x.com/a?b=1&c=2'), 'https://x.com/a?b=1&amp;c=2');
assert.strictEqual(slug('La Forja Gaming!'), 'la-forja-gaming');
console.log('ok');
