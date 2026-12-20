// Okuma gelişimi: hizalama, karıştırma tespiti, uyarı kuralı, yetkiler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { normalize, align, confusion, speechReading, timerReading, analyzeReading, ReadingError } from '../shared/reading-align.js';
import { evaluate, classMedian, RULES } from '../shared/reading-flags.js';

const TEXT = 'Dede bana bal verdi. Ben de ona süt götürdüm, sonra birlikte bahçeye çıktık.';

test('normalize: Türkçe harfler, noktalama, büyük-küçük', () => {
  assert.deepEqual(normalize('Işık, İNCİ’nin kâğıdı!'), ['ışık', 'incinin', 'kağıdı']);
  assert.deepEqual(normalize('  '), []);
});

test('hizalama: tam okuma, süre ve wpm', () => {
  const r = speechReading({ text: TEXT, transcript: 'dede bana bal verdi ben de ona süt götürdüm sonra birlikte bahçeye çıktık', ms: 30000 });
  assert.equal(r.words, 13);
  assert.equal(r.correct, 13);
  assert.equal(r.accuracy, 1);
  assert.equal(r.wpm, 26); // 13 kelime / 0,5 dk
  assert.deepEqual(r.confusions, {});
});

test('hizalama: atlama, fazladan kelime, yanlış okuma, sayfa sonu okunmadı', () => {
  const r = speechReading({ text: TEXT, transcript: 'dede bana bal ıı verdi ben ona süt gördüm sonra', ms: 60000 });
  assert.equal(r.inserted, 1, 'ıı');
  assert.equal(r.skipped, 1, '"de" atlandı');
  assert.equal(r.substituted, 1, 'götürdüm → gördüm');
  assert.equal(r.notReached, 3, 'birlikte bahçeye çıktık okunmadı');
  assert.equal(r.read, r.correct + r.substituted);
  assert.equal(r.accuracy, Math.round(r.correct / (r.words - r.notReached) * 1000) / 1000);
});

test('hizalama: atlanan sözcük sonrası hizalama kaymaz', () => {
  const ops = align(['bir', 'iki', 'üç', 'dört'], ['bir', 'üç', 'dört']);
  assert.deepEqual(ops.map(o => o.t), ['ok', 'skip', 'ok', 'ok']);
});

test('karıştırma: yalnızca kelime içi tek harf ya da ters çevirme', () => {
  assert.equal(confusion('bana', 'dana'), 'b↔d');
  assert.equal(confusion('dana', 'bana'), 'b↔d', 'yönsüz');
  assert.equal(confusion('pembe', 'qembe'), 'p↔q');
  assert.equal(confusion('ev', 've'), 'ters');
  assert.equal(confusion('bana', 'dane'), undefined, 'iki harf değişti');
  assert.equal(confusion('bal', 'balı'), undefined, 'uzunluk farklı');
  assert.equal(confusion('bu', 'du'), undefined, 'çok kısa: tanıma hatası olabilir');
  assert.equal(confusion('masa', 'kasa'), undefined, 'listede olmayan çift');
});

test('karıştırma: sesli benzer çiftler bir okumada 2 kez gerekir; tek seferlik sayılmaz', () => {
  const text = 'mama nane dede kitap bal sonra';
  const one = speechReading({ text, transcript: 'nama nane dede kitap bal sonra', ms: 20000 });
  assert.deepEqual(one.confusions, {});
  const two = speechReading({ text, transcript: 'nama mane dede kitap bal sonra', ms: 20000 });
  assert.equal(two.confusions['m↔n'].count, 2);
  const bd = speechReading({ text, transcript: 'mama nane bede kitap bal sonra', ms: 20000 });
  assert.equal(bd.confusions['b↔d'].count, 1, 'b↔d tek seferde sayılır');
});

test('karıştırma: transkript sayfayla eşleşmiyorsa karıştırma sayılmaz, zamanlayıcıya düşülür', () => {
  const r = analyzeReading({ text: TEXT, transcript: 'alakasız başka bir konuşma tamamen farklı sözler', ms: 30000 });
  assert.equal(r.source, 'timer');
  assert.equal(r.fallback, true);
  assert.deepEqual(r.confusions, {});
});

test('yalnızca süre: wpm = kelime / dakika, doğruluk yok', () => {
  const r = timerReading({ text: TEXT, ms: 39000 });
  assert.equal(r.wpm, 20);
  assert.equal(r.accuracy, null);
  assert.equal(analyzeReading({ text: TEXT, ms: 39000 }).source, 'timer');
});

test('geçersiz girdiler', () => {
  for (const [a, code] of [[{ text: 'iki kelime', ms: 9000 }, 'short'], [{ text: TEXT, ms: 500 }, 'ms'], [{ text: TEXT, ms: NaN }, 'ms'], [{ text: TEXT.repeat(4), ms: 3000 }, 'fast']])
    assert.throws(() => analyzeReading(a), e => e instanceof ReadingError && e.code === code);
});

