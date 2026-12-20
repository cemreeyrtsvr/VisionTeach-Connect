// Quick check of a chosen photo (docs/api/camera.md "Seçilen dosyalar için kalite kontrolü"): too dark, too bright or blurry.
// Never blocks: any failure (no createImageBitmap, broken file) returns [] and the file goes on as is.
export type PhotoIssue = 'dark' | 'bright' | 'blurry';

export const ISSUE_TEXT: Record<PhotoIssue, string> = {
  dark: 'Fotoğraf çok karanlık görünüyor.',
  bright: 'Fotoğraf çok parlak görünüyor.',
  blurry: 'Fotoğraf bulanık görünüyor.',
};

export async function checkPhoto(file: File): Promise<PhotoIssue[]> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return [];
  try {
    const { assessPhoto, rgbaToGray } = await import('@shared/camera-quality.js');
    const bmp = await createImageBitmap(file);
    const w = 160, h = Math.max(1, Math.round(bmp.height * w / bmp.width));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!x) return [];
    x.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return assessPhoto(rgbaToGray(x.getImageData(0, 0, w, h).data, w, h)).issues;
  } catch { return []; }
}
