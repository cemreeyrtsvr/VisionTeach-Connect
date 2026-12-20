import express from 'express';
import crypto from 'node:crypto';
import { writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';
import { EventEmitter } from 'node:events';
import QRCode from 'qrcode';
import { DATA, q, one, run, hash, verify, inviteCode, today, seed } from './db.js';
import * as ai from './ai.js';
import * as sms from './sms.js';

seed();
const app = express();
app.set('trust proxy', true); // correct https:// in QR links behind a TLS proxy
app.use(express.json({ limit: '25mb' }));
// The React build: `npm --prefix web run build` → web/dist.
const WEB = fileURLToPath(new URL('../web/dist', import.meta.url));
if (!existsSync(WEB + '/index.html')) console.warn('web/dist yok: arayüz için önce "npm --prefix web run build" çalıştırın.');
app.use(express.static(WEB, { setHeaders: (res, p) => { if (/[\\/]assets[\\/]/.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
// shortcut: uploads use unguessable random names instead of per-file auth; add an auth check before storing sensitive documents.
// .webm uploads are always voice messages: serve them as audio, not video/webm, so every <audio> accepts them.
app.use('/uploads', express.static(DATA + '/uploads', { setHeaders: (res, p) => { if (p.endsWith('.webm')) res.setHeader('Content-Type', 'audio/webm'); } }));

const now = () => Date.now();
const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }); };
const need = (x, msg = 'Bulunamadı') => x || fail(404, msg);
const bus = new EventEmitter(); // 'post' (row), 'message' ({student_id, from, kind, body}) — used by feature modules
const page = req => ({ before: Number(req.query.before) || Number.MAX_SAFE_INTEGER, limit: Math.min(50, Math.max(1, Number(req.query.limit) || 20)) });
const hasText = s => /[\p{L}\p{N}]/u.test(String(s || ''));

// ---------- auth ----------
const newSession = (role, uid, sid = null) => {
  const t = crypto.randomBytes(24).toString('hex');
  run('INSERT INTO sessions VALUES (?,?,?,?,?)', t, role, uid, sid, now());
  return t;
};
// Sliding expiry: a session dies after TTL days without use.
const TTL = { teacher: 30, parent: 60, student: 180 };
const auth = (...roles) => (req, res, next) => {
  const t = (req.get('authorization') || '').replace(/^Bearer /, '');
  let s = t && one('SELECT * FROM sessions WHERE token=?', t);
  if (s && s.created + TTL[s.role] * 864e5 < now()) { run('DELETE FROM sessions WHERE token=?', t); s = null; }
  if (!s || !roles.includes(s.role)) return res.status(401).json({ error: 'Oturumunuz kapandı, lütfen yeniden giriş yapın' });
  if (now() - s.created > 864e5) run('UPDATE sessions SET created=? WHERE token=?', now(), t);
  req.s = s; next();
};
// The parent's active child (X-Student header), always checked against ownership.
function child(req) {
  if (req.s.role === 'student') return one('SELECT * FROM students WHERE id=?', req.s.sid);
  const id = Number(req.get('x-student')) || 0;
  return need(one('SELECT * FROM students WHERE parent_id=? AND (id=? OR ?=0) ORDER BY id LIMIT 1', req.s.uid, id, id), 'Önce çocuğunuzu ekleyin');
}
const tclass = req => need(one('SELECT * FROM classes WHERE teacher_id=?', req.s.uid), 'Önce sınıfınızı oluşturun');
const tstudent = (req, id) => need(one('SELECT * FROM students WHERE id=? AND class_id=?', id, tclass(req).id));
const tpost = (req, id) => need(one('SELECT * FROM posts WHERE id=? AND class_id=?', id, tclass(req).id));
const ppost = (c, id) => need(one('SELECT * FROM posts WHERE id=? AND class_id=?', id, c.class_id));

// ---------- files ----------
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf',
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' };
// Names some browsers give AAC/M4A recordings; stored as audio/mp4 (.m4a).
const ALIAS = { 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/aac': 'audio/mp4', 'audio/x-wav': 'audio/wav' };
function parseFile(dataUrl, kinds = /^(image|application)\//) {
  const m = /^data:([^;,]+)[^,]*;base64,(.+)$/s.exec(dataUrl || '');
  const mime = m && (ALIAS[m[1].toLowerCase()] || m[1].toLowerCase());
  if (!m || !EXT[mime] || !kinds.test(mime)) fail(400, 'Bu dosya türü desteklenmiyor (fotoğraf, PDF ya da ses kaydı gönderin)');
  return { mime, b64: m[2] };
}
function save(f) {
  const name = crypto.randomUUID() + '.' + EXT[f.mime];
  writeFileSync(DATA + '/uploads/' + name, Buffer.from(f.b64, 'base64'));
  return name;
}
const load = name => ({ mime: Object.keys(EXT).find(k => name.endsWith('.' + EXT[k])), b64: readFileSync(DATA + '/uploads/' + name).toString('base64') });
const star = (sid, reason) => run('INSERT INTO stars (student_id,reason,created) VALUES (?,?,?)', sid, reason, now());

// ---------- teacher auth ----------
app.post('/api/teacher/register', (req, res) => {
  const { email, password, name } = req.body;
  if (!/^\S+@\S+\.\S+$/.test(email || '') || String(password || '').length < 6 || !String(name || '').trim()) fail(400, 'E-posta, ad ve en az 6 karakterli şifre gerekli');
  if (one('SELECT 1 FROM teachers WHERE email=?', email.toLowerCase())) fail(409, 'Bu e-posta kayıtlı');
  const id = run('INSERT INTO teachers (email,pass,name) VALUES (?,?,?)', email.toLowerCase(), hash(password), name.trim()).lastInsertRowid;
  res.json({ token: newSession('teacher', Number(id)) });
});
app.post('/api/teacher/login', (req, res) => {
  const t = one('SELECT * FROM teachers WHERE email=?', String(req.body.email || '').toLowerCase());
  if (!t || !verify(req.body.password || '', t.pass)) fail(401, 'E-posta ya da şifre yanlış');
  res.json({ token: newSession('teacher', t.id) });
});

// ---------- parent auth (phone + SMS code) ----------
const normPhone = p => { const d = String(p || '').replace(/\D/g, '').slice(-10); return /^5\d{9}$/.test(d) ? d : fail(400, 'Telefon numarası 5 ile başlayan 10 hane olmalı'); };
const smsLog = new Map(); // phone -> send timestamps (rate limit)
app.post('/api/parent/sms', async (req, res) => {
  const phone = normPhone(req.body.phone), code = String(crypto.randomInt(100000, 1000000));
  if (sms.provider() === 'none' && !sms.demo()) fail(503, 'SMS servisi yapılandırılmadı');
  const prev = one('SELECT * FROM codes WHERE phone=?', phone);
  if (prev && prev.tries >= 5 && prev.exp > now()) fail(429, 'Çok fazla yanlış deneme. Birkaç dakika sonra yeni kod isteyin');
  const sent = (smsLog.get(phone) || []).filter(t => t > now() - 3600e3);
  if (sent.some(t => t > now() - 60e3)) fail(429, 'Yeni kod için 1 dakika bekleyin');
  if (sent.length >= 5) fail(429, 'Bir saatte en fazla 5 kod istenebilir');
  smsLog.set(phone, [...sent, now()]);
  run('INSERT OR REPLACE INTO codes VALUES (?,?,?,0)', phone, code, now() + 5 * 60e3);
  if (sms.demo()) return res.json({ ok: true, demoCode: code }); // yalnızca sağlayıcı yokken ve SMS_DEMO=1 iken
  try { await sms.send(phone, `VisionTeach Connect giriş kodunuz: ${code}`); }
  catch (e) { console.error('[sms]', e.message); run('DELETE FROM codes WHERE phone=?', phone); fail(502, 'SMS gönderilemedi, biraz sonra tekrar deneyin'); }
  res.json({ ok: true });
});
app.post('/api/parent/verify', (req, res) => {
  const phone = normPhone(req.body.phone), c = one('SELECT * FROM codes WHERE phone=?', phone);
  if (!c || c.exp < now() || c.tries >= 5) fail(401, 'Kodun süresi doldu, yeni kod isteyin');
  if (c.code !== String(req.body.code || '').trim()) { run('UPDATE codes SET tries=tries+1 WHERE phone=?', phone); fail(401, c.tries >= 4 ? 'Çok fazla yanlış deneme. Birkaç dakika sonra yeni kod isteyin' : 'Kod yanlış'); }
  run('DELETE FROM codes WHERE phone=?', phone);
  const p = one('SELECT id FROM parents WHERE phone=?', phone) ?? { id: Number(run('INSERT INTO parents (phone) VALUES (?)', phone).lastInsertRowid) };
  res.json({ token: newSession('parent', p.id) });
});

app.get('/api/me', auth('teacher', 'parent', 'student'), (req, res) => {
  const { role, uid } = req.s;
  if (role === 'teacher') return res.json({ role, teacher: one('SELECT id,email,name FROM teachers WHERE id=?', uid), class: one('SELECT * FROM classes WHERE teacher_id=?', uid) ?? null });
  const p = one('SELECT * FROM parents WHERE id=?', uid);
  const parent = { name: p.name, phone: p.phone, mode: p.mode, has_pin: !!p.pin, intro_done: !!p.intro_done, settings: JSON.parse(p.settings || '{}') };
  if (role === 'student') return res.json({ role, student: one('SELECT id,name,avatar FROM students WHERE id=?', req.s.sid), parent: { mode: p.mode, settings: parent.settings } });
  res.json({ role, parent, children: q('SELECT s.id,s.name,s.avatar,c.name class FROM students s JOIN classes c ON c.id=s.class_id WHERE parent_id=?', uid) });
});
app.post('/api/logout', auth('teacher', 'parent', 'student'), (req, res) => { run('DELETE FROM sessions WHERE token=?', req.s.token); res.json({ ok: true }); });

// ---------- parent profile / children ----------
app.post('/api/parent/link', auth('parent'), (req, res) => {
  const s = need(one('SELECT * FROM students WHERE invite=?', String(req.body.invite || '').trim().toUpperCase()), 'Davet kodu bulunamadı');
  if (s.parent_id && s.parent_id !== req.s.uid) fail(409, 'Bu davet kodu başka bir veliye bağlı');
  run('UPDATE students SET parent_id=? WHERE id=?', req.s.uid, s.id);
  if (req.body.name) run('UPDATE parents SET name=? WHERE id=?', String(req.body.name).trim(), req.s.uid);
  res.json({ ok: true, child: s.name });
});
app.put('/api/parent/profile', auth('parent'), (req, res) => {
  const b = req.body, id = req.s.uid;
  if (b.mode) run('UPDATE parents SET mode=? WHERE id=?', b.mode === 'easy' ? 'easy' : 'voice', id);
  if (b.name) run('UPDATE parents SET name=? WHERE id=?', String(b.name).trim(), id);
  if (b.settings) run('UPDATE parents SET settings=? WHERE id=?', JSON.stringify(b.settings), id);
  if ('intro_done' in b) run('UPDATE parents SET intro_done=? WHERE id=?', b.intro_done ? 1 : 0, id);
  if (b.pin !== undefined) { if (!/^\d{4,6}$/.test(b.pin)) fail(400, 'PIN 4 ile 6 rakam olmalı'); run('UPDATE parents SET pin=? WHERE id=?', hash(b.pin), id); }
  res.json({ ok: true });
});
app.put('/api/parent/child', auth('parent'), (req, res) => {
  const c = child(req);
  run('UPDATE students SET avatar=? WHERE id=?', String(req.body.avatar || c.avatar).slice(0, 8), c.id);
  res.json({ ok: true });
});
// Child mode on the parent's phone: the parent session is dropped; getting it back needs the PIN.
app.post('/api/parent/student-mode', auth('parent'), (req, res) => {
  const c = child(req);
  if (!one('SELECT pin FROM parents WHERE id=?', req.s.uid).pin) fail(400, 'Önce Ayarlar bölümünden PIN belirleyin');
  run('DELETE FROM sessions WHERE token=?', req.s.token);
  res.json({ token: newSession('student', req.s.uid, c.id) });
});
// QR for the child's own device: a student session for that child, nothing else.
app.post('/api/parent/qr', auth('parent'), async (req, res) => {
  const c = child(req), url = `${req.protocol}://${req.get('host')}/join/${newSession('student', req.s.uid, c.id)}`;
  res.json({ svg: await QRCode.toString(url, { type: 'svg', margin: 1 }), url });
});
app.post('/api/parent/revoke-devices', auth('parent'), (req, res) => {
  const n = run("DELETE FROM sessions WHERE role='student' AND uid=?", req.s.uid).changes;
  res.json({ ok: true, count: Number(n) });
});
// Child-mode exit gate, shared by PIN and WebAuthn: 5 misses lock the session for 5 minutes.
const pinTries = new Map(); // token -> {n, until}
const lockout = {
  check(tok) { if ((pinTries.get(tok)?.until || 0) > now()) fail(429, 'Çok fazla yanlış deneme. 5 dakika sonra tekrar deneyin'); },
  miss(tok) {
    const t = pinTries.get(tok) || { n: 0, until: 0 };
    t.n++; if (t.n >= 5) Object.assign(t, { n: 0, until: now() + 5 * 60e3 }); pinTries.set(tok, t);
  },
};
// Ends the student session and returns a fresh parent token.
const exitStudent = req => {
  pinTries.delete(req.s.token);
  run('DELETE FROM sessions WHERE token=?', req.s.token);
  return { token: newSession('parent', req.s.uid) };
};
app.post('/api/student/exit', auth('student'), (req, res) => {
  lockout.check(req.s.token);
  if (!verify(String(req.body.pin || ''), one('SELECT pin FROM parents WHERE id=?', req.s.uid).pin)) { lockout.miss(req.s.token); fail(403, 'PIN yanlış'); }
  res.json(exitStudent(req));
});

// ---------- parent: today / posts / answer key ----------
const missing = c => q(`SELECT p.id, p.title, p.due FROM posts p WHERE p.class_id=? AND p.kind='homework' AND coalesce(p.due,'')<>'' AND p.due<=?
  AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.post_id=p.id AND s.student_id=?) ORDER BY p.due DESC LIMIT 5`, c.class_id, today(), c.id);
function week(c) {
  const w = one('SELECT * FROM weeks WHERE class_id=? AND approved=1 ORDER BY id DESC LIMIT 1', c.class_id);
  if (!w) return null;
  return { ...w, acts: JSON.parse(w.acts), done: q('SELECT ai, note FROM acts_done WHERE week_id=? AND student_id=?', w.id, c.id) };
}
app.get('/api/parent/today', auth('parent'), (req, res) => {
  const c = child(req), w = week(c);
  res.json({
    child: { id: c.id, name: c.name, avatar: c.avatar, note: c.note },
    posts: q("SELECT id,kind,title,due FROM posts WHERE class_id=? AND kind<>'event' AND created>? ORDER BY created DESC", c.class_id, now() - 7 * 864e5),
    alarms: missing(c),
    unread: one("SELECT count(*) n FROM messages WHERE student_id=? AND from_role='teacher' AND seen IS NULL", c.id).n,
    week: w && { subject: w.subject, topic: w.topic, total: w.acts.length, done: w.done.length },
  });
});
const PARENT_POST = `p.id,p.kind,p.title,p.body,p.simple,p.file,p.due,p.hint_only,p.created,json_array_length(coalesce(p.key,'[]')) qn`; // never the key itself
app.get('/api/parent/posts', auth('parent'), (req, res) => {
  const c = child(req);
  res.json(q(`SELECT ${PARENT_POST}, (SELECT count(*) FROM answers a WHERE a.post_id=p.id AND a.student_id=?) answered,
    (SELECT done FROM submissions s WHERE s.post_id=p.id AND s.student_id=?) done FROM posts p WHERE p.class_id=? AND p.kind<>'event' AND p.id<? ORDER BY p.id DESC LIMIT ?`, c.id, c.id, c.class_id, page(req).before, page(req).limit));
});
app.get('/api/parent/calendar', auth('parent'), (req, res) => {
  const c = child(req);
  res.json(q("SELECT id,kind,title,body,due FROM posts WHERE class_id=? AND coalesce(due,'')>=? ORDER BY due LIMIT 50", c.class_id, today()));
});
app.get('/api/parent/posts/:id/check', auth('parent'), (req, res) => {
  const c = child(req), p = ppost(c, req.params.id), key = JSON.parse(p.key || '[]');
  const done = Object.fromEntries(q('SELECT qi, given, correct FROM answers WHERE post_id=? AND student_id=?', p.id, c.id).map(a => [a.qi, a]));
  res.json({ id: p.id, title: p.title, hint_only: !!p.hint_only, questions: key.map((k, i) => ({ q: k.q, given: done[i]?.given ?? null, correct: done[i]?.correct ?? null })) });
});
// One-shot reveal: the child's answer is stored first, then the answer (or only a hint) goes to the parent, once.
app.post('/api/parent/posts/:id/check/:i', auth('parent'), async (req, res) => {
  const c = child(req), p = ppost(c, req.params.id), i = Number(req.params.i), item = need(JSON.parse(p.key || '[]')[i], 'Soru yok');
  const given = String(req.body.given || '').trim();
  if (!hasText(given)) fail(400, 'Önce çocuğun cevabını kaydedin');
  try { run('INSERT INTO answers (post_id,student_id,qi,given,revealed) VALUES (?,?,?,?,?)', p.id, c.id, i, given, now()); }
  catch { fail(409, 'Bu soru zaten açıldı'); }
  const ok = await ai.isCorrect(item.q, item.a, given);
  run('UPDATE answers SET correct=? WHERE post_id=? AND student_id=? AND qi=?', ok === null ? null : +ok, p.id, c.id, i);
  res.json(p.hint_only ? { correct: ok, hint: ok ? null : item.hint } : { correct: ok, answer: item.a });
});
// Homework without a key: the family photographs it and the key is built once for the whole class.
app.post('/api/parent/posts/:id/photo', auth('parent'), async (req, res) => {
  const c = child(req), p = ppost(c, req.params.id);
  if (p.kind !== 'homework') fail(400, 'Yalnızca ödevler için cevap anahtarı hazırlanır');
  if (p.key && JSON.parse(p.key).length) return res.json({ ok: true });
  const f = parseFile(req.body.file), r = await ai.homeworkKey(p.body, f);
  run('UPDATE posts SET key=? WHERE id=?', JSON.stringify(r.questions), p.id);
  res.json({ ok: true, count: r.questions.length });
});
app.post('/api/parent/posts/:id/simplify', auth('parent'), async (req, res) => {
  const p = ppost(child(req), req.params.id);
  if (!p.simple) { p.simple = (await ai.simplify(p.title + '\n' + p.body)).simple; run('UPDATE posts SET simple=? WHERE id=?', p.simple, p.id); }
  res.json({ simple: p.simple });
});
app.post('/api/parent/posts/:id/unreadable', auth('parent'), (req, res) => {
  const c = child(req), p = ppost(c, req.params.id);
  addMessage(c.id, 'parent', { kind: 'unreadable', body: `"${p.title}" belgesini okuyamadım. Sesli ya da metin sürümünü gönderir misiniz?` });
  res.json({ ok: true });
});
app.post('/api/parent/read', auth('parent'), async (req, res) => res.json(await ai.readDoc(parseFile(req.body.file), !!req.body.simplify)));

// ---------- parent: reading together ----------
app.post('/api/parent/reading', auth('parent'), async (req, res) => {
  const c = child(req), r = await ai.reading(parseFile(req.body.file));
  const data = { ...r, questions: r.questions.slice(0, 3), given: [], rev: [] };
  const id = run('INSERT INTO readings (student_id,data,created) VALUES (?,?,?)', c.id, JSON.stringify(data), now()).lastInsertRowid;
  res.json({ id: Number(id), description: r.description, text: r.text, questions: data.questions.map(x => x.q) });
});
app.post('/api/parent/reading/:id/check/:i', auth('parent'), async (req, res) => {
  const c = child(req), row = need(one('SELECT * FROM readings WHERE id=? AND student_id=?', req.params.id, c.id));
  const d = JSON.parse(row.data), i = Number(req.params.i), item = need(d.questions[i], 'Soru yok');
  const given = String(req.body.given || '').trim();
  if (!hasText(given)) fail(400, 'Önce çocuğun cevabını kaydedin');
  if (d.rev[i]) fail(409, 'Bu soru zaten açıldı');
  d.rev[i] = now(); d.given[i] = given;
  run('UPDATE readings SET data=? WHERE id=?', JSON.stringify(d), row.id); // written before the await, so a second request sees it
  const ok = await ai.isCorrect(item.q, item.a, given);
  if (d.rev.filter(Boolean).length === d.questions.length) star(c.id, 'reading');
  res.json({ correct: ok, answer: item.a });
});

// ---------- weekly activities ----------
app.get('/api/parent/week', auth('parent'), (req, res) => res.json(week(child(req))));
app.post('/api/parent/week/:id/done/:ai', auth('parent'), (req, res) => {
  const c = child(req), w = need(one('SELECT * FROM weeks WHERE id=? AND class_id=? AND approved=1', req.params.id, c.class_id));
  const ai = Number(req.params.ai);
  need(JSON.parse(w.acts)[ai], 'Etkinlik yok');
  const fresh = !one('SELECT 1 FROM acts_done WHERE week_id=? AND student_id=? AND ai=?', w.id, c.id, ai);
  run('INSERT OR REPLACE INTO acts_done VALUES (?,?,?,?,?)', w.id, c.id, ai, String(req.body.note || '').trim(), now());
  if (fresh) star(c.id, 'activity');
  res.json({ ok: true });
});

// ---------- messages ----------
function addMessage(sid, from, b) {
  const kind = ['msg', 'meeting', 'unreadable'].includes(b.kind) ? b.kind : 'msg';
  const audio = b.audio ? save(parseFile(b.audio, /^audio\//)) : null;
  if (!String(b.body || '').trim() && !audio) fail(400, 'Mesaj boş');
  run('INSERT INTO messages (student_id,from_role,kind,body,audio,created) VALUES (?,?,?,?,?,?)', sid, from, kind, String(b.body || '').trim(), audio, now());
  bus.emit('message', { student_id: sid, from, kind, body: String(b.body || '').trim() });
}
// Newest page first, returned oldest→newest; ?before=<id> loads older ones.
const thread = (sid, req) => q('SELECT * FROM messages WHERE student_id=? AND id<? ORDER BY id DESC LIMIT ?', sid, page(req).before, page(req).limit).reverse();
app.get('/api/parent/messages', auth('parent'), (req, res) => {
  const c = child(req), list = thread(c.id, req);
  run("UPDATE messages SET seen=? WHERE student_id=? AND from_role='teacher' AND seen IS NULL", now(), c.id);
  res.json(list);
});
app.post('/api/parent/messages', auth('parent'), (req, res) => { addMessage(child(req).id, 'parent', req.body); res.json({ ok: true }); });
app.get('/api/teacher/threads', auth('teacher'), (req, res) => res.json(q(`SELECT s.id, s.name, m.body, m.kind, m.from_role, m.created, m.audio,
  (SELECT count(*) FROM messages x WHERE x.student_id=s.id AND x.from_role='parent' AND x.seen IS NULL) unseen
  FROM students s JOIN messages m ON m.id=(SELECT max(id) FROM messages WHERE student_id=s.id) WHERE s.class_id=? ORDER BY m.id DESC`, tclass(req).id)));
app.get('/api/teacher/messages/:sid', auth('teacher'), (req, res) => {
  const s = tstudent(req, req.params.sid), list = thread(s.id, req);
  run("UPDATE messages SET seen=? WHERE student_id=? AND from_role='parent' AND seen IS NULL", now(), s.id);
  res.json(list);
});
app.post('/api/teacher/messages/:sid', auth('teacher'), (req, res) => { addMessage(tstudent(req, req.params.sid).id, 'teacher', req.body); res.json({ ok: true }); });

// ---------- student ----------
app.get('/api/student/posts', auth('student'), (req, res) => {
  const c = child(req);
  res.json(q(`SELECT p.id,p.title,p.body,p.file,p.due,(SELECT done FROM submissions s WHERE s.post_id=p.id AND s.student_id=?) done
    FROM posts p WHERE p.class_id=? AND p.kind='homework' AND p.id<? ORDER BY p.id DESC LIMIT ?`, c.id, c.class_id, page(req).before, page(req).limit));
});
app.post('/api/student/posts/:id/done', auth('student'), (req, res) => {
  const c = child(req), p = ppost(c, req.params.id), f = req.body.file ? save(parseFile(req.body.file, /^image\//)) : null;
  if (one('SELECT 1 FROM submissions WHERE post_id=? AND student_id=?', p.id, c.id)) fail(409, 'Bu ödevi zaten teslim ettin');
  run('INSERT INTO submissions VALUES (?,?,?,?)', p.id, c.id, f, now());
  star(c.id, 'homework');
  res.json({ ok: true });
});
app.get('/api/student/games', auth('student'), (req, res) => { const w = week(child(req)); res.json(w && { topic: w.topic, acts: w.acts.map(a => a.title), done: w.done.map(d => d.ai) }); });
app.get('/api/student/stars', auth('student', 'parent'), (req, res) => {
  const c = child(req), rows = q('SELECT reason, created FROM stars WHERE student_id=? ORDER BY created DESC', c.id);
  const days = new Set(rows.map(r => new Date(r.created).toLocaleDateString('sv')));
  let streak = 0; for (let d = new Date(); days.has(d.toLocaleDateString('sv')); d.setDate(d.getDate() - 1)) streak++;
  const n = r => rows.filter(x => x.reason === r).length;
  const badges = [[rows.length >= 1, 'İlk yıldız'], [rows.length >= 10, 'Yıldız avcısı'], [n('homework') >= 5, 'Ödev ustası'],
    [n('braille') >= 3, 'Braille kâşifi'], [n('reading') >= 3, 'Kitap kurdu'], [streak >= 3, '3 gün seri']].filter(b => b[0]).map(b => b[1]);
  res.json({ total: rows.length, streak, badges });
});
app.post('/api/star', auth('student', 'parent'), (req, res) => { // Braille game win; capped so the button can't farm stars
  const c = child(req);
  if (one("SELECT count(*) n FROM stars WHERE student_id=? AND reason='braille' AND created>?", c.id, now() - 864e5).n < 5) star(c.id, 'braille');
  res.json({ ok: true });
});

// ---------- teacher: class ----------
app.post('/api/teacher/class', auth('teacher'), (req, res) => {
  if (one('SELECT 1 FROM classes WHERE teacher_id=?', req.s.uid)) fail(409, 'Sınıfınız zaten var');
  run('INSERT INTO classes (teacher_id,name) VALUES (?,?)', req.s.uid, String(req.body.name || '').trim() || fail(400, 'Sınıf adı gerekli'));
  res.json({ ok: true });
});
app.get('/api/teacher/students', auth('teacher'), (req, res) => res.json(q(`SELECT s.id,s.name,s.avatar,s.invite,s.note,p.name parent,p.mode,p.phone
  FROM students s LEFT JOIN parents p ON p.id=s.parent_id WHERE s.class_id=? ORDER BY s.name`, tclass(req).id)));
app.post('/api/teacher/students', auth('teacher'), (req, res) => {
  const name = String(req.body.name || '').trim() || fail(400, 'Öğrenci adı gerekli');
  run('INSERT INTO students (class_id,name,invite) VALUES (?,?,?)', tclass(req).id, name, inviteCode());
  res.json({ ok: true });
});
app.put('/api/teacher/students/:id', auth('teacher'), (req, res) => { run('UPDATE students SET note=? WHERE id=?', String(req.body.note || ''), tstudent(req, req.params.id).id); res.json({ ok: true }); });

// ---------- teacher: posts + answer key ----------
app.get('/api/teacher/posts', auth('teacher'), (req, res) => res.json(q(`SELECT p.id,p.kind,p.title,p.due,p.created,json_array_length(coalesce(p.key,'[]')) qn,
  (SELECT count(*) FROM submissions s WHERE s.post_id=p.id) done FROM posts p WHERE class_id=? AND p.id<? ORDER BY p.id DESC LIMIT ?`, tclass(req).id, page(req).before, page(req).limit)));
app.post('/api/teacher/posts', auth('teacher'), async (req, res) => {
  const { kind = 'homework', title, body = '', due = '', hint_only, file } = req.body;
  if (!['homework', 'announcement', 'event'].includes(kind) || !String(title || '').trim()) fail(400, 'Başlık gerekli');
  const f = file ? parseFile(file) : null, cls = tclass(req);
  const id = Number(run('INSERT INTO posts (class_id,kind,title,body,file,due,hint_only,created) VALUES (?,?,?,?,?,?,?,?)',
    cls.id, kind, title.trim(), body, f && save(f), due || null, hint_only ? 1 : 0, now()).lastInsertRowid);
  let warning;
  if (kind === 'homework' && (body.trim() || f)) {
    try { run('UPDATE posts SET key=? WHERE id=?', JSON.stringify((await ai.homeworkKey(body, f)).questions), id); }
    catch (e) { warning = 'Paylaşıldı ama cevap anahtarı oluşturulamadı: ' + e.message; }
  }
  bus.emit('post', one('SELECT * FROM posts WHERE id=?', id));
  res.json({ id, warning });
});
app.get('/api/teacher/posts/:id', auth('teacher'), (req, res) => {
  const p = tpost(req, req.params.id);
  res.json({ ...p, key: JSON.parse(p.key || '[]'),
    log: q('SELECT s.name, a.qi, a.given, a.correct, a.revealed FROM answers a JOIN students s ON s.id=a.student_id WHERE a.post_id=? ORDER BY s.name, a.qi', p.id),
    submissions: q('SELECT s.name, x.file, x.done FROM submissions x JOIN students s ON s.id=x.student_id WHERE x.post_id=? ORDER BY x.done', p.id) });
});
app.put('/api/teacher/posts/:id', auth('teacher'), (req, res) => {
  const p = tpost(req, req.params.id), b = req.body;
  const key = Array.isArray(b.key) ? b.key.filter(k => k?.q && k?.a).map(k => ({ q: String(k.q), a: String(k.a), hint: String(k.hint || '') })) : JSON.parse(p.key || '[]');
  const changed = JSON.stringify(key) !== (p.key || '[]');
  run('UPDATE posts SET key=?, hint_only=? WHERE id=?', JSON.stringify(key), b.hint_only === undefined ? p.hint_only : b.hint_only ? 1 : 0, p.id);
  if (changed) run('DELETE FROM answers WHERE post_id=?', p.id); // old answers would map onto the new questions
  res.json({ ok: true, reset: changed });
});
app.post('/api/teacher/posts/:id/key', auth('teacher'), async (req, res) => {
  const p = tpost(req, req.params.id);
  if (!String(p.body || '').trim() && !p.file) fail(400, 'Ödevde metin ya da dosya yok; anahtarı elle yazın');
  const r = await ai.homeworkKey(p.body, p.file ? load(p.file) : null);
  run('UPDATE posts SET key=? WHERE id=?', JSON.stringify(r.questions), p.id);
  run('DELETE FROM answers WHERE post_id=?', p.id);
  res.json({ ok: true });
});
app.delete('/api/teacher/posts/:id', auth('teacher'), (req, res) => {
  const p = tpost(req, req.params.id);
  for (const t of ['answers', 'submissions']) run(`DELETE FROM ${t} WHERE post_id=?`, p.id);
  run('DELETE FROM posts WHERE id=?', p.id);
  res.json({ ok: true });
});

// ---------- teacher: weekly topic ----------
app.get('/api/teacher/week', auth('teacher'), (req, res) => {
  const w = one('SELECT * FROM weeks WHERE class_id=? ORDER BY id DESC LIMIT 1', tclass(req).id);
  res.json(w ? { ...w, acts: JSON.parse(w.acts) } : null);
});
app.post('/api/teacher/week', auth('teacher'), async (req, res) => {
  const cls = tclass(req), { subject, topic } = req.body;
  if (!String(subject || '').trim() || !String(topic || '').trim()) fail(400, 'Ders ve konu gerekli');
  // Last week's parent notes ("kesirlerde zorlandı") steer the new suggestions.
  const notes = q(`SELECT d.note FROM acts_done d JOIN students s ON s.id=d.student_id WHERE s.class_id=? AND d.note<>'' AND d.created>? LIMIT 40`, cls.id, now() - 14 * 864e5).map(n => '- ' + n.note).join('\n');
  const r = await ai.activities(subject, topic, notes);
  run('INSERT INTO weeks (class_id,subject,topic,acts,approved,created) VALUES (?,?,?,?,0,?)', cls.id, subject, topic, JSON.stringify(r.activities), now());
  res.json({ ok: true });
});
app.put('/api/teacher/week/:id', auth('teacher'), (req, res) => {
  const w = need(one('SELECT * FROM weeks WHERE id=? AND class_id=?', req.params.id, tclass(req).id));
  const acts = Array.isArray(req.body.acts) ? req.body.acts.filter(a => a?.title).map(a => ({ title: String(a.title), steps: String(a.steps || ''), materials: String(a.materials || '') })) : JSON.parse(w.acts);
  run('UPDATE weeks SET acts=?, approved=? WHERE id=?', JSON.stringify(acts), req.body.approved ? 1 : 0, w.id);
  res.json({ ok: true });
});

// ---------- teacher: summary + impact ----------
app.get('/api/teacher/summary', auth('teacher'), (req, res) => {
  const cls = tclass(req), since = now() - 7 * 864e5;
  const total = one('SELECT count(*) n FROM students WHERE class_id=?', cls.id).n;
  const w = one('SELECT id, topic FROM weeks WHERE class_id=? AND approved=1 ORDER BY id DESC LIMIT 1', cls.id);
  res.json({
    total,
    homework: q(`SELECT p.id,p.title,p.due,(SELECT count(*) FROM submissions s WHERE s.post_id=p.id) done,
      (SELECT count(DISTINCT student_id) FROM answers a WHERE a.post_id=p.id) checked FROM posts p WHERE class_id=? AND kind='homework' AND created>? ORDER BY created DESC`, cls.id, since),
    week: w && { topic: w.topic, families: one('SELECT count(DISTINCT student_id) n FROM acts_done WHERE week_id=?', w.id).n },
    hard: q(`SELECT p.title, count(*) wrong FROM answers a JOIN posts p ON p.id=a.post_id WHERE p.class_id=? AND a.correct=0 AND a.revealed>? GROUP BY p.id ORDER BY wrong DESC`, cls.id, since),
    notes: q(`SELECT s.name, d.note FROM acts_done d JOIN students s ON s.id=d.student_id WHERE s.class_id=? AND d.note<>'' AND d.created>? ORDER BY d.created DESC`, cls.id, since),
    waiting: q(`SELECT s.id, s.name, m.body, m.kind FROM messages m JOIN students s ON s.id=m.student_id
      WHERE s.class_id=? AND m.from_role='parent' AND m.id=(SELECT max(id) FROM messages WHERE student_id=s.id)`, cls.id),
  });
});
app.get('/api/teacher/impact', auth('teacher'), (req, res) => {
  const cls = tclass(req);
  const fams = q('SELECT s.id, p.mode FROM students s JOIN parents p ON p.id=s.parent_id WHERE s.class_id=?', cls.id);
  const rows = q(`SELECT strftime('%Y-%m', d.created/1000, 'unixepoch', 'localtime') m, d.student_id sid, count(*) n FROM acts_done d
    JOIN students s ON s.id=d.student_id WHERE s.class_id=? GROUP BY m, sid`, cls.id);
  const months = [...new Set(rows.map(r => r.m))].sort().slice(-6).map(m => {
    const r = rows.filter(x => x.m === m);
    return { month: m, active: r.length, four: r.filter(x => x.n >= 4).length, acts: r.reduce((a, x) => a + x.n, 0) };
  });
  const cur = new Date().toLocaleDateString('sv').slice(0, 7);
  const byMode = ['voice', 'easy'].map(mode => {
    const ids = fams.filter(f => f.mode === mode).map(f => f.id);
    const r = rows.filter(x => x.m === cur && ids.includes(x.sid));
    return { mode, families: ids.length, active: r.length, acts: r.reduce((a, x) => a + x.n, 0) };
  });
  res.json({ families: fams.length, months, byMode, current: cur });
});

// ---------- feature modules: server/features/*.js export default (ctx) => { ...register routes... } ----------
export const ctx = { app, bus, q, one, run, auth, child, tclass, tstudent, tpost, ppost, fail, need, parseFile, save, load, star, now, today, ai, page, DATA, lockout, exitStudent };
for (const f of readdirSync(new URL('./features', import.meta.url)).filter(f => f.endsWith('.js')).sort()) (await import('./features/' + f)).default(ctx);

app.use('/api', (req, res) => res.status(404).json({ error: 'Bulunamadı' }));
// SPA fallback: client routes (/parent/today, /join/<token>) get index.html; /uploads and real files (with an extension) do not.
app.get(/.*/, (req, res, next) => {
  if (req.path.startsWith('/uploads/') || extname(req.path) || !req.accepts('html')) return next();
  res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: WEB }); // root: the path may contain dot folders
});
app.use((e, req, res, next) => {
  if (e.type === 'entity.too.large') return res.status(413).json({ error: 'Dosya çok büyük' });
  if (e.type === 'entity.parse.failed') return res.status(400).json({ error: 'Geçersiz istek' });
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Sunucu hatası' });
});
const port = process.env.PORT || 3000;
export const server = app.listen(port, () => console.log('VisionTeach Connect: http://localhost:' + port));
sms.warnIfDemo();
