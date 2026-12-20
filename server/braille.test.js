import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { translate, toBRF, layout, formatBRF, formatUnicode } from '../shared/braille-tr.js';

const dots = s => [...s].map(c => [1, 2, 3, 4, 5, 6].filter(d => (c.codePointAt(0) - 0x2800) & 1 << d - 1).join('')).join(' ');
const tr = s => translate(s).text;

test('Türkçe harf tablosu', () => {
  const t = { a: '1', b: '12', c: '14', ç: '16', d: '145', e: '15', f: '124', g: '1245', ğ: '126', h: '125', ı: '35', i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345', o: '135', ö: '246', p: '1234', r: '1235', s: '234', ş: '146', t: '2345', u: '136', ü: '1256', v: '1236', y: '13456', z: '1356' };
  for (const [l, d] of Object.entries(t)) assert.equal(dots(tr(l)), d, l);
  assert.equal(tr('ç'), '⠡'); assert.equal(tr('ğ'), '⠣'); assert.equal(tr('ı'), '⠔'); assert.equal(tr('ö'), '⠪'); assert.equal(tr('ş'), '⠩'); assert.equal(tr('ü'), '⠳');
});

test('büyük harf: Türkçe I/İ, tek harf ve tamamı büyük kelime', () => {
  assert.equal(tr('İ'), '⠠⠊'); assert.equal(tr('I'), '⠠⠔'); assert.equal(tr('Çam'), '⠠⠡⠁⠍');
  assert.equal(tr('ÖĞRENCİ'), '⠠⠠⠪⠣⠗⠑⠝⠉⠊');
  assert.equal(tr('A'), '⠠⠁');
});

test('sayılar ve noktalama', () => {
  assert.equal(tr('123'), '⠼⠁⠃⠉'); assert.equal(tr('a 10'), '⠁⠀⠼⠁⠚');
  assert.equal(tr('3,5'), '⠼⠉⠂⠑'); assert.equal(tr('5 6'), '⠼⠑⠀⠼⠋');
  assert.equal(tr('5a'), '⠼⠑⠰⠁', 'sayıdan sonra a-j harfi için harf işareti');
  assert.equal(tr('Merhaba, nasılsın?'), '⠠⠍⠑⠗⠓⠁⠃⠁⠂⠀⠝⠁⠎⠔⠇⠎⠔⠝⠦');
  assert.equal(tr('"evet"'), '⠦⠑⠧⠑⠞⠴'); assert.equal(tr('(a)'), '⠶⠁⠶'); assert.equal(tr('a.b;c:d!'), '⠁⠲⠃⠆⠉⠒⠙⠖');
  assert.equal(tr('â'), '⠈⠁');
  assert.deepEqual(translate('a😀').unknown, ['😀']);
  assert.equal(tr('a\nb'), '⠁\n⠃', 'satır sonu korunur');
});

test('BRF karakter eşlemesi (North American ASCII Braille)', () => {
  assert.equal(toBRF(tr('abcdefghij')), 'ABCDEFGHIJ');
  assert.equal(toBRF('⠡'), '*'); assert.equal(toBRF('⠣'), '<'); assert.equal(toBRF('⠔'), '9'); assert.equal(toBRF('⠪'), '['); assert.equal(toBRF('⠩'), '%'); assert.equal(toBRF('⠳'), '\\');
  assert.equal(toBRF('⠠⠼'), ',#');
  assert.equal(toBRF('⠀'), ' ');
  assert.equal(toBRF('⠲'), '4'); assert.equal(toBRF('⠂'), '1'); assert.equal(toBRF('⠦'), '8'); assert.equal(toBRF('⠖'), '6'); assert.equal(toBRF('⠤'), '-');
});

test('BRF satır ve sayfa sınırları', () => {
  const text = 'merhaba dünya '.repeat(200);
  const brf = formatBRF(text);
  const pages = brf.split('\f'); assert.equal(pages.pop(), '', 'her sayfa \\f ile biter');
  assert.ok(pages.length > 1);
  for (const p of pages) {
    const ls = p.split('\r\n'); assert.equal(ls.pop(), '');
    assert.ok(ls.length <= 25); assert.ok(ls.every(l => l.length <= 40));
  }
  assert.equal(pages[0].split('\r\n').length - 1, 25, 'ilk sayfa dolu');
  const words = brf.replace(/[\f\r\n ]+/g, ' ').trim().split(' ');
  assert.ok(words.every(w => w === 'MERHABA' || w === 'D\\NYA'), 'kelimeler bölünmez');
  assert.equal(formatBRF('a', { eol: '\n' }), 'A\n\f');
  // uzun kelime tireyle bölünür, kayıp yok
  const long = layout(tr('a'.repeat(95)))[0];
  assert.deepEqual(long.map(l => [...l].length), [40, 40, 17]);
  assert.ok(long[0].endsWith('⠤'));
  // paragraflar arası tek boş satır, sayfa başında boş satır yok
  assert.deepEqual(layout(tr('a\n\n\n\nb'))[0], ['⠁', '', '⠃']);
  const pg = layout(tr(['a', ...Array(24).fill('b'), '', 'c'].join('\n')), { lines: 25 });
  assert.equal(pg.length, 2); assert.deepEqual(pg[1], ['⠉']);
  assert.ok(formatUnicode('merhaba dünya '.repeat(20)).split('\n').every(l => [...l].length <= 40));
});

// ---- API ----
const PORT = 3971, B = `http://localhost:${PORT}/api`;
let srv;
const j = async (p, body, tok, extra) => {
  const r = await fetch(B + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || ''), ...extra }, body: body && JSON.stringify(body) });
  return { s: r.status, r, text: await r.text() };
};
before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: mkdtempSync(join(tmpdir(), 'vtb-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '' }, stdio: 'ignore' });
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
});
after(() => srv.kill());
const login = async phone => { const sms = JSON.parse((await j('/parent/sms', { phone })).text); return JSON.parse((await j('/parent/verify', { phone, code: sms.demoCode })).text).token; };

