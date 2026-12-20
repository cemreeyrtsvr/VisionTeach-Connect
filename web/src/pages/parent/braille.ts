// Braille files (docs/api/braille.md). The endpoints need the Authorization header, so a plain <a href> cannot
// download them: we fetch the blob (api() only parses JSON, hence this small helper) and save/open it.
import { ApiError, MSG } from '@/api/client';
import { store } from '@/auth/store';

export type BrailleFormat = 'brf' | 'txt' | 'html';
export const brailleUrl = (postId: number, format: BrailleFormat) => `/api/parent/posts/${postId}/braille?format=${format}`;

export async function fetchBraille(url: string, fallbackName = 'odev.brf'): Promise<{ blob: Blob; filename: string }> {
  const headers: Record<string, string> = {};
  if (store.token) headers.authorization = 'Bearer ' + store.token;
  if (store.child) headers['x-student'] = store.child;
  let res: Response;
  try { res = await fetch(url, { headers }); } catch { throw new ApiError(0, MSG.network); }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    throw new ApiError(res.status, typeof body?.error === 'string' && body.error ? body.error : res.status === 401 ? MSG.expired : MSG.generic);
  }
  const filename = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? fallbackName;
  return { blob: await res.blob(), filename };
}

export function saveBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
