// TypeScript shapes of every server/index.js endpoint. Keep in sync with the server; the comment above each
// type names the endpoint(s). Dates: `due` is 'YYYY-MM-DD' (school time zone); `created`, `done`, `revealed`, `seen` are epoch ms.
// Uploaded files are names under /uploads/<file>. Files are SENT as data URLs (see lib/files.ts).

export type Role = 'teacher' | 'parent' | 'student';
export type ParentMode = 'voice' | 'easy';
export type PostKind = 'homework' | 'announcement' | 'event';
export type MessageKind = 'msg' | 'meeting' | 'unreadable';
export type Ok = { ok: true };
export type TokenResponse = { token: string };
/** Paged list query: newest first; pass the last item's id as `before` to get older ones. Max limit 50. */
export type PageQuery = { before?: number; limit?: number };

// ---------- settings (parents.settings JSON, free-form on the server) ----------
export type FontChoice = 'atkinson' | 'lexend' | 'verdana';
export type SizeChoice = 'm' | 'l' | 'xl';
export type BgChoice = 'cream' | 'blue' | 'yellow' | 'dark';
export type ParentSettings = { tts: boolean; rate: number; font: FontChoice; size: SizeChoice; bg: BgChoice };

// ---------- GET /api/me ----------
export type Teacher = { id: number; email: string; name: string };
export type ClassRow = { id: number; teacher_id: number; name: string };
export type ChildSummary = { id: number; name: string; avatar: string; class: string };
export type ParentProfile = { name: string | null; phone: string; mode: ParentMode | null; has_pin: boolean; intro_done: boolean; settings: Partial<ParentSettings> };
export type MeTeacher = { role: 'teacher'; teacher: Teacher; class: ClassRow | null };
export type MeParent = { role: 'parent'; parent: ParentProfile; children: ChildSummary[] };
export type MeStudent = { role: 'student'; student: { id: number; name: string; avatar: string }; parent: { mode: ParentMode | null; settings: Partial<ParentSettings> } };
export type Me = MeTeacher | MeParent | MeStudent;

// ---------- auth ----------
/** POST /api/teacher/register */ export type TeacherRegisterBody = { email: string; password: string; name: string };
/** POST /api/teacher/login */ export type TeacherLoginBody = { email: string; password: string };
/** POST /api/parent/sms → demoCode only while SMS_DEMO is on */ export type SmsBody = { phone: string };
export type SmsResponse = { ok: true; demoCode?: string };
/** POST /api/parent/verify */ export type VerifyBody = { phone: string; code: string };
// POST /api/logout → Ok

// ---------- parent profile / children ----------
/** POST /api/parent/link */ export type LinkBody = { invite: string; name?: string };
export type LinkResponse = { ok: true; child: string };
/** PUT /api/parent/profile (every field optional) */
export type ProfileBody = { mode?: ParentMode; name?: string; settings?: Partial<ParentSettings>; intro_done?: boolean; pin?: string };
/** PUT /api/parent/child (selected child via X-Student) */ export type ChildBody = { avatar: string };
// POST /api/parent/student-mode → TokenResponse (student session; the parent session is deleted)
/** POST /api/parent/qr */ export type QrResponse = { svg: string; url: string };
/** POST /api/parent/revoke-devices */ export type RevokeResponse = { ok: true; count: number };
/** POST /api/student/exit → TokenResponse (parent session) */ export type ExitBody = { pin: string };

// ---------- parent: today / posts / check ----------
export type PostBrief = { id: number; kind: PostKind; title: string; due: string | null };
/** GET /api/parent/today */
export type ParentToday = {
  child: { id: number; name: string; avatar: string; note: string };
  posts: PostBrief[]; // last 7 days, no events
  alarms: { id: number; title: string; due: string }[]; // overdue homework without a submission
  unread: number;
  week: { subject: string; topic: string; total: number; done: number } | null;
};
/** GET /api/parent/posts?before&limit — never contains the answer key; qn = question count */
export type ParentPost = {
  id: number; kind: Exclude<PostKind, 'event'>; title: string; body: string; simple: string | null; file: string | null;
  due: string | null; hint_only: 0 | 1; created: number; qn: number; answered: number; done: number | null;
};
/** GET /api/parent/calendar (up to 50 upcoming, oldest first) */
export type CalendarItem = { id: number; kind: PostKind; title: string; body: string; due: string };
/** GET /api/parent/posts/:id/check — given/correct are null until that question is opened */
export type CheckState = { id: number; title: string; hint_only: boolean; questions: { q: string; given: string | null; correct: 0 | 1 | null }[] };
/** POST /api/parent/posts/:id/check/:i (one-shot; 409 if already opened) */ export type CheckBody = { given: string };
/** correct: null = could not be judged. answer is present unless hint_only; then hint (null when correct). */
export type CheckResult = { correct: boolean | null; answer?: string; hint?: string | null };
/** POST /api/parent/posts/:id/photo { file } */ export type HomeworkPhotoResponse = { ok: true; count?: number };
/** POST /api/parent/posts/:id/simplify */ export type SimplifyResponse = { simple: string };
// POST /api/parent/posts/:id/unreadable → Ok (sends an 'unreadable' message to the teacher)
/** POST /api/parent/read */ export type ReadDocBody = { file: string; simplify?: boolean };
export type ReadDocResponse = { text: string; simple: string };

