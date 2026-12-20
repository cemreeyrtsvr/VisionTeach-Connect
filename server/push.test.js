// Web Push, hatırlatma, eksik ödev alarmı ve SMS kipleri. Sunucu bu süreçte açılır (sahte gönderici enjekte edilir).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

Object.assign(process.env, { PORT: '0', DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-push-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '', ALARM_HOUR: '17' });
const { server, ctx } = await import('./index.js');
const push = await import('./features/push.js');
const { today } = await import('./db.js');
if (!server.listening) await once(server, 'listening');
const B = `http://localhost:${server.address().port}/api`;
const realFetch = globalThis.fetch;
const j = async (p, body, tok, method) => {
  const r = await realFetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};
const wait = () => new Promise(r => setTimeout(r, 80));
const parentToken = async phone => (await j('/parent/verify', { phone, code: (await j('/parent/sms', { phone })).b.demoCode })).b.token;
const sub = (n, extra = '') => ({ endpoint: `https://push.example.com/${extra}${n}`, keys: { p256dh: 'p', auth: 'a' } });

let sent = []; // [endpoint, payload]
push.setSender(async (s, payload) => {
  if (s.endpoint.includes('/gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
  sent.push([s.endpoint, JSON.parse(payload)]);
});
let pt, tt;
before(async () => { pt = await parentToken('5551112233'); tt = (await j('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).b.token; });
after(() => { server.closeAllConnections(); server.close(); });

test('abonelik: doğrulama, kaydetme, test, ölü aboneliği silme', async () => {
  assert.equal((await j('/push/key', null, tt)).s, 401, 'öğretmen veli ucuna giremez');
  assert.match((await j('/push/key', null, pt)).b.key, /^B[\w-]{80,}$/);
  for (const bad of [{}, { endpoint: 'http://push.example.com/x', keys: { p256dh: 'p', auth: 'a' } }, { endpoint: 'https://127.0.0.1/x', keys: { p256dh: 'p', auth: 'a' } },
    { endpoint: 'https://localhost/x', keys: { p256dh: 'p', auth: 'a' } }, { endpoint: 'https://push.example.com/x', keys: {} }])
    assert.equal((await j('/push/subscribe', { subscription: bad }, pt)).s, 400);
  assert.equal((await j('/push/test', {}, pt)).s, 404, 'abonelik yokken test');
  assert.equal((await j('/push/subscribe', { subscription: sub(1) }, pt)).s, 200);
  assert.equal((await j('/push/subscribe', { subscription: sub(1) }, pt)).s, 200, 'aynı uç yinelenmez');
  assert.equal((await j('/push/subscribe', { subscription: sub(1, 'gone') }, pt)).s, 200);
  sent = [];
  const t = await j('/push/test', {}, pt);
  assert.equal(t.b.sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(ctx.q('SELECT 1 FROM push_subs WHERE endpoint LIKE ?', '%/gone%').length, 0, '410 alan abonelik silinir');
  assert.equal((await j('/push/unsubscribe', { endpoint: sub(1).endpoint }, pt)).s, 200);
  assert.equal(ctx.q('SELECT 1 FROM push_subs').length, 0);
});

test('hatırlatma: oluşturma, doğrulama, vade, bir kez gönderim, sahiplik', async () => {
  await j('/push/subscribe', { subscription: sub(2) }, pt);
  for (const bad of [{}, { title: 'x' }, { title: 'x', minutes: -1 }, { title: 'x', at: 1000 }, { title: 'x', minutes: 5, url: 'https://evil.example' }, { title: 'x', minutes: 5, url: '//evil.example' }])
    assert.equal((await j('/reminders', bad, pt)).s, 400, JSON.stringify(bad));
  const a = (await j('/reminders', { title: 'Okuma saati', body: 'Birlikte okuyalım', minutes: 30 }, pt)).b;
  const b = (await j('/reminders', { title: 'Sonra', at: new Date(Date.now() + 864e5).toISOString() }, pt)).b;
  assert.equal((await j('/reminders', null, pt)).b.length, 2);
  sent = [];
  await push.sendDueReminders();
  assert.equal(sent.length, 0, 'vadesi gelmedi');
  ctx.run('UPDATE reminders SET at=? WHERE id=?', Date.now() - 1000, a.id);
  await push.sendDueReminders(); await push.sendDueReminders();
  assert.equal(sent.length, 1, 'bir kez');
  assert.equal(sent[0][1].title, 'Okuma saati');
  assert.deepEqual((await j('/reminders', null, pt)).b.map(r => r.id), [b.id]);
  const other = await parentToken('5552223344');
  assert.equal((await j('/reminders/' + b.id, null, other, 'DELETE')).s, 404, 'başkasının hatırlatması silinemez');
  assert.equal((await j('/reminders/' + b.id, null, pt, 'DELETE')).s, 200);
});

test('eksik ödev alarmı: bir kez, teslim edilen atlanır, yetki, tek kullanımlık erteleme', async () => {
  sent = [];
  const hw = (await j('/teacher/posts', { kind: 'homework', title: 'Fen: Işık', due: today() }, tt)).b.id; // 'post' olayı da gider
  await wait();
  const ev = sent.find(([, p]) => p.tag === 'post-' + hw)?.[1];
  assert.equal(ev.title, 'Yeni ödev');
  assert.ok(!JSON.stringify(ev).includes('"key"'));
  ctx.run('INSERT INTO submissions (post_id, student_id, done) VALUES (?, 1, 1)', hw); // Ali Fen ödevini teslim etti

  sent = [];
  assert.equal((await j('/push/run-alarms', {}, pt)).b.sent, 1);
  assert.equal((await j('/push/run-alarms', {}, tt)).b.sent, 0, 'ikinci çalıştırmada tekrar gönderilmez');
  assert.equal(sent.length, 1);
  const p = sent[0][1];
  assert.equal(p.body, 'Ali bugün Matematik ödevini teslim etmedi.');
  assert.match(p.url, /^\/\?open=check&id=\d+&student=1$/);
  assert.deepEqual(p.actions.map(a => a.action), ['check', 'teacher', 'snooze']);

  process.env.NODE_ENV = 'production';
  assert.equal((await j('/push/run-alarms', {}, pt)).s, 403, 'canlıda veli çalıştıramaz');
  assert.equal((await j('/push/run-alarms', {}, tt)).s, 200);
  delete process.env.NODE_ENV;

  assert.equal((await j('/reminders/snooze', { token: p.snooze + 'x' })).s, 401, 'imza bozuk');
  assert.equal((await j('/reminders/snooze', { token: 'abc.def' })).s, 401);
  assert.equal((await j('/reminders/snooze', { token: p.snooze })).s, 200);
  assert.equal((await j('/reminders/snooze', { token: p.snooze })).s, 401, 'tek kullanımlık');
  const r = (await j('/reminders', null, pt)).b.find(x => x.body === p.body);
  assert.ok(Math.abs(r.at - Date.now() - 3600e3) < 60e3);
  assert.equal(r.url, p.url);
});

test('öğretmen mesajı veliye bildirim gönderir, veli mesajı göndermez', async () => {
  sent = [];
  await j('/teacher/messages/1', { body: 'Merhaba' }, tt);
  await j('/parent/messages', { body: 'Selam' }, pt);
  await wait();
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].title, 'Öğretmeninizden yeni mesaj');
  assert.ok(!sent[0][1].body.includes('Merhaba'), 'mesaj içeriği kilit ekranına çıkmaz');
});

test('SMS: kod hiçbir kipte sağlayıcı varken yanıtta dönmez', async () => {
  const calls = [];
  globalThis.fetch = (u, o) => /netgsm|twilio/.test(String(u)) ? (calls.push([String(u), o]), Promise.resolve(new Response(globalThis.__fail ? '30' : '00 123', { status: globalThis.__fail ? 401 : 200 }))) : realFetch(u, o);
  try {
    process.env.SMS_DEMO = '0';
    let r = await j('/parent/sms', { phone: '5550000001' });
    assert.equal(r.s, 503); assert.equal(r.b.error, 'SMS servisi yapılandırılmadı'); assert.ok(!('demoCode' in r.b));
    process.env.SMS_DEMO = '1';
    r = await j('/parent/sms', { phone: '5550000002' });
    assert.match(r.b.demoCode, /^\d{6}$/, 'yalnızca demo kipinde');

    Object.assign(process.env, { SMS_PROVIDER: 'netgsm', NETGSM_USER: 'u', NETGSM_PASS: 'p', NETGSM_HEADER: 'VTC' }); // SMS_DEMO=1 olsa da
    r = await j('/parent/sms', { phone: '5550000003' });
    assert.deepEqual(r.b, { ok: true });
    const code = ctx.one('SELECT code FROM codes WHERE phone=?', '5550000003').code;
    assert.ok(calls.at(-1)[1].body.get('message').includes(code) && calls.at(-1)[1].body.get('gsmno') === '5550000003');

    Object.assign(process.env, { SMS_PROVIDER: 'twilio', TWILIO_SID: 'AC1', TWILIO_TOKEN: 't', TWILIO_FROM: '+15550001111' });
    r = await j('/parent/sms', { phone: '5550000004' });
    assert.deepEqual(r.b, { ok: true });
    assert.equal(calls.at(-1)[1].body.get('To'), '+905550000004');

    globalThis.__fail = true; // sağlayıcı hatası: 502, kod saklanmaz, sızmaz
    r = await j('/parent/sms', { phone: '5550000005' });
    assert.equal(r.s, 502); assert.ok(!JSON.stringify(r.b).match(/\d{6}/));
    assert.equal(ctx.one('SELECT 1 FROM codes WHERE phone=?', '5550000005'), undefined);
  } finally { globalThis.fetch = realFetch; delete globalThis.__fail; process.env.SMS_PROVIDER = ''; process.env.SMS_DEMO = '1'; }
});
