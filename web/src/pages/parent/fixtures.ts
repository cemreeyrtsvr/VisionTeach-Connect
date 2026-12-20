// Test helpers shared by the parent page tests (not imported by app code).
export const kid = { id: 1, name: 'Ali', avatar: '🦁', class: '3-A' };
export const parentMe = (mode: 'voice' | 'easy' = 'voice', settings: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => ({
  role: 'parent', children: [kid],
  parent: { name: 'Ayşe Yılmaz', phone: '5551112233', mode, has_pin: true, intro_done: true, settings }, ...over,
});
export const studentMe = { role: 'student', student: { id: 1, name: 'Ali', avatar: '🦁' }, parent: { mode: 'voice', settings: {} } };