// ---------- parent: reading together ----------
/** POST /api/parent/reading { file } */
export type ReadingStart = { id: number; description: string; text: string; questions: string[] };
/** POST /api/parent/reading/:id/check/:i { given } */ export type ReadingCheckResult = { correct: boolean | null; answer: string };

// ---------- weekly activities ----------
export type Activity = { title: string; steps: string; materials: string };
/** GET /api/parent/week (null when no approved week) */
export type ParentWeek = { id: number; class_id: number; subject: string; topic: string; acts: Activity[]; approved: 1; created: number; done: { ai: number; note: string }[] } | null;
/** POST /api/parent/week/:id/done/:ai */ export type ActDoneBody = { note?: string };

// ---------- messages ----------
/** GET /api/parent/messages, GET /api/teacher/messages/:sid (?before&limit; each page oldest→newest) */
export type Message = { id: number; student_id: number; from_role: 'parent' | 'teacher'; kind: MessageKind; body: string; audio: string | null; created: number; seen: number | null };
/** POST /api/parent/messages, POST /api/teacher/messages/:sid; audio = data URL (audio/*) */
export type MessageBody = { body?: string; kind?: MessageKind; audio?: string };
/** GET /api/teacher/threads */
export type Thread = { id: number; name: string; body: string; kind: MessageKind; from_role: 'parent' | 'teacher'; created: number; audio: string | null; unseen: number };

// ---------- student ----------
/** GET /api/student/posts?before&limit */ export type StudentPost = { id: number; title: string; body: string; file: string | null; due: string | null; done: number | null };
/** POST /api/student/posts/:id/done { file? image data URL } */ export type StudentDoneBody = { file?: string };
/** GET /api/student/games */ export type StudentGames = { topic: string; acts: string[]; done: number[] } | null;
/** GET /api/student/stars (student or parent) */ export type Stars = { total: number; streak: number; badges: string[] };
// POST /api/star → Ok (Braille win; max 5 per day)

// ---------- teacher ----------
/** POST /api/teacher/class */ export type ClassBody = { name: string };
/** GET /api/teacher/students */
export type TeacherStudent = { id: number; name: string; avatar: string; invite: string; note: string; parent: string | null; mode: ParentMode | null; phone: string | null };
/** POST /api/teacher/students */ export type StudentBody = { name: string };
/** PUT /api/teacher/students/:id */ export type StudentNoteBody = { note: string };
/** GET /api/teacher/posts?before&limit */
export type TeacherPostBrief = { id: number; kind: PostKind; title: string; due: string | null; created: number; qn: number; done: number };
/** POST /api/teacher/posts — file = image/PDF data URL */
export type NewPostBody = { kind: PostKind; title: string; body?: string; due?: string; hint_only?: boolean; file?: string };
export type NewPostResponse = { id: number; warning?: string };
export type KeyItem = { q: string; a: string; hint: string };
/** GET /api/teacher/posts/:id */
export type TeacherPost = {
  id: number; class_id: number; kind: PostKind; title: string; body: string; file: string | null; due: string | null;
  hint_only: 0 | 1; key: KeyItem[]; simple: string | null; created: number;
  log: { name: string; qi: number; given: string; correct: 0 | 1 | null; revealed: number }[];
  submissions: { name: string; file: string | null; done: number }[];
};
/** PUT /api/teacher/posts/:id → reset = true when the key changed (family checks are cleared) */
export type UpdatePostBody = { key?: KeyItem[]; hint_only?: boolean };
export type UpdatePostResponse = { ok: true; reset: boolean };
// POST /api/teacher/posts/:id/key → Ok (regenerates the key with AI), DELETE /api/teacher/posts/:id → Ok
/** GET /api/teacher/week (latest, approved or not) */
export type TeacherWeek = { id: number; class_id: number; subject: string; topic: string; acts: Activity[]; approved: 0 | 1; created: number } | null;
/** POST /api/teacher/week (AI suggests 3 activities) */ export type NewWeekBody = { subject: string; topic: string };
/** PUT /api/teacher/week/:id */ export type UpdateWeekBody = { acts: Activity[]; approved: boolean };
/** GET /api/teacher/summary (last 7 days) */
export type Summary = {
  total: number;
  homework: { id: number; title: string; due: string | null; done: number; checked: number }[];
  week: { topic: string; families: number } | null;
  hard: { title: string; wrong: number }[];
  notes: { name: string; note: string }[];
  waiting: { id: number; name: string; body: string; kind: MessageKind }[];
};
/** GET /api/teacher/impact */
export type Impact = {
  families: number;
  months: { month: string; active: number; four: number; acts: number }[]; // month = 'YYYY-MM'
  byMode: { mode: ParentMode; families: number; active: number; acts: number }[];
  current: string;
};

