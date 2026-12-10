// node clients/franges.test.mjs — franges del calendari i moure encàrrecs.
import assert from 'node:assert';
import { blockAt, rebuildDay, movedTime } from './franges.js';

const D = '2026-12-14';
let b = rebuildDay([], D, 12, 9, 'off');
assert.deepStrictEqual(b, [{ day: D, start_hour: 9, end_hour: 13, kind: 'off' }]);
assert.strictEqual(blockAt(b, D, 12).kind, 'off');
assert.strictEqual(blockAt(b, D, 13), null);
assert.strictEqual(blockAt(b, D, null), null);
assert.strictEqual(blockAt(b, '2026-12-15', 10), null);
// Groc al mig d'una franja vermella: queda partida en tres.
b = rebuildDay(b, D, 10, 11, 'reply');
assert.deepStrictEqual(b.map((x) => [x.start_hour, x.end_hour, x.kind]), [[9, 10, 'off'], [10, 12, 'reply'], [12, 13, 'off']]);
// Treure la marca d'unes hores.
b = rebuildDay(b, D, 9, 10, null);
assert.deepStrictEqual(b.map((x) => [x.start_hour, x.end_hour, x.kind]), [[11, 12, 'reply'], [12, 13, 'off']]);
// Les seguides del mateix tipus s'ajunten; els altres dies no es toquen.
b = rebuildDay([...b, { day: '2026-12-15', start_hour: 8, end_hour: 9, kind: 'off' }], D, 12, 14, 'reply');
assert.deepStrictEqual(b, [{ day: D, start_hour: 11, end_hour: 15, kind: 'reply' }]);

assert.strictEqual(movedTime('17:30:00', 10), '10:30:00');
assert.strictEqual(movedTime(null, 9), '09:00:00');
assert.strictEqual(movedTime('17:30:00', null), null);
console.log('ok franges');