// ---- uyarı kuralı ----
const NOW = new Date('2026-06-17T12:00:00').getTime(); // çarşamba
const wk = n => NOW - n * 7 * 864e5;
const rd = (wpm, weeksAgo, confusions = {}, words = 40) => ({ wpm, words, created: wk(weeksAgo), confusions });
const cls = (...wpms) => classMedian(wpms.flatMap((w, i) => [0, 1, 2].map(k => ({ student_id: i + 1, wpm: w, words: 40, created: wk(k) }))), RULES);

test('kural: yavaş okuma 3 hafta sürerse uyarır', () => {
  const c = cls(60, 70, 50, 65);
  assert.equal(c, 62.5);
  const e = evaluate([rd(30, 0), rd(28, 1), rd(35, 2), rd(33, 2)], c, RULES, NOW);
  assert.equal(e.status, 'attention');
  assert.equal(e.reasons[0].code, 'slow');
  assert.match(e.message, /Bu bir tanı değildir/);
  assert.match(e.message, /RAM/);
  assert.doesNotMatch(JSON.stringify(e), /disleksi(si)? (var|tanısı)/i);
});

test('kural yanlış pozitifleri: bunlar uyarmaz', () => {
  const c = cls(60, 70, 50, 65);
  const none = (rows, med = c) => assert.notEqual(evaluate(rows, med, RULES, NOW).status, 'attention');
  none([rd(30, 0), rd(28, 1), rd(35, 2)], c); // 3 okuma < 4
  none([rd(30, 0), rd(28, 0), rd(35, 1), rd(33, 1)], c); // yalnızca 2 hafta
  none([rd(30, 0), rd(28, 1), rd(70, 2), rd(33, 3)], c); // son 3 haftanın biri normal
  none([rd(30, 0), rd(28, 1), rd(35, 2), rd(33, 2)], null); // sınıf karşılaştırması yok
  none([rd(30, 0), rd(28, 1), rd(35, 2), rd(33, 2)], cls(60, 70)); // 2 öğrenci → medyan yok
  none([rd(40, 0), rd(41, 1), rd(42, 2), rd(43, 2)], c); // sınıfın %60'ından (37,5) yüksek
  none([rd(30, 0, {}, 5), rd(28, 1, {}, 5), rd(35, 2, {}, 5), rd(33, 2, {}, 5)], c); // çok kısa sayfalar sayılmaz
  none([rd(30, 9), rd(28, 10), rd(35, 11), rd(33, 11)], c); // 8 haftadan eski
});

test('kural: yeterli kayıt yokken "insufficient", normal okuyan "ok"', () => {
  const c = cls(60, 70, 50, 65);
  const a = evaluate([rd(60, 0)], c, RULES, NOW);
  assert.deepEqual([a.status, a.needed, a.message], ['insufficient', 3, null]);
  assert.equal(evaluate([rd(60, 0), rd(58, 1), rd(62, 2), rd(66, 3)], c, RULES, NOW).status, 'ok');
});

test('kural: aynı harf karıştırma örüntüsü 3 farklı okumada', () => {
  const bd = { 'b↔d': { count: 1, examples: [['bana', 'dana']] } };
  const two = evaluate([rd(60, 0, bd), rd(60, 1, bd)], null, RULES, NOW);
  assert.equal(two.status, 'insufficient', '2 okuma yetmez');
  const three = evaluate([rd(60, 0, bd), rd(60, 1, bd), rd(60, 2, bd)], null, RULES, NOW);
  assert.equal(three.status, 'attention');
  assert.equal(three.reasons[0].pattern, 'b↔d');
  const mixed = evaluate([rd(60, 0, bd), rd(60, 1, { 'm↔n': { count: 2 } }), rd(60, 2, { 'ters': { count: 1 } })], null, RULES, NOW);
  assert.equal(mixed.reasons.length, 0, 'farklı örüntüler birleşmez');
  const same = { 'b↔d': { count: 9, examples: [] } };
  assert.equal(evaluate([rd(60, 0, same)], null, RULES, NOW).reasons.length, 0, 'tek okumada çok tekrar yetmez');
});

// ---- uç noktalar ----
const PORT = await new Promise(r => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); }), B = `http://localhost:${PORT}/api`;
const j = async (p, body, tok, method, extra = {}) => {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || ''), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};

