import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import crypto from 'node:crypto';

export const DATA = process.env.DATA_DIR || './data';
mkdirSync(DATA + '/uploads', { recursive: true });
export const db = new DatabaseSync(DATA + '/app.db');
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS teachers(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS classes(id INTEGER PRIMARY KEY, teacher_id INTEGER NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS parents(id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT, mode TEXT, pin TEXT, settings TEXT DEFAULT '{}', intro_done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, class_id INTEGER NOT NULL, name TEXT NOT NULL, avatar TEXT DEFAULT '🦊', parent_id INTEGER, invite TEXT UNIQUE NOT NULL, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS codes(phone TEXT PRIMARY KEY, code TEXT, exp INTEGER, tries INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, role TEXT NOT NULL, uid INTEGER NOT NULL, sid INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, class_id INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT DEFAULT '', file TEXT, due TEXT, hint_only INTEGER DEFAULT 0, key TEXT, simple TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS answers(post_id INTEGER, student_id INTEGER, qi INTEGER, given TEXT, correct INTEGER, revealed INTEGER, PRIMARY KEY(post_id, student_id, qi));
CREATE TABLE IF NOT EXISTS submissions(post_id INTEGER, student_id INTEGER, file TEXT, done INTEGER, PRIMARY KEY(post_id, student_id));
CREATE TABLE IF NOT EXISTS weeks(id INTEGER PRIMARY KEY, class_id INTEGER NOT NULL, subject TEXT, topic TEXT, acts TEXT, approved INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS acts_done(week_id INTEGER, student_id INTEGER, ai INTEGER, note TEXT DEFAULT '', created INTEGER, PRIMARY KEY(week_id, student_id, ai));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, from_role TEXT NOT NULL, kind TEXT DEFAULT 'msg', body TEXT DEFAULT '', audio TEXT, created INTEGER, seen INTEGER);
CREATE TABLE IF NOT EXISTS readings(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, data TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS stars(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, reason TEXT, created INTEGER);
`);

export const q = (sql, ...p) => db.prepare(sql).all(...p);
export const one = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export const hash = (s, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(String(s), salt, 32).toString('hex');
export function verify(s, h) {
  if (!h) return false;
  const [salt, x] = h.split(':');
  return crypto.timingSafeEqual(Buffer.from(x, 'hex'), crypto.scryptSync(String(s), salt, 32));
}
export const inviteCode = () => Array.from(crypto.randomBytes(6), b => 'ABCDEFGHJKLMNPRSTUVYZ23456789'[b % 29]).join('');
export const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD in TZ

// Demo data on an empty DB so the app can be shown right after \`docker compose up\`.
export function seed() {
  if (one('SELECT 1 FROM teachers')) return;
  const t = run('INSERT INTO teachers (email,pass,name) VALUES (?,?,?)', 'demo@okul.com', hash('demo1234'), 'Ayşe Öğretmen').lastInsertRowid;
  const c = run('INSERT INTO classes (teacher_id,name) VALUES (?,?)', t, '3-A').lastInsertRowid;
  const p = run('INSERT INTO parents (phone,name,mode,pin,intro_done) VALUES (?,?,?,?,1)', '5551112233', 'Demo Veli', 'voice', hash('1234')).lastInsertRowid;
  const ali = run('INSERT INTO students (class_id,name,avatar,parent_id,invite) VALUES (?,?,?,?,?)', c, 'Ali', '🦁', p, 'ALI123').lastInsertRowid;
  run('INSERT INTO students (class_id,name,avatar,invite) VALUES (?,?,?,?)', c, 'Zeynep', '🐱', 'ZEY456');
  run('INSERT INTO students (class_id,name,avatar,invite) VALUES (?,?,?,?)', c, 'Can', '🐶', 'CAN789');
  const now = Date.now(), d = n => new Date(now + n * 864e5).toLocaleDateString('sv');
  run('INSERT INTO posts (class_id,kind,title,body,due,key,created) VALUES (?,?,?,?,?,?,?)', c, 'homework', 'Matematik: Kesirler',
    '1) 1/2 + 1/2 kaç eder?\n2) 3/4 - 1/4 kaç eder?\n3) 8 dilimlik bir pizzanın 1/4 ü kaç dilimdir?', d(0),
    JSON.stringify([{ q: '1/2 + 1/2 kaç eder?', a: '1 (bir bütün)', hint: 'İki yarım elmayı birleştirince ne olur?' },
      { q: '3/4 - 1/4 kaç eder?', a: '2/4 yani 1/2', hint: 'Paylar çıkarılır, payda aynı kalır.' },
      { q: '8 dilimlik bir pizzanın 1/4 ü kaç dilimdir?', a: '2 dilim', hint: '8 dilimi 4 eşit gruba ayır.' }]), now);
  run('INSERT INTO posts (class_id,kind,title,body,created) VALUES (?,?,?,?,?)', c, 'announcement', 'Veli toplantısı',
    'Sevgili veliler, cuma günü saat 15.00 te sınıfımızda veli toplantısı yapılacaktır. Katılımınızı rica ederim.', now);
  run('INSERT INTO posts (class_id,kind,title,body,due,created) VALUES (?,?,?,?,?,?)', c, 'event', 'Müze gezisi', 'Bilim müzesine gidiyoruz. Yanınıza su alın.', d(5), now);
  run('INSERT INTO weeks (class_id,subject,topic,acts,approved,created) VALUES (?,?,?,?,1,?)', c, 'Matematik', 'Kesirler', JSON.stringify([
    { title: 'Ekmek kesirleri', steps: 'Bir dilim ekmeği birlikte ikiye, sonra dörde bölün. Her parçayı elinizle tutup sayın. Çocuğa sorun: dört parçadan biri kaçta kaçtır?', materials: 'Ekmek' },
    { title: 'Ses ile yarım', steps: 'Dört kez el çırpın. Çocuk bunun yarısı kadar çırpsın. Sonra sekiz kez deneyin.', materials: 'Yok' },
    { title: 'Bardak oyunu', steps: 'Dört bardağın ikisine su koyun. Çocuk bardakları dokunarak saysın: dolu bardaklar kaçta kaçtır?', materials: '4 bardak, su' }]), now);
  run('INSERT INTO messages (student_id,from_role,body,created) VALUES (?,?,?,?)', ali, 'teacher', 'Merhaba, Ali bu hafta kesirlerde çok iyiydi. Evde ekmek etkinliğini deneyebilirsiniz.', now);
}
