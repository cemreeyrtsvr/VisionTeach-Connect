// Voice messages: what the recorder sends is stored with the right extension and served with an audio
// Content-Type and byte ranges (Safari/iOS will not play media without Range support).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 20000 + Math.floor(Math.random() * 20000), O = `http://localhost:${PORT}`, B = O + '/api';
const j = async (p, body, tok) => {
  const r = await fetch(B + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};
const b64 = Buffer.from('0123456789abcdef'.repeat(64)).toString('base64');

test('sesli mesaj: kabul edilen türler, uzantı, Content-Type, Range', async t => {
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '' }, stdio: 'ignore' });
  t.after(() => srv.kill());
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const sms = await j('/parent/sms', { phone: '5551112233' });
  const pt = (await j('/parent/verify', { phone: '5551112233', code: sms.b.demoCode })).b.token;
  const tt = (await j('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).b.token;

  const cases = [
    ['audio/mp4;codecs=mp4a.40.2', 'm4a', 'audio/mp4'], // Safari / Chrome AAC
    ['audio/webm;codecs=opus', 'webm', 'audio/webm'], // Chrome / Firefox
    ['audio/ogg', 'ogg', 'audio/ogg'],
    ['audio/x-m4a', 'm4a', 'audio/mp4'], // alias some browsers report
    ['audio/aac', 'm4a', 'audio/mp4'],
  ];
  for (const [mime, ext, served] of cases) {
    assert.equal((await j('/parent/messages', { audio: `data:${mime};base64,${b64}` }, pt)).s, 200, mime);
    const sid = (await j('/teacher/threads', null, tt)).b[0].id;
    const list = (await j(`/teacher/messages/${sid}`, null, tt)).b;
    const name = list.at(-1).audio;
    assert.match(name, new RegExp(`\\.${ext}$`), mime);
    const r = await fetch(`${O}/uploads/${name}`, { headers: { range: 'bytes=0-99' } });
    assert.equal(r.status, 206, 'range request');
    assert.equal(r.headers.get('content-type'), served, mime);
    assert.equal((await r.arrayBuffer()).byteLength, 100);
  }
  assert.equal((await j('/parent/messages', { audio: `data:image/png;base64,${b64}` }, pt)).s, 400, 'image is not a voice message');
  assert.equal((await j('/parent/messages', { audio: `data:audio/flac;base64,${b64}` }, pt)).s, 400, 'unsupported audio type');
});