/** Error body of every failing endpoint (Turkish, user-facing). */
export type ApiErrorBody = { error: string };

// ---------- Veli sayfaları 2: ayarlar, okuma ölçümü/gelişimi, bildirimler, WebAuthn (dosya sonuna eklendi) ----------
/** parents.settings içindeki ek anahtarlar (docs/api/camera.md, braille.md). Sunucu nesneyi bütünüyle değiştirir: hep birleştirip gönderin. */
export type ParentSettingsX = ParentSettings & { cameraGuide?: boolean; autoCapture?: boolean; autoBraille?: boolean };
/** POST /api/parent/reading/:id/metrics */ export type ReadingMetricsBody = { durationMs: number; transcript?: string };
export type ReadingMetrics = {
  id: number; readingId: number; source: 'speech' | 'timer'; fallback: boolean; words: number; read: number; notReached: number;
  correct: number | null; substituted: number | null; skipped: number | null; inserted: number | null;
  accuracy: number | null; wpm: number; confusions: Record<string, { count: number; examples: [string, string][] }>;
};
export type ReadingWeek = { start: string; readings: number; wpm: number | null; classMedian: number | null };
export type ReadingReason = { code: 'slow' | 'confusion'; pattern?: string; text: string };
/** GET /api/parent/reading-progress (öğrenci rolü erişemez; arayüzde "tanı" dili kullanmayın, notice/message olduğu gibi gösterilir) */
export type ReadingProgress = {
  student: { id: number; name: string };
  weeks: ReadingWeek[];
  readings: { id: number; readingId: number; created: number; wpm: number; accuracy: number | null; words: number; source: 'speech' | 'timer'; description: string }[];
  status: 'insufficient' | 'ok' | 'attention'; count: number; needed: number; medianWpm: number | null; classMedian: number | null;
  reasons: ReadingReason[]; message: string | null; notice: string;
};
/** GET /api/push/key */ export type PushKey = { key: string };
/** POST /api/push/test */ export type PushTestResponse = { ok: true; sent: number };
export type Reminder = { id: number; student_id: number; at: number; title: string; body: string; url: string | null };
/** POST /api/reminders — minutes ya da at (ISO metin / ms) */
export type ReminderBody = { title: string; body?: string; minutes?: number; at?: string | number };
/** GET /api/webauthn/credentials */ export type WebauthnCred = { id: number; label: string; created: number };
/** GET /api/teacher/reading-flags — only students with status 'attention'; notice is shown verbatim */
export type ReadingFlagReason = { code: 'slow' | 'confusion'; text: string; pattern?: string };
export type TeacherReadingFlags = {
  notice: string;
  classMedian: number | null;
  students: { id: number; name: string; avatar: string; count: number; medianWpm: number; classMedian: number | null; reasons: ReadingFlagReason[] }[];
};

// ---------- braille (docs/api/braille.md) ----------
/** GET /api/parent/braille/new?since=<ms> — new homework/announcements since 'since'; keep 'now' as the next 'since' */
export type BrailleNew = {
  now: number; student_id: number;
  items: { id: number; kind: Exclude<PostKind, 'event'>; title: string; due: string | null; created: number; links: { brf: string; txt: string; html: string } }[];
};

// ---------- student exit (WebAuthn) and camera guidance ----------
/** GET /api/webauthn/unlock/status (student) */ export type UnlockStatus = { available: boolean };
/** POST /api/webauthn/unlock/verify { response } → TokenResponse (parent) */ export type UnlockVerifyBody = { response: unknown };
/** Extra keys in parents.settings (docs/api/camera.md); missing means on. */ export type CameraSettings = { cameraGuide?: boolean; autoCapture?: boolean };
