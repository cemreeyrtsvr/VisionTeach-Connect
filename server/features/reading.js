// Okuma gelişimi: birlikte okuma ölçümleri, veli ilerleme sayfası, öğretmen işaret listesi. Sözleşme: docs/api/reading.md
// Bu bilgiyi yalnızca veli ve öğretmen görür (öğrenci rolü auth ile dışarıda).
import { db } from '../db.js';
import { analyzeReading, ReadingError } from '../../shared/reading-align.js';
import { RULES, TEACHER_NOTICE, NOTICE, classMedian, evaluate, mondayMs, weekKey } from '../../shared/reading-flags.js';

db.exec(`CREATE TABLE IF NOT EXISTS reading_metrics(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, reading_id INTEGER NOT NULL UNIQUE,
  wpm REAL NOT NULL, accuracy REAL, words INTEGER NOT NULL, confusions TEXT NOT NULL DEFAULT '{}', source TEXT NOT NULL CHECK (source IN ('speech','timer')), created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS reading_metrics_student ON reading_metrics(student_id, created);`);

const WEEK = 7 * 864e5;
const mean = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;

export default function ({ app, auth, child, tclass, q, one, run, fail, need, now }) {
  const parse = r => ({ ...r, confusions: JSON.parse(r.confusions) });
  const classRows = (classId, since) => q(`SELECT m.student_id, m.wpm, m.words, m.created FROM reading_metrics m JOIN students s ON s.id=m.student_id
    WHERE s.class_id=? AND m.created>=?`, classId, since);
  const own = (sid, since) => q('SELECT * FROM reading_metrics WHERE student_id=? AND created>=? ORDER BY created', sid, since).map(parse);
  const winStart = () => now() - RULES.windowWeeks * WEEK;

  // Sunucu kendisi hesaplar: istemciden yalnızca transkript ve süre gelir; sayfa metni veritabanındadır.
  app.post('/api/parent/reading/:id/metrics', auth('parent'), (req, res) => {
    const c = child(req), row = need(one('SELECT * FROM readings WHERE id=? AND student_id=?', req.params.id, c.id));
    const { transcript = '', durationMs } = req.body ?? {};
    if (typeof transcript !== 'string' || transcript.length > 20000) fail(400, 'Okunan metin geçersiz');
    let m;
    try { m = analyzeReading({ text: JSON.parse(row.data).text, transcript, ms: Number(durationMs) }); }
    catch (e) { if (e instanceof ReadingError) fail(400, e.message); throw e; }
    const created = now();
    const id = run('INSERT OR REPLACE INTO reading_metrics (id,student_id,reading_id,wpm,accuracy,words,confusions,source,created) VALUES ((SELECT id FROM reading_metrics WHERE reading_id=?),?,?,?,?,?,?,?,?)',
      row.id, c.id, row.id, m.wpm, m.accuracy, m.words, JSON.stringify(m.confusions), m.source, created).lastInsertRowid;
    const { ops, reliable, ...out } = m;
    res.json({ id: Number(id), readingId: row.id, ...out, fallback: !!m.fallback });
  });

  app.get('/api/parent/reading-progress', auth('parent'), (req, res) => {
    const c = child(req), t = now(), first = new Date(mondayMs(t)); first.setDate(first.getDate() - 11 * 7);
    const since = first.getTime(), mine = own(c.id, since), cls = classRows(c.class_id, since);
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(since); d.setDate(d.getDate() + i * 7); return weekKey(d.getTime()); }).map(start => ({
      start, readings: mine.filter(r => weekKey(r.created) === start).length,
      wpm: mean(mine.filter(r => weekKey(r.created) === start).map(r => r.wpm)),
      classMedian: ((x) => x == null ? null : Math.round(x * 10) / 10)(classMedian(cls.filter(r => weekKey(r.created) === start), RULES)),
    }));
    const desc = Object.fromEntries(q('SELECT id,data FROM readings WHERE student_id=? AND created>=?', c.id, since - WEEK).map(r => [r.id, JSON.parse(r.data).description || '']));
    const ev = evaluate(mine, classMedian(cls, RULES, winStart()), RULES, t);
    res.json({ student: { id: c.id, name: c.name }, weeks, ...ev, notice: NOTICE,
      readings: mine.slice().reverse().slice(0, 100).map(r => ({ id: r.id, readingId: r.reading_id, created: r.created, wpm: r.wpm, accuracy: r.accuracy, words: r.words, source: r.source, description: desc[r.reading_id] || '' })) });
  });

  app.get('/api/teacher/reading-flags', auth('teacher'), (req, res) => {
    const cls = tclass(req), t = now(), since = winStart(), med = classMedian(classRows(cls.id, since), RULES, since);
    const students = q('SELECT id,name,avatar FROM students WHERE class_id=? ORDER BY name', cls.id)
      .map(s => ({ ...s, ...evaluate(own(s.id, since), med, RULES, t) })).filter(s => s.status === 'attention')
      .map(({ id, name, avatar, count, medianWpm, classMedian, reasons }) => ({ id, name, avatar, count, medianWpm, classMedian, reasons }));
    res.json({ notice: TEACHER_NOTICE, classMedian: med, students });
  });
}
