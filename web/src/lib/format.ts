import type { PostKind } from '@/api/types';

/** 'YYYY-MM-DD' in the device time zone (the server uses the school's TZ; same in practice). */
export const todayStr = () => new Date().toLocaleDateString('sv');
/** '2026-12-19' → '19 Aralık Cumartesi' */
export const fmtDate = (d?: string | null) => (d ? new Date(d + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
/** epoch ms → '19 Ara 14:05' */
export const fmtTime = (t: number) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const KIND_LABEL: Record<PostKind, string> = { homework: 'Ödev', announcement: 'Duyuru', event: 'Etkinlik' };
export const isImageFile = (f?: string | null) => /\.(jpe?g|png|webp|gif)$/i.test(f || '');
export const uploadUrl = (f: string) => '/uploads/' + encodeURIComponent(f);
