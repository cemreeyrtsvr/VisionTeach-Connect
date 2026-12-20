// Okuma hizalama: sayfanın metni (beklenen) ile konuşma tanımanın transkriptini (okunan) kelime düzeyinde
// karşılaştırır; doğru okuma hızı (wpm), doğruluk ve harf karıştırma örüntülerini üretir.
// Saf ESM: tarayıcıda ve Node'da aynen çalışır, bağımlılığı yoktur. Sunucu sonucu her zaman kendisi yeniden hesaplar.
//
// Yöntem: Needleman-Wunsch. Eşleşme 0, kelime atlama/ekleme 1, yer değiştirme 0.2-1 (benzer kelimeler daha ucuz).
// Konuşma tanıma hataları: yalnızca (1) transkript sayfayla yeterince örtüşüyorsa ve (2) kelime içi TEK harf
// değişmişse karıştırma sayılır; sesli benzerliği yüksek çiftler (m/n, p/b, ı/i, u/n) bir okumada en az 2 kez gerekir.
// Bu bir tanı aracı değildir; çıktı yalnızca eğilim göstermek içindir.

export const MIN_WORDS = 5; // bundan kısa sayfada hız anlamsız
export const MAX_WORDS = 1500; // O(n*m) hizalamayı sınırlar
export const MIN_MS = 3000;
export const MAX_MS = 30 * 60e3;
export const MAX_WPM = 400; // üstü, ilkokul çocuğu için gerçekçi değil: süre ya da metin yanlış
export const MIN_ACCURACY = 0.5; // altında transkript sayfayla eşleşmiyor sayılır (gürültü, yanlış sayfa) → zamanlayıcıya düşülür

/** Harf karıştırma çiftleri (yönsüz). Anahtar, arayüzde ve veritabanında kullanılan etikettir. */
export const PAIRS = [['b', 'd'], ['p', 'b'], ['p', 'q'], ['m', 'n'], ['u', 'n'], ['ı', 'i']];
/** Bir okumada karıştırma sayılması için gereken en az tekrar (varsayılan 1). */
export const MIN_HITS = { 'p↔b': 2, 'm↔n': 2, 'u↔n': 2, 'ı↔i': 2 };

