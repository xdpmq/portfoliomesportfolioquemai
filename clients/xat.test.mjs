// node clients/xat.test.mjs — funcions pures del xat.
import assert from 'node:assert';
import { safeName, filePath, isImage, fmtSize, upsertMessage, messageKind } from './xat-utils.js';

assert.strictEqual(safeName('Referència final (v2).PNG'), 'Referencia-final-v2.PNG');
assert.strictEqual(safeName('../../etc/passwd'), 'etc-passwd');
assert.strictEqual(safeName(''), 'fitxer');
const pid = '20000000-0000-0000-0000-000000000001';
assert.strictEqual(filePath(pid, 'a b.jpg', 'r'), `${pid}/r-a-b.jpg`);
assert.ok(!filePath(pid, '../x/y.png').slice(pid.length + 1).includes('/'));
assert.ok(isImage({ type: 'image/png' }) && isImage({ name: 'x.JPG' }) && !isImage({ name: 'x.pdf', type: 'application/pdf' }));
assert.strictEqual(fmtSize(2048), '2 KB');
let l = upsertMessage([], { id: 2, created_at: '2026-01-02' });
l = upsertMessage(l, { id: 1, created_at: '2026-01-01' });
l = upsertMessage(l, { id: 2, created_at: '2026-01-02', approved_at: 'x' });
assert.deepStrictEqual(l.map((m) => m.id), [1, 2]);
assert.strictEqual(l[1].approved_at, 'x');
assert.strictEqual(messageKind({ isAdmin: true, delivery: true, files: [1] }), 'delivery');
assert.strictEqual(messageKind({ isAdmin: false, delivery: true, files: [1] }), 'reference');
assert.strictEqual(messageKind({ isAdmin: true, delivery: true, files: [] }), 'text');
console.log('ok xat');
