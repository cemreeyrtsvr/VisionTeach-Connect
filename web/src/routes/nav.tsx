// Main menu per role. A tab is current when the path starts with its `to` (sub pages live under it,
// e.g. /parent/more/settings highlights "Diğer").
import type { ComponentType } from 'react';
import { BookOpen, ChartColumn, Dices, House, Layers, LayoutGrid, Lock, MessageCircle, PenLine, School, Star, TrendingUp, Users } from 'lucide-react';
import type { Role } from '@/api/types';
import { PATHS } from './paths';

export type NavItem = { to: string; label: string; icon: ComponentType<{ 'aria-hidden'?: boolean | 'true' }> };
export const NAV: Record<Role, NavItem[]> = {
  parent: [
    { to: PATHS.parentToday, label: 'Bugün', icon: House },
    { to: PATHS.parentHomework, label: 'Ödevler', icon: BookOpen },
    { to: PATHS.parentTogether, label: 'Birlikte', icon: Users },
    { to: PATHS.parentMessages, label: 'Mesajlar', icon: MessageCircle },
    { to: PATHS.parentMore, label: 'Diğer', icon: LayoutGrid },
  ],
  teacher: [
    { to: PATHS.teacherClass, label: 'Sınıfım', icon: School },
    { to: PATHS.teacherPosts, label: 'Paylaş', icon: PenLine },
    { to: PATHS.teacherWeek, label: 'Haftanın konusu', icon: Layers },
    { to: PATHS.teacherThreads, label: 'Mesajlar', icon: MessageCircle },
    { to: PATHS.teacherSummary, label: 'Haftalık özet', icon: ChartColumn },
    { to: PATHS.teacherImpact, label: 'Etki', icon: TrendingUp },
  ],
  student: [
    { to: PATHS.studentHomework, label: 'Ödevlerim', icon: BookOpen },
    { to: PATHS.studentGames, label: 'Oyunlarım', icon: Dices },
    { to: PATHS.studentStars, label: 'Yıldızlarım', icon: Star },
    { to: PATHS.studentExit, label: 'Veli modu', icon: Lock },
  ],
};
