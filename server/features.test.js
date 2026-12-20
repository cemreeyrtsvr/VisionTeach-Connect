// The feature list end to end with the AI test hook (AI_FAKE=1): answer key from text and photo, whisper check and
// hint mode, weekly cycle with teacher approval and "Nasıl geçti?" notes, reading together + measurement, document
// reading, simplify, Braille export, "Bunu okuyamadım", meeting + voice message, QR device link, alarms and reminders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 20000 + Math.floor(Math.random() * 20000), B = `http://localhost:${PORT}/api`;
const raw = (p, body, tok, method) => fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined });
const j = async (p, body, tok, method) => { const r = await raw(p, body, tok, method); return { s: r.status, b: await r.json() }; };
const PNG = 'data:image/png;base64,AAAA';

test('özellikler uçtan uca (AI_FAKE)', async t => {
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-f-')), ANTHROPIC_API_KEY: '', AI_FAKE: '1', SMS_DEMO: '1', SMS_PROVIDER: '' }, stdio: 'ignore' });
  t.after(() => srv.kill());
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }

  const tt = (await j('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).b.token;
  const sms = await j('/parent/sms', { phone: '5551112233' });
  const pt = (await j('/parent/verify', { phone: '5551112233', code: sms.b.demoCode })).b.token;
  assert.ok(tt && pt);

  // Answer key: teacher text → AI key; the parent hears the answer once, hint mode gives only a hint.
  const hw = (await j('/teacher/posts', { kind: 'homework', title: 'Kesirler', body: '1) 1/2 nedir?' }, tt)).b;
  assert.equal(hw.warning, undefined);
  assert.equal((await j(`/teacher/posts/${hw.id}`, null, tt)).b.key.length, 3);
  const ok = (await j(`/parent/posts/${hw.id}/check/0`, { given: 'Cevap 1' }, pt)).b;
  assert.deepEqual(ok, { correct: true, answer: 'Cevap 1' });
  assert.equal((await j(`/parent/posts/${hw.id}/check/1`, { given: 'bilmem' }, pt)).b.correct, false);
  const hint = (await j('/teacher/posts', { kind: 'homework', title: 'İpuçlu', body: 'x', hint_only: true }, tt)).b;
  const h = (await j(`/parent/posts/${hint.id}/check/0`, { given: 'yanlış' }, pt)).b;
  assert.equal(h.answer, undefined, 'hint mode never sends the answer');
  assert.equal(h.hint, 'İpucu 1');

  // Answer key from the parent's photo (homework shared without text).
  const bare = (await j('/teacher/posts', { kind: 'homework', title: 'Fotoğraflı' }, tt)).b;
  assert.equal((await j(`/parent/posts/${bare.id}/photo`, { file: PNG }, pt)).b.count, 3);
  assert.equal((await j(`/parent/posts/${bare.id}/check`, null, pt)).b.questions.length, 3);
  assert.equal((await j(`/teacher/posts/${bare.id}/key`, {}, tt)).s, 400, 'teacher needs text or a file to rebuild');

  // Weekly cycle: AI suggestions stay hidden until the teacher approves; the note reaches the teacher.
  assert.equal((await j('/teacher/week', { subject: 'Matematik', topic: 'Kesirler' }, tt)).s, 200);
  const draft = (await j('/teacher/week', null, tt)).b;
  assert.equal(draft.acts.length, 3);
  assert.equal((await j('/parent/week', null, pt)).b?.id === draft.id, false, 'not approved: parent does not get it');
  assert.equal((await j(`/teacher/week/${draft.id}`, { acts: draft.acts, approved: true }, tt, 'PUT')).s, 200);
  const pw = (await j('/parent/week', null, pt)).b;
  assert.equal(pw.id, draft.id);
  assert.equal((await j(`/parent/week/${pw.id}/done/0`, { note: 'kesirlerde zorlandı' }, pt)).s, 200);
  assert.ok((await j('/teacher/summary', null, tt)).b.notes.some(n => n.note === 'kesirlerde zorlandı'));
  assert.ok((await j('/teacher/impact', null, tt)).b.months.at(-1).acts >= 1, 'impact counts the activity');

  // Reading together: questions without answers, measurement, progress card, teacher flags.
  const rd = (await j('/parent/reading', { file: PNG }, pt)).b;
  assert.deepEqual(rd.questions, ['Soru 1', 'Soru 2', 'Soru 3']);
  assert.equal(JSON.stringify(rd).includes('Cevap'), false, 'reading start never carries answers');
  assert.equal((await j(`/parent/reading/${rd.id}/metrics`, { durationMs: 6000, transcript: 'ali sabah erken kalktı bahçede kedisiyle oynadı' }, pt)).s, 200);
  assert.equal((await j('/parent/reading-progress', null, pt)).b.readings.length, 1);
  assert.equal((await j('/teacher/reading-flags', null, tt)).s, 200);
  for (const i of [0, 1, 2]) assert.equal((await j(`/parent/reading/${rd.id}/check/${i}`, { given: 'Cevap ' + (i + 1) }, pt)).b.correct, true);

  // Document reading and simplify.
  assert.deepEqual((await j('/parent/read', { file: PNG, simplify: true }, pt)).b, { text: 'Ali sabah erken kalktı. Bahçede kedisiyle oynadı. Sonra annesiyle okula yürüdü.', simple: 'Sade metin 1' });
  assert.equal((await j(`/parent/posts/${hw.id}/simplify`, {}, pt)).b.simple, 'Sade metin 1');

  // Braille'e gönder: three formats.
  for (const [f, type] of [['brf', /text\/plain/], ['txt', /text\/plain/], ['html', /text\/html/]]) {
    const r = await raw(`/parent/posts/${hw.id}/braille?format=${f}`, null, pt);
    assert.equal(r.status, 200, f);
    assert.match(r.headers.get('content-type'), type);
    assert.ok((await r.text()).length > 0);
  }

  // "Bunu okuyamadım", meeting request and voice message reach the teacher.
  const sid = (await j('/teacher/students', null, tt)).b.find(s => s.parent).id;
  assert.equal((await j(`/parent/posts/${hw.id}/unreadable`, {}, pt)).s, 200);
  assert.equal((await j('/parent/messages', { body: 'Görüşmek istiyorum.', kind: 'meeting', audio: 'data:audio/webm;base64,GkXfo0AgQoaBAUL3gQFC8oEEQvOBCEKCQAR3ZWJtQoeBAkKFgQIYU4BnQI0VSalmQCgq17FAAw9CQE2AQAZ3aGFtbXlXQUAGd2hhbW15RIlACECPQAAAAAAAFlSua0AxrkAu14EBY8WBAZyBACK1nEADdW5khkAFVl9WUDglhohAA1ZQOIOBAeBABrCBCLqBCB9DtnVAIueBAKNAHIEAAIAwAQCdASoIAAgAAUAmJaQAA3AA/vz0AAA=' }, pt)).s, 200);
  const thread = (await j(`/teacher/messages/${sid}`, null, tt)).b;
  assert.ok(thread.some(m => m.kind === 'unreadable'));
  assert.ok(thread.some(m => m.kind === 'meeting' && m.audio));

  // QR: the link carries a student session for the child; ending device sessions kills it.
  const qr = (await j('/parent/qr', {}, pt)).b;
  assert.match(qr.svg, /<svg/);
  const st = qr.url.split('/join/')[1];
  assert.equal((await j('/me', null, st)).b.role, 'student');
  assert.equal((await j('/student/posts', null, st)).b.some(p => 'key' in p), false);
  assert.equal((await j('/parent/reading-progress', null, st)).s, 401, 'reading results are not for the child');
  assert.equal((await j('/parent/revoke-devices', {}, pt)).b.count >= 1, true);
  assert.equal((await j('/me', null, st)).s, 401);

  // Missing-homework alarm and reminders.
  assert.equal((await j('/push/run-alarms', {}, tt)).s, 200);
  const rem = (await j('/reminders', { title: 'Kesir ödevi', minutes: 60 }, pt)).b;
  assert.ok(rem.id);
  assert.ok((await j('/reminders', null, pt)).b.some(r => r.id === rem.id));
});