export class ReadingError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Türkçe küçük harf, noktalama yok; kelime dizisi. "İ"→"i", "I"→"ı", â/î/û → a/i/u. */
export function normalize(text) {
  return String(text ?? '').normalize('NFC').toLocaleLowerCase('tr')
    .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
    .replace(/['’‘`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
}

function lev(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const subCost = (a, b) => a === b ? 0 : 0.2 + 0.8 * lev(a, b) / Math.max(a.length, b.length);

/**
 * Kelime dizilerini hizalar. Dönüş: [{t:'ok'|'sub'|'skip'|'ins', e?, h?}] — beklenen sırayla.
 * 'ok' doğru, 'sub' yanlış okunan, 'skip' atlanan, 'ins' fazladan söylenen kelime.
 */
export function align(exp, heard) {
  const n = exp.length, m = heard.length, W = m + 1, D = new Float64Array((n + 1) * W);
  for (let i = 0; i <= n; i++) D[i * W] = i;
  for (let j = 0; j <= m; j++) D[j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    D[i * W + j] = Math.min(D[(i - 1) * W + j - 1] + subCost(exp[i - 1], heard[j - 1]), D[(i - 1) * W + j] + 1, D[i * W + j - 1] + 1);
  const ops = [], eq = (x, y) => Math.abs(x - y) < 1e-9;
  for (let i = n, j = m; i > 0 || j > 0;) {
    if (i && j && eq(D[i * W + j], D[(i - 1) * W + j - 1] + subCost(exp[i - 1], heard[j - 1]))) {
      ops.push({ t: exp[i - 1] === heard[j - 1] ? 'ok' : 'sub', e: exp[i - 1], h: heard[j - 1] }); i--; j--;
    } else if (i && eq(D[i * W + j], D[(i - 1) * W + j] + 1)) ops.push({ t: 'skip', e: exp[--i] });
    else ops.push({ t: 'ins', h: heard[--j] });
  }
  return ops.reverse();
}

/** Yanlış okunan bir kelime çifti için örüntü etiketi ('b↔d', ..., 'ters') ya da undefined. */
export function confusion(e, h) {
  if (e.length === h.length && e.length >= 3) {
    const at = [...e].map((c, i) => c === h[i] ? -1 : i).filter(i => i >= 0);
    if (at.length === 1) {
      const a = e[at[0]], b = h[at[0]];
      const p = PAIRS.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
      if (p) return p.join('↔');
    }
  }
  if (e.length >= 2 && e.length <= 6 && h === [...e].reverse().join('')) return 'ters'; // "ev" ↔ "ve"
}

const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
function checkMs(ms) {
  if (!Number.isFinite(ms) || ms < MIN_MS || ms > MAX_MS) throw new ReadingError('ms', 'Okuma süresi geçersiz');
  return ms;
}
function checkWpm(wpm) {
  if (wpm > MAX_WPM) throw new ReadingError('fast', 'Süre çok kısa görünüyor, lütfen yeniden ölçün');
  return round(wpm);
}
function words(text) {
  const w = normalize(text);
  if (w.length < MIN_WORDS) throw new ReadingError('short', 'Bu sayfada ölçülecek kadar metin yok');
  if (w.length > MAX_WORDS) throw new ReadingError('long', 'Metin çok uzun');
  return w;
}

/** Yalnızca süre: sayfanın tamamı okundu varsayılır. wpm = kelime sayısı / dakika. */
export function timerReading({ text, ms }) {
  const exp = words(text); checkMs(ms);
  return { source: 'timer', words: exp.length, read: exp.length, correct: null, substituted: null, skipped: null, inserted: null,
    notReached: 0, accuracy: null, wpm: checkWpm(exp.length / (ms / 60000)), confusions: {} };
}

/**
 * Konuşma tanıma transkriptiyle ölçüm. Dönüş:
 *  words (beklenen), correct, substituted, skipped (okunan aralıkta atlanan), inserted (fazladan),
 *  read = correct + substituted, notReached (sayfa sonunda hiç okunmayan),
 *  accuracy = correct / (words - notReached), wpm = correct / dakika,
 *  reliable (transkript sayfayla örtüşüyor mu), confusions { 'b↔d': {count, examples:[[beklenen, okunan]]} }, ops.
 */
export function speechReading({ text, transcript, ms }) {
  const exp = words(text); checkMs(ms);
  const heard = normalize(transcript).slice(0, MAX_WORDS), ops = align(exp, heard);
  const n = t => ops.filter(o => o.t === t).length;
  let last = -1; ops.forEach((o, i) => { if (o.t === 'ok' || o.t === 'sub') last = i; });
  const notReached = ops.slice(last + 1).filter(o => o.t === 'skip').length;
  const correct = n('ok'), attempted = exp.length - notReached, accuracy = attempted ? correct / attempted : 0;
  const reliable = attempted >= MIN_WORDS && accuracy >= MIN_ACCURACY;
  const found = {};
  if (reliable) for (const o of ops) {
    const k = o.t === 'sub' && confusion(o.e, o.h);
    if (k) (found[k] ??= { count: 0, examples: [] }, found[k].count++, found[k].examples.length < 3 && found[k].examples.push([o.e, o.h]));
  }
  const confusions = Object.fromEntries(Object.entries(found).filter(([k, v]) => v.count >= (MIN_HITS[k] || 1)));
  return { source: 'speech', words: exp.length, correct, substituted: n('sub'), skipped: n('skip') - notReached, inserted: n('ins'),
    read: correct + n('sub'), notReached, accuracy: round(accuracy, 3), wpm: checkWpm(correct / (ms / 60000)), reliable, confusions, ops };
}

/**
 * Tek giriş noktası. Transkript boşsa ya da sayfayla örtüşmüyorsa zamanlayıcı sonucuna düşer (fallback: true).
 * Hata durumunda ReadingError ('short' | 'long' | 'ms' | 'fast') fırlatır; message Türkçe, kullanıcıya gösterilebilir.
 */
export function analyzeReading({ text, transcript, ms }) {
  if (normalize(transcript).length) {
    const r = speechReading({ text, transcript, ms });
    if (r.reliable) return r;
    return { ...timerReading({ text, ms }), fallback: true };
  }
  return timerReading({ text, ms });
}