test('Braille uçları: yetki, biçimler, yeni liste', async () => {
  const pt = await login('5551112233');
  const posts = JSON.parse((await j('/parent/posts', null, pt)).text), hw = posts.find(p => p.kind === 'homework');

  assert.equal((await j(`/parent/posts/${hw.id}/braille`)).s, 401, 'oturumsuz');
  const tt = JSON.parse((await j('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).text).token;
  assert.equal((await j(`/parent/posts/${hw.id}/braille`, null, tt)).s, 401, 'öğretmen giremez');
  const other = await login('5559998877');
  assert.equal((await j(`/parent/posts/${hw.id}/braille`, null, other)).s, 404, 'başka veli / çocuğu yok');
  assert.equal((await j('/parent/braille/new', null, other)).s, 404);

  const brf = await j(`/parent/posts/${hw.id}/braille?format=brf`, null, pt);
  assert.equal(brf.s, 200);
  assert.equal(brf.r.headers.get('content-disposition'), 'attachment; filename="matematik-kesirler.brf"');
  assert.ok(brf.text.startsWith(',[DEV3'), brf.text.slice(0, 20)); // "Ödev:" = ⠠⠪⠙⠑⠧⠒
  assert.ok(brf.text.endsWith('\f'));
  assert.ok(brf.text.split('\r\n').every(l => l.length <= 41));
  assert.ok(!/anahtar|hint/i.test(brf.text));
  const txt = await j(`/parent/posts/${hw.id}/braille?format=txt`, null, pt);
  assert.match(txt.r.headers.get('content-disposition'), /\.txt"$/); assert.ok(txt.text.startsWith('⠠⠪⠙⠑⠧⠒'));
  const html = await j(`/parent/posts/${hw.id}/braille?format=html`, null, pt);
  assert.match(html.r.headers.get('content-type'), /text\/html/); assert.equal(html.r.headers.get('content-disposition'), null);
  assert.match(html.text, /<html lang="tr">/);
  assert.equal((await j(`/parent/posts/${hw.id}/braille?format=pdf`, null, pt)).s, 400);
  assert.equal((await j('/parent/posts/9999/braille', null, pt)).s, 404);

  const all = JSON.parse((await j('/parent/braille/new?since=0', null, pt)).text);
  assert.deepEqual(all.items.map(i => i.kind).sort(), ['announcement', 'homework'], 'etkinlik yok');
  assert.ok(all.items.every(i => i.links.brf.includes(`/posts/${i.id}/braille?format=brf`)));
  assert.ok(all.items.every(i => !('key' in i) && !('body' in i)));
  const none = JSON.parse((await j(`/parent/braille/new?since=${all.now}`, null, pt)).text);
  assert.equal(none.items.length, 0);

  const st = JSON.parse((await j('/parent/student-mode', {}, pt)).text).token; // veli oturumunu kapatır, o yüzden en sonda
  assert.equal((await j(`/parent/posts/${hw.id}/braille`, null, st)).s, 401, 'öğrenci giremez');
  assert.equal((await j('/parent/braille/new', null, st)).s, 401);
});
