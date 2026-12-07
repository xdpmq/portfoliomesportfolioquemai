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

// Orden por fecha y vídeos nuevos de creadores exclusivos.
const { sortClients } = require('./app.js');
const u = (id) => `https://youtu.be/${id}`;
const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb', C = 'ccccccccccc', N = 'nnnnnnnnnnn', H = 'hhhhhhhhhhh';
const cli = [{ nombre: 'X', exclusivo: true, ocultar: [u(H)], miniaturas: [{ video: u(A), fecha: '2026-12-07' }, { video: u(B), titulo: 'Mío' }, { titulo: 'Sin publicar', fecha: '2025-03-01' }, { video: u(C), fecha: '2025-06-01' }] }];
const y = { videos: { [A]: { fecha: '2025-01-01T00:00:00Z', titulo: 'Vídeo A' }, [B]: { fecha: '2024-01-01T00:00:00Z', titulo: 'Vídeo B' }, [N]: { fecha: '2026-01-01T00:00:00Z', titulo: 'Nuevo' }, [H]: { fecha: '2026-02-01T00:00:00Z', titulo: 'Oculto' } }, nuevos: { X: [N, A, H] } };
assert.deepStrictEqual(sortClients(cli, y)[0].miniaturas.map((v) => v.titulo), ['Nuevo', 'Sin publicar', 'Vídeo A', 'Mío', '']);
// Sin YouTube: la sin vídeo con fecha primero; el resto, orden del panel al revés.
assert.deepStrictEqual(sortClients(cli, null)[0].miniaturas.map((v) => v.titulo || ytId(v.video)), ['Sin publicar', C, 'Mío', A]);
console.log('ok orden');
