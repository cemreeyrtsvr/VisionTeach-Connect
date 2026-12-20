// Files go to the server as data URLs inside JSON (server/index.js parseFile).
export const MAX_FILE_BYTES = 15e6;
export const MAX_IMAGE_SIDE = 1568; // Claude downsizes past this anyway; smaller = cheaper and faster.

export const toDataUrl = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => no(new Error('Dosya okunamadı.'));
  r.readAsDataURL(b);
});

/** Photos → JPEG (0.85) with the long side ≤1568px. PDFs and GIFs pass through (≤15 MB). */
export async function fileToDataUrl(f: File): Promise<string> {
  if (!f.type.startsWith('image/') || f.type === 'image/gif') {
    if (f.size > MAX_FILE_BYTES) throw new Error('Dosya çok büyük (en fazla 15 MB).');
    if (f.type !== 'application/pdf' && !f.type.startsWith('image/')) throw new Error('Fotoğraf ya da PDF seçin.');
    return toDataUrl(f);
  }
  const img = await createImageBitmap(f).catch(() => { throw new Error('Bu fotoğraf açılamadı. JPEG ya da PNG deneyin.'); });
  const k = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL('image/jpeg', 0.85);
}
