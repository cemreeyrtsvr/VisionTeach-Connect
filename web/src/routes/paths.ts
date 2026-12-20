// Every URL of the app. Pages link with these constants, never with string literals.
import type { MeParent, Role } from '@/api/types';

export const PATHS = {
  home: '/',
  parentLogin: '/login/parent',
  teacherLogin: '/login/teacher',
  join: '/join/:token',

  setupChild: '/parent/setup/child',
  setupMode: '/parent/setup/mode',
  setupPin: '/parent/setup/pin',
  setupIntro: '/parent/setup/intro',

  parentToday: '/parent/today',
  parentHomework: '/parent/homework',
  parentCheck: '/parent/homework/:id',
  parentTogether: '/parent/together',
  parentReading: '/parent/together/reading',
  parentBraille: '/parent/together/braille',
  parentMessages: '/parent/messages',
  parentMore: '/parent/more',
  parentCalendar: '/parent/more/calendar',
  parentChild: '/parent/more/child',
  parentDocument: '/parent/more/document',
  parentSettings: '/parent/more/settings',

  teacherClass: '/teacher/class',
  teacherPosts: '/teacher/posts',
  teacherPost: '/teacher/posts/:id',
  teacherWeek: '/teacher/week',
  teacherThreads: '/teacher/messages',
  teacherThread: '/teacher/messages/:studentId',
  teacherSummary: '/teacher/summary',
  teacherImpact: '/teacher/impact',

  studentHomework: '/student/homework',
  studentGames: '/student/games',
  studentBraille: '/student/games/braille',
  studentStars: '/student/stars',
  studentExit: '/student/exit',
} as const;

/** Fills :params — to(PATHS.parentCheck, { id: 5 }) → '/parent/homework/5'. */
export const to = (path: string, params: Record<string, string | number>) =>
  path.replace(/:(\w+)/g, (_, k: string) => encodeURIComponent(String(params[k] ?? '')));

export const ROLE_HOME: Record<Role, string> = {
  parent: PATHS.parentToday,
  teacher: PATHS.teacherClass,
  student: PATHS.studentHomework,
};

/** Parent setup order (old client's gate): child → mode → PIN → intro. */
export const gatePath = (me: MeParent): string | null =>
  !me.children.length ? PATHS.setupChild
    : !me.parent.mode ? PATHS.setupMode
      : !me.parent.has_pin ? PATHS.setupPin
        : !me.parent.intro_done ? PATHS.setupIntro
          : null;