test('uç noktalar: yetki, sahiplik, sunucu hesabı, ilerleme ve öğretmen listesi', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'vtc-rd-'));
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: dir, ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '' }, stdio: 'ignore' });
  t.after(() => srv.kill());
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const login = async phone => (await j('/parent/verify', { phone, code: (await j('/parent/sms', { phone })).b.demoCode })).b.token;
  const pt = await login('5551112233'); // Ali'nin velisi (demo)
  const tt = (await j('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).b.token;
  const st = (await j('/parent/student-mode', {}, pt)).b.token;
  const pt2 = (await j('/student/exit', { pin: '1234' }, st)).b.token; // öğrenci modu veli oturumunu kapatır; PIN ile geri dön

  // okuma kayıtları: yapay zekâ gerekmediği için doğrudan veritabanına
  const db = new DatabaseSync(join(dir, 'app.db')); db.exec('PRAGMA busy_timeout=3000');
  const addReading = (sid, text, created = Date.now()) => Number(db.prepare('INSERT INTO readings (student_id,data,created) VALUES (?,?,?)').run(sid, JSON.stringify({ description: 'Bir tilki', text, questions: [], given: [], rev: [] }), created).lastInsertRowid);
  const rid = addReading(1, TEXT);

  // yetki
  for (const [m, p, tok] of [['POST', `/parent/reading/${rid}/metrics`, st], ['GET', '/parent/reading-progress', st], ['GET', '/teacher/reading-flags', st],
    ['GET', '/teacher/reading-flags', pt2], ['GET', '/parent/reading-progress', tt], ['POST', `/parent/reading/${rid}/metrics`, tt], ['GET', '/parent/reading-progress', ''], ['GET', '/teacher/reading-flags', '']])
    assert.equal((await j(p, m === 'POST' ? { durationMs: 30000 } : null, tok, m)).s, 401, m + ' ' + p);

  // geçersiz girdi ve sahiplik
  assert.equal((await j(`/parent/reading/${rid}/metrics`, { durationMs: 10 }, pt2)).s, 400);
  assert.equal((await j(`/parent/reading/${rid}/metrics`, { durationMs: 30000, transcript: 5 }, pt2)).s, 400);
  assert.equal((await j('/parent/reading/9999/metrics', { durationMs: 30000 }, pt2)).s, 404);
  const other = addReading(2, TEXT); // Zeynep'in okuması
  assert.equal((await j(`/parent/reading/${other}/metrics`, { durationMs: 30000 }, pt2)).s, 404, 'başkasının okuması');

  // sunucu hesaplar: istemci sayıları gönderse bile yok sayılır
  const m = await j(`/parent/reading/${rid}/metrics`, { durationMs: 30000, wpm: 999, accuracy: 1, transcript: 'dede dana bal verdi ben de ona süt götürdüm sonra birlikte bahçeye çıktık' }, pt2);
  assert.equal(m.s, 200);
  assert.equal(m.b.source, 'speech');
  assert.equal(m.b.wpm, 24); // 12 doğru / 0,5 dk
  assert.equal(m.b.correct, 12);
  assert.ok(m.b.confusions['b↔d']);
  assert.ok(!('ops' in m.b));
  const again = await j(`/parent/reading/${rid}/metrics`, { durationMs: 20000 }, pt2); // yeniden ölçüm: yenisi geçerli
  assert.equal(again.b.source, 'timer');
  assert.equal(again.b.id, m.b.id);
  assert.equal(db.prepare('SELECT count(*) n FROM reading_metrics').get().n, 1);

  // ilerleme: 3 öğrenci × 4 hafta; Ali yavaş
  const ins = db.prepare('INSERT OR REPLACE INTO reading_metrics (student_id,reading_id,wpm,accuracy,words,confusions,source,created) VALUES (?,?,?,?,?,?,?,?)');
  db.prepare('DELETE FROM reading_metrics').run();
  for (const [sid, wpm] of [[1, 20], [2, 60], [3, 70]]) for (let w = 0; w < 4; w++)
    ins.run(sid, addReading(sid, TEXT, Date.now() - w * 7 * 864e5), wpm, 0.9, 40, '{}', 'speech', Date.now() - w * 7 * 864e5 - 3600e3);
  const pr = (await j('/parent/reading-progress', null, pt2)).b;
  assert.equal(pr.weeks.length, 12);
  assert.equal(pr.status, 'attention');
  assert.equal(pr.reasons[0].code, 'slow');
  assert.equal(pr.classMedian, 60);
  assert.match(pr.message, /Bu bir tanı değildir/);
  assert.equal(pr.readings.length, 4);
  assert.ok(!JSON.stringify(pr).includes('"key"'));
  const fl = (await j('/teacher/reading-flags', null, tt)).b;
  assert.deepEqual(fl.students.map(s => s.name), ['Ali']);
  assert.match(fl.notice, /RAM/);

  // sınıfta 3'ten az öğrenci ölçümü varsa karşılaştırma yok
  db.prepare('DELETE FROM reading_metrics WHERE student_id=3').run();
  const pr2 = (await j('/parent/reading-progress', null, pt2)).b;
  assert.equal(pr2.classMedian, null);
  assert.equal(pr2.status, 'ok');
  assert.deepEqual((await j('/teacher/reading-flags', null, tt)).b.students, []);
  db.close();
});
