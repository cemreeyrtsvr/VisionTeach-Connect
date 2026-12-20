// Self-check of the security-critical flows: answer key never reaches the child, one-shot reveal, PIN gate.
// Run: npm test  (starts the server on a temp DB, no API key needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 20000 + Math.floor(Math.random() * 20000), B = `http://localhost:${PORT}/api`;
const j = async (p, body, tok, method) => {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};

test('veli/öğrenci akışı', async t => {
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '' }, stdio: 'ignore' });
  t.after(() => srv.kill());
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }

  const sms = await j('/parent/sms', { phone: '0555 111 22 33' });
  assert.equal((await j('/parent/verify', { phone: '5551112233', code: '000000' })).s, 401);
  const pt = (await j('/parent/verify', { phone: '5551112233', code: sms.b.demoCode })).b.token;
  assert.ok(pt);

  const posts = (await j('/parent/posts', null, pt)).b;
  assert.ok(posts.every(p => !('key' in p)), 'parent list must not carry the key');
  const hw = posts.find(p => p.kind === 'homework');
  assert.equal(hw.qn, 3);

  assert.equal((await j(`/parent/posts/${hw.id}/check/0`, { given: '' }, pt)).s, 400, 'answer must be recorded first');
  const r = await j(`/parent/posts/${hw.id}/check/0`, { given: '1' }, pt);
  assert.equal(r.b.correct, true);
  assert.match(r.b.answer, /1/);
  assert.equal((await j(`/parent/posts/${hw.id}/check/0`, { given: '1' }, pt)).s, 409, 'each question opens once');

  const st = (await j('/parent/student-mode', {}, pt)).b.token;
  assert.equal((await j('/me', null, pt)).s, 401, 'parent session dropped in child mode');
  assert.equal((await j(`/parent/posts/${hw.id}/check`, null, st)).s, 401, 'student cannot reach key endpoints');
  const sp = (await j('/student/posts', null, st)).b;
  assert.ok(sp.every(p => !('key' in p) && !('hint_only' in p)));
  assert.equal((await j(`/student/posts/${hw.id}/done`, {}, st)).s, 200);
  assert.equal((await j('/student/stars', null, st)).b.total, 1);
  assert.equal((await j('/student/exit', { pin: '0000' }, st)).s, 403);
  const back = await j('/student/exit', { pin: '1234' }, st);
  assert.equal(back.s, 200);

  const tt = (await j('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).b.token;
  const tp = (await j(`/teacher/posts/${hw.id}`, null, tt)).b;
  assert.equal(tp.log.length, 1);
  assert.equal(tp.submissions.length, 1);
  assert.equal((await j('/teacher/summary', null, tt)).s, 200);
  assert.equal((await j('/teacher/impact', null, tt)).s, 200);
  assert.equal((await j('/parent/messages', { body: 'Merhaba' }, back.b.token)).s, 200);
  assert.equal((await j('/teacher/threads', null, tt)).b[0].unseen, 1);
  assert.equal((await j('/parent/reading', { file: 'data:image/png;base64,AAAA' }, back.b.token)).s, 503, 'clear error without API key');
});
