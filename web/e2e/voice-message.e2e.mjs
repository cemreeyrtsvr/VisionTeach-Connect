// End-to-end voice message in a real browser: the parent records with a (fake) microphone, sends it, and the
// teacher's browser plays it. Needs the built app (npm run build) and a Chromium for Playwright.
// Run: npm run e2e   (CHROME=<path to chrome.exe> to use an already installed Chromium)
import { launch } from './lib.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PORT = 20000 + Math.floor(Math.random() * 20000), O = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT, stdio: 'ignore',
  env: { ...process.env, PORT: String(PORT), DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-e2e-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '' },
});
const api = async (p, body, tok) => (await fetch(O + '/api' + p, {
  method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined,
})).json();
let browser;
try {
  for (let i = 0; i < 150; i++) { try { await fetch(O + '/api/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const { demoCode } = await api('/parent/sms', { phone: '5551112233' });
  const pt = (await api('/parent/verify', { phone: '5551112233', code: demoCode })).token;
  const tt = (await api('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).token;
  assert.ok(pt && tt, 'demo logins');

  browser = await launch();
  const as = async (tok, noMp4 = false) => {
    const ctx = await browser.newContext({ permissions: ['microphone'], locale: 'tr-TR' });
    await ctx.addInitScript(t => localStorage.setItem('tok', t), tok);
    // Second round: a browser without an AAC encoder (older Chrome, Firefox) → WebM/Opus must still play.
    if (noMp4) await ctx.addInitScript(() => { const f = MediaRecorder.isTypeSupported; MediaRecorder.isTypeSupported = t => !t.includes('mp4') && f.call(MediaRecorder, t); });
    return ctx.newPage();
  };
  for (const noMp4 of [false, true]) {

  // Parent records and sends.
  const p = await as(pt, noMp4);
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(O + '/parent/messages');
  const mime = await p.evaluate(() => ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus'].filter(t => MediaRecorder.isTypeSupported(t)));
  const rec = p.getByRole('button', { name: 'Ses kaydı' });
  await rec.click();
  await p.waitForFunction(() => document.querySelector('.recorder button')?.getAttribute('aria-pressed') === 'true' && /Kayıt sürüyor/.test(document.querySelector('.recorder')?.textContent ?? ''));
  await p.waitForTimeout(2500);
  await rec.click();
  await p.getByRole('button', { name: 'Kaydınızı dinleyin' }).waitFor();
  assert.equal(await rec.getAttribute('aria-pressed'), 'false');
  await p.getByRole('button', { name: 'Devam et' }).click();
  const sent = p.waitForResponse(r => r.url().endsWith('/api/parent/messages') && r.request().method() === 'POST');
  await p.getByRole('button', { name: 'Mesajı gönder' }).click();
  assert.equal((await sent).status(), 200, 'message accepted');

  // Teacher plays it.
  const sid = (await api('/teacher/threads', null, tt))[0].id;
  const t = await as(tt);
  await t.goto(`${O}/teacher/messages/${sid}`);
  await t.waitForSelector('audio[src*="/uploads/"]', { state: 'attached' });
  const played = await t.evaluate(async () => {
    const a = [...document.querySelectorAll('audio[src*="/uploads/"]')].at(-1);
    await a.play();
    await new Promise(r => setTimeout(r, 1200));
    const head = await fetch(a.src, { headers: { range: 'bytes=0-1' } });
    return { src: a.src.split('/').pop(), time: a.currentTime, error: a.error?.code ?? null, type: head.headers.get('content-type'), status: head.status };
  });
  console.log(JSON.stringify({ recorderTypes: mime, played, pageErrors: errors }, null, 1));
  assert.equal(played.error, null, 'teacher browser can decode the recording');
  assert.ok(played.time > 0.5, 'audio actually played');
  assert.match(played.type, /^audio\//);
  assert.equal(played.status, 206);
  assert.deepEqual(errors, []);
  assert.match(played.src, noMp4 ? /\.webm$/ : /\.(m4a|webm)$/);
  }
  console.log('E2E OK');
} finally {
  await browser?.close();
  srv.kill();
}
