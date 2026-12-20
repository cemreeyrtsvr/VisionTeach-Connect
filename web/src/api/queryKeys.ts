// Every react-query key lives here so invalidation is predictable. Rules (see CONVENTIONS.md):
// - First segment is the role scope ('me', 'parent', 'teacher', 'student'); invalidate a whole scope with qk.parent.all.
// - Parent data depends on the selected child; switching child clears every query except 'me' (useSession.setChild).
export const qk = {
  me: ['me'] as const,
  parent: {
    all: ['parent'] as const,
    today: ['parent', 'today'] as const,
    posts: ['parent', 'posts'] as const,
    check: (id: number | string) => ['parent', 'check', String(id)] as const,
    calendar: ['parent', 'calendar'] as const,
    week: ['parent', 'week'] as const,
    messages: ['parent', 'messages'] as const,
    stars: ['parent', 'stars'] as const,
  },
  teacher: {
    all: ['teacher'] as const,
    students: ['teacher', 'students'] as const,
    posts: ['teacher', 'posts'] as const,
    post: (id: number | string) => ['teacher', 'post', String(id)] as const,
    week: ['teacher', 'week'] as const,
    threads: ['teacher', 'threads'] as const,
    messages: (sid: number | string) => ['teacher', 'messages', String(sid)] as const,
    summary: ['teacher', 'summary'] as const,
    impact: ['teacher', 'impact'] as const,
  },
  student: {
    all: ['student'] as const,
    posts: ['student', 'posts'] as const,
    games: ['student', 'games'] as const,
    stars: ['student', 'stars'] as const,
  },
};

// Veli sayfaları 2 (Child, Reading, Settings) anahtarları. İlk parça 'parent': çocuk değişince temizlenir (qk.parent.all ile de geçersiz kılınır).
export const qkParentX = {
  readingProgress: ['parent', 'reading-progress'] as const,
  childPosts: ['parent', 'child-posts'] as const,
  reminders: ['parent', 'reminders'] as const,
  credentials: ['parent', 'webauthn-credentials'] as const,
  pushState: ['parent', 'push-state'] as const,
};
/** Teacher reading flags (docs/api/reading.md). Starts with 'teacher', so qk.teacher.all covers it. */
export const qkTeacherReading = { flags: ['teacher', 'reading-flags'] as const };
