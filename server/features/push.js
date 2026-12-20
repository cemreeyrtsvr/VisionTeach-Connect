// Web Push, hatırlatmalar, eksik ödev alarmı ve olay bildirimleri. Sözleşme: docs/api/push.md
import { generateVAPIDKeys, setVapidDetails, sendNotification } from 'web-push';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { db, DATA, q, one, run, today } from '../db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS push_subs(id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL, endpoint TEXT UNIQUE NOT NULL, keys TEXT NOT NULL, created INTEGER);
CREATE TABLE IF NOT EXISTS reminders(id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL, student_id INTEGER, at INTEGER NOT NULL, title TEXT NOT NULL, body TEXT DEFAULT '', url TEXT DEFAULT '/', sent INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS alarm_sent(post_id INTEGER, student_id INTEGER, created INTEGER, PRIMARY KEY(post_id, student_id));
CREATE TABLE IF NOT EXISTS snooze_tokens(id TEXT PRIMARY KEY, parent_id INTEGER NOT NULL, student_id INTEGER, title TEXT, body TEXT, url TEXT, exp INTEGER NOT NULL);`);

// ---------- VAPID: ortam değişkeni, yoksa DATA/vapid.json (ilk açılışta üretilir) ----------
function vapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  const f = DATA + '/vapid.json';
  try { return JSON.parse(readFileSync(f, 'utf8')); }
  catch { const k = generateVAPIDKeys(); writeFileSync(f, JSON.stringify(k), { mode: 0o600 }); return k; }
}
const keys = vapidKeys();
setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@localhost', keys.publicKey, keys.privateKey);
const secret = crypto.createHash('sha256').update('snooze:' + keys.privateKey).digest();

// Gönderici enjekte edilebilir (testte sahte).
let sender = (sub, payload) => sendNotification(sub, payload, { TTL: 3600, urgency: 'high' });
export const setSender = fn => { sender = fn; };

const now = () => Date.now();
const sign = id => crypto.createHmac('sha256', secret).update(id).digest('base64url');

// Veliye gönder; ölü abonelikleri (404/410) sil. Ulaşan cihaz sayısını döner.
export async function sendTo(parentId, payload) {
  let ok = 0;
  for (const s of q('SELECT endpoint, keys FROM push_subs WHERE parent_id=?', parentId)) {
    try { await sender({ endpoint: s.endpoint, keys: JSON.parse(s.keys) }, JSON.stringify(payload)); ok++; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) run('DELETE FROM push_subs WHERE endpoint=?', s.endpoint);
      else console.warn('[push]', e.statusCode || e.message);
    }
  }
  return ok;
}

// Tek kullanımlık, imzalı "1 saat sonra hatırlat" jetonu: bildirim verisine konur, SW ile POST /api/reminders/snooze'a gider.
function snoozeToken(parentId, studentId, { title, body, url }) {
  const id = crypto.randomBytes(18).toString('base64url');
  run('INSERT INTO snooze_tokens VALUES (?,?,?,?,?,?,?)', id, parentId, studentId, title, body, url, now() + 864e5);
  return id + '.' + sign(id);
}

// ---------- eksik ödev alarmı ----------
const subj = t => t.includes(':') ? t.split(':')[0].trim() + ' ödevini' : `"${t}" ödevini`;
export async function runAlarms({ classId } = {}) {
  const rows = q(`SELECT p.id post_id, p.title, s.id sid, s.name, s.parent_id FROM posts p JOIN students s ON s.class_id=p.class_id
    WHERE p.kind='homework' AND p.due=? AND s.parent_id IS NOT NULL AND (? IS NULL OR p.class_id=?)
    AND NOT EXISTS (SELECT 1 FROM submissions x WHERE x.post_id=p.id AND x.student_id=s.id)
    AND NOT EXISTS (SELECT 1 FROM alarm_sent a WHERE a.post_id=p.id AND a.student_id=s.id)
    AND EXISTS (SELECT 1 FROM push_subs u WHERE u.parent_id=s.parent_id)`, today(), classId ?? null, classId ?? null);
  let sent = 0;
  for (const r of rows) {
    if (!run('INSERT OR IGNORE INTO alarm_sent VALUES (?,?,?)', r.post_id, r.sid, now()).changes) continue; // bir kez
    const url = `/?open=check&id=${r.post_id}&student=${r.sid}`, title = 'Ödev hatırlatması', body = `${r.name} bugün ${subj(r.title)} teslim etmedi.`;
    sent += await sendTo(r.parent_id, { title, body, tag: `alarm-${r.post_id}-${r.sid}`, url, teacherUrl: `/?open=messages&student=${r.sid}`,
      snooze: snoozeToken(r.parent_id, r.sid, { title, body, url }),
      actions: [{ action: 'check', title: 'Birlikte bak' }, { action: 'teacher', title: 'Öğretmene yaz' }, { action: 'snooze', title: '1 saat sonra hatırlat' }] }) ? 1 : 0;
  }
  return sent;
}

export async function sendDueReminders() {
  let sent = 0;
  for (const r of q('SELECT * FROM reminders WHERE sent=0 AND at<=?', now())) {
    run('UPDATE reminders SET sent=1 WHERE id=? AND sent=0', r.id); // önce işaretle: en fazla bir kez
    const payload = { title: r.title, body: r.body, tag: 'reminder-' + r.id, url: r.url };
    sent += await sendTo(r.parent_id, { ...payload, snooze: snoozeToken(r.parent_id, r.student_id, payload), actions: [{ action: 'open', title: 'Aç' }, { action: 'snooze', title: '1 saat sonra hatırlat' }] }) ? 1 : 0;
  }
  return sent;
}

let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try {
    run('DELETE FROM snooze_tokens WHERE exp<?', now());
    await sendDueReminders();
    if (new Date().getHours() >= (Number(process.env.ALARM_HOUR) || 17)) await runAlarms(); // alarm_sent günde bir kez olmasını sağlar
  } catch (e) { console.error('[push]', e); } finally { busy = false; }
}

export default function ({ app, bus, auth, child, fail, need }) {
  const setTimer = setInterval(tick, 30e3); setTimer.unref();

  // ---------- abonelik ----------
  app.get('/api/push/key', auth('parent'), (req, res) => res.json({ key: keys.publicKey }));
  app.post('/api/push/subscribe', auth('parent'), (req, res) => {
    const { endpoint, keys: k } = req.body.subscription || {};
    // SSRF azaltma: yalnızca https, alan adı (IP/localhost değil). shortcut: DNS yeniden eşleme denetlenmiyor; sınırlı ağda ayrıca çıkış süzgeci ekleyin.
    if (typeof endpoint !== 'string' || endpoint.length > 2048 || !/^https:\/\/(?!\d+\.\d+\.\d+\.\d+[:/])[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?\//i.test(endpoint) || typeof k?.p256dh !== 'string' || typeof k?.auth !== 'string')
      fail(400, 'Geçersiz bildirim aboneliği');
    run('INSERT INTO push_subs (parent_id,endpoint,keys,created) VALUES (?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET parent_id=excluded.parent_id, keys=excluded.keys',
      req.s.uid, endpoint, JSON.stringify({ p256dh: k.p256dh, auth: k.auth }), now());
    res.json({ ok: true });
  });
  app.post('/api/push/unsubscribe', auth('parent'), (req, res) => {
    run('DELETE FROM push_subs WHERE endpoint=? AND parent_id=?', String(req.body.endpoint || ''), req.s.uid);
    res.json({ ok: true });
  });
  app.post('/api/push/test', auth('parent'), async (req, res) => {
    const sent = await sendTo(req.s.uid, { title: 'Bildirimler açık', body: 'Test bildirimi: her şey çalışıyor.', tag: 'push-test', url: '/' });
    if (!sent) fail(404, 'Bu hesapta bildirim açık cihaz yok');
    res.json({ ok: true, sent });
  });
  // Geliştirmede herkes, canlıda yalnızca öğretmen (kendi sınıfı için) alarmı hemen çalıştırır.
  app.post('/api/push/run-alarms', auth('teacher', 'parent'), async (req, res) => {
    const teacher = req.s.role === 'teacher';
    if (!teacher && process.env.NODE_ENV === 'production') fail(403, 'Bu işlem için yetkiniz yok');
    const classId = teacher ? need(one('SELECT id FROM classes WHERE teacher_id=?', req.s.uid), 'Önce sınıfınızı oluşturun').id : undefined;
    res.json({ ok: true, sent: await runAlarms({ classId }) });
  });

  // ---------- hatırlatmalar ----------
  app.post('/api/reminders', auth('parent'), (req, res) => {
    const c = child(req), { body = '', url = '/', minutes, at } = req.body, title = String(req.body.title || '').trim();
    if (!title || title.length > 120 || String(body).length > 300) fail(400, 'Başlık gerekli (en çok 120 karakter), metin en çok 300 karakter olabilir');
    if (typeof url !== 'string' || !/^\/(?!\/)/.test(url) || url.length > 300) fail(400, 'Geçersiz adres');
    const when = minutes !== undefined ? now() + Number(minutes) * 60e3 : new Date(at ?? NaN).getTime();
    if (!Number.isFinite(when) || when <= now() || when > now() + 366 * 864e5) fail(400, 'Hatırlatma zamanı gelecekte ve en çok bir yıl sonrası olmalı');
    const id = Number(run('INSERT INTO reminders (parent_id,student_id,at,title,body,url) VALUES (?,?,?,?,?,?)', req.s.uid, c.id, when, title, String(body), url).lastInsertRowid);
    res.json({ id, at: when });
  });
  app.get('/api/reminders', auth('parent'), (req, res) =>
    res.json(q('SELECT id,student_id,at,title,body,url FROM reminders WHERE parent_id=? AND sent=0 ORDER BY at', req.s.uid)));
  app.delete('/api/reminders/:id', auth('parent'), (req, res) => {
    if (!run('DELETE FROM reminders WHERE id=? AND parent_id=?', req.params.id, req.s.uid).changes) fail(404, 'Hatırlatma bulunamadı');
    res.json({ ok: true });
  });
  // Service worker çağırır: oturum yok, jeton tek kullanımlık ve imzalı.
  app.post('/api/reminders/snooze', (req, res) => {
    const [id, sig] = String(req.body.token || '').split('.');
    const good = id && sig && sig.length === sign(id).length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(id)));
    const t = good && one('SELECT * FROM snooze_tokens WHERE id=? AND exp>?', id, now());
    if (!t || !run('DELETE FROM snooze_tokens WHERE id=?', id).changes) fail(401, 'Bağlantının süresi dolmuş');
    run('INSERT INTO reminders (parent_id,student_id,at,title,body,url) VALUES (?,?,?,?,?,?)', t.parent_id, t.student_id, now() + 3600e3, t.title, t.body, t.url);
    res.json({ ok: true });
  });

  // ---------- olay bildirimleri ----------
  bus.on('message', ({ student_id, from }) => {
    if (from !== 'teacher') return;
    const s = one('SELECT id,name,parent_id FROM students WHERE id=?', student_id);
    if (s?.parent_id) sendTo(s.parent_id, { title: 'Öğretmeninizden yeni mesaj', body: `${s.name} ile ilgili yeni bir mesajınız var.`, tag: 'msg-' + s.id, url: `/?open=messages&student=${s.id}` }).catch(console.error);
  });
  bus.on('post', p => {
    if (p.kind !== 'homework' && p.kind !== 'announcement') return; // p.key bildirime girmez
    const hw = p.kind === 'homework';
    for (const r of q('SELECT parent_id, min(id) sid FROM students WHERE class_id=? AND parent_id IS NOT NULL GROUP BY parent_id', p.class_id))
      sendTo(r.parent_id, { title: hw ? 'Yeni ödev' : 'Yeni duyuru', body: p.title, tag: 'post-' + p.id, url: `/?open=post&id=${p.id}&student=${r.sid}` }).catch(console.error);
  });
}
