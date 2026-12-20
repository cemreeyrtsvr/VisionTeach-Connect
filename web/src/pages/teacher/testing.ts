// Test helpers shared by the teacher page tests (not shipped: only *.test.tsx import it).
import type { Me } from '@/api/types';

export const teacherMe = (withClass = true): Me => ({
  role: 'teacher', teacher: { id: 1, email: 'demo@okul.com', name: 'Ayşe Öğretmen' }, class: withClass ? { id: 1, teacher_id: 1, name: '3-A' } : null,
});
export const signIn = () => localStorage.setItem('tok', 't');
