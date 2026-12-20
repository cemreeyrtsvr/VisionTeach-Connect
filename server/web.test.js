// Serving the client: SPA fallback for client routes, real 404s for API and missing files, QR join link format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 20000 + Math.floor(Math.random() * 20000), O = `http://localhost:${PORT}`;

test('istemci sunumu ve SPA yönlendirmesi', async t => {
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-web-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '' }, stdio: 'ignore' });
  t.after(() => srv.kill());
  for (let i = 0; i < 150; i++) { try { await fetch(O + '/api/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }

  const html = { headers: { accept: 'text/html' } };
  for (const p of ['/', '/parent/today', '/join/abc123', '/teacher/posts/5']) {
    const r = await fetch(O + p, html);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-type'), /html/, p);
    assert.match(await r.text(), /<html lang="tr"/, p);
  }
  const api = await fetch(O + '/api/nope', html);
  assert.equal(api.status, 404);
  assert.deepEqual(await api.json(), { error: 'Bulunamadı' });
  assert.equal((await fetch(O + '/assets/missing-file.js', html)).status, 404, 'missing asset must not become index.html');
  assert.equal((await fetch(O + '/uploads/missing.jpg', html)).status, 404);

  const j = (p, body, tok) => fetch(O + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: JSON.stringify(body) }).then(r => r.json());
  const code = (await j('/parent/sms', { phone: '5551112233' })).demoCode;
  const tok = (await j('/parent/verify', { phone: '5551112233', code })).token;
  const qr = await j('/parent/qr', {}, tok);
  assert.match(qr.url, new RegExp(`^http://localhost:${PORT}/join/[0-9a-f]{48}$`), 'QR link uses a path, not a hash');
  assert.match(qr.svg, /<svg/);
  const me = await fetch(O + '/api/me', { headers: { authorization: 'Bearer ' + qr.url.split('/join/')[1] } }).then(r => r.json());
  assert.equal(me.role, 'student');
});
