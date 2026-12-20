// Route table. Every page is code-split with React.lazy (one chunk per page).
import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/AppShell';
import { AnonymousOnly, RequireRole } from './guards';
import { PATHS } from './paths';

const p = (path: string) => path.replace(/^\//, ''); // nested <Route path> is relative

const Home = lazy(() => import('@/pages/Home'));
const ParentLogin = lazy(() => import('@/pages/auth/ParentLogin'));
const TeacherLogin = lazy(() => import('@/pages/auth/TeacherLogin'));
const Join = lazy(() => import('@/pages/auth/Join'));
const NotFound = lazy(() => import('@/pages/NotFound'));

const SetupChild = lazy(() => import('@/pages/setup/LinkChild'));
const SetupMode = lazy(() => import('@/pages/setup/ChooseMode'));
const SetupPin = lazy(() => import('@/pages/setup/SetPin'));
const SetupIntro = lazy(() => import('@/pages/setup/Intro'));

const ParentToday = lazy(() => import('@/pages/parent/Today'));
const ParentHomework = lazy(() => import('@/pages/parent/Homework'));
const ParentCheck = lazy(() => import('@/pages/parent/Check'));
const ParentTogether = lazy(() => import('@/pages/parent/Together'));
const ParentReading = lazy(() => import('@/pages/parent/Reading'));
const BrailleGame = lazy(() => import('@/pages/parent/BrailleGame'));
const ParentMessages = lazy(() => import('@/pages/parent/Messages'));
const ParentCalendar = lazy(() => import('@/pages/parent/Calendar'));
const ParentChild = lazy(() => import('@/pages/parent/Child'));
const ParentDocument = lazy(() => import('@/pages/parent/Document'));
const ParentSettings = lazy(() => import('@/pages/parent/Settings'));
const ParentMore = lazy(() => import('@/pages/parent/More'));

const TeacherClass = lazy(() => import('@/pages/teacher/Class'));
const TeacherPosts = lazy(() => import('@/pages/teacher/Posts'));
const TeacherPostDetail = lazy(() => import('@/pages/teacher/PostDetail'));
const TeacherWeek = lazy(() => import('@/pages/teacher/Week'));
const TeacherThreads = lazy(() => import('@/pages/teacher/Threads'));
const TeacherThread = lazy(() => import('@/pages/teacher/Thread'));
const TeacherSummary = lazy(() => import('@/pages/teacher/Summary'));
const TeacherImpact = lazy(() => import('@/pages/teacher/Impact'));

const StudentHomework = lazy(() => import('@/pages/student/Homework'));
const StudentGames = lazy(() => import('@/pages/student/Games'));
const StudentStars = lazy(() => import('@/pages/student/Stars'));
const StudentExit = lazy(() => import('@/pages/student/Exit'));

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Home />} />
        <Route element={<AnonymousOnly />}>
          <Route path={p(PATHS.parentLogin)} element={<ParentLogin />} />
          <Route path={p(PATHS.teacherLogin)} element={<TeacherLogin />} />
        </Route>
        <Route path={p(PATHS.join)} element={<Join />} />

        <Route element={<RequireRole role="parent" />}>
          <Route path={p(PATHS.setupChild)} element={<SetupChild />} />
          <Route path={p(PATHS.setupMode)} element={<SetupMode />} />
          <Route path={p(PATHS.setupPin)} element={<SetupPin />} />
          <Route path={p(PATHS.setupIntro)} element={<SetupIntro />} />
          <Route path={p(PATHS.parentToday)} element={<ParentToday />} />
          <Route path={p(PATHS.parentHomework)} element={<ParentHomework />} />
          <Route path={p(PATHS.parentCheck)} element={<ParentCheck />} />
          <Route path={p(PATHS.parentTogether)} element={<ParentTogether />} />
          <Route path={p(PATHS.parentReading)} element={<ParentReading />} />
          <Route path={p(PATHS.parentBraille)} element={<BrailleGame />} />
          <Route path={p(PATHS.parentMessages)} element={<ParentMessages />} />
          <Route path={p(PATHS.parentMore)} element={<ParentMore />} />
          <Route path={p(PATHS.parentCalendar)} element={<ParentCalendar />} />
          <Route path={p(PATHS.parentChild)} element={<ParentChild />} />
          <Route path={p(PATHS.parentDocument)} element={<ParentDocument />} />
          <Route path={p(PATHS.parentSettings)} element={<ParentSettings />} />
        </Route>

        <Route element={<RequireRole role="teacher" />}>
          <Route path={p(PATHS.teacherClass)} element={<TeacherClass />} />
          <Route path={p(PATHS.teacherPosts)} element={<TeacherPosts />} />
          <Route path={p(PATHS.teacherPost)} element={<TeacherPostDetail />} />
          <Route path={p(PATHS.teacherWeek)} element={<TeacherWeek />} />
          <Route path={p(PATHS.teacherThreads)} element={<TeacherThreads />} />
          <Route path={p(PATHS.teacherThread)} element={<TeacherThread />} />
          <Route path={p(PATHS.teacherSummary)} element={<TeacherSummary />} />
          <Route path={p(PATHS.teacherImpact)} element={<TeacherImpact />} />
        </Route>

        <Route element={<RequireRole role="student" />}>
          <Route path={p(PATHS.studentHomework)} element={<StudentHomework />} />
          <Route path={p(PATHS.studentGames)} element={<StudentGames />} />
          <Route path={p(PATHS.studentBraille)} element={<BrailleGame />} />
          <Route path={p(PATHS.studentStars)} element={<StudentStars />} />
          <Route path={p(PATHS.studentExit)} element={<StudentExit />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
