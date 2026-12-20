// Türkçe Braille (Grade 1, kısaltmasız) çevirici. Saf ESM: tarayıcıda ve Node'da aynı çalışır.
// Çıktılar: Unicode Braille (U+2800 bloğu) ve BRF (North American ASCII Braille; 40 hücre x 25 satır, sayfa sonu \f).
//
// Kaynak doğruluğu:
//  - Harfler, aksan noktası (4), büyük harf işareti (6) ve noktalama: Wikipedia "Turkish Braille" tablosu (kaynağı Türkiye Braille
//    şeması). Bu tabloyu uluslararası Braille ile karşılaştırdım: a-z (q, w, x hariç) uluslararası ile aynıdır, Türkçe harfler ç ğ ı ö ş ü eklidir.
//  - EMİN OLUNMAYANLAR (resmi Türkiye Körler Federasyonu / MEB Braille yönergesiyle doğrulanmadı):
//    * ı = 35 (⠔), i = 24 (⠊). Wikipedia tablosu "ı"yı not düşerek veriyor; yaygın kullanımla uyumlu.
//    * q (12345), w (2456), x (1346): Türk alfabesinde yok; uluslararası karşılıkları kullanıldı.
//    * Sayı işareti ⠼ (3456) ve rakamlar = a-j: Türkiye'de yaygın uygulama, ama Wikipedia sayfasında yok.
//    * Sayıdan sonra a-j harfi gelirse araya ⠰ (56) konur (uluslararası "harf göstergesi"); Türkiye'de aynısı mı belirsiz.
//    * Büyük harf: tek harf ⠠, tamamı büyük kelime ⠠⠠. Çift işaret kuralı Türkçe için doğrulanmadı (uluslararası uygulama).
//    * Sayı içindeki virgül (ondalık) ⠂ ve nokta (binlik, 1.000) ⠲ olarak yazılır ve sayı kipi sürer.
//    * Matematik: + = * / − için tablo (⠰⠢ ⠰⠶ ⠰⠦ ⠰⠒ ⠰⠤); × ve ÷ "*" ve "/" ile aynı yazılır. Kesir (1/2) özel kural uygulanmaz.
//    * Tanınmayan karakterler ⠿ ile gösterilir ve translate().unknown içinde döner.

const cell = dots => String.fromCodePoint(0x2800 + [...dots].reduce((n, d) => n | 1 << (d - 1), 0));
const S = '\u2800'; // boş Braille hücresi (kelime arası)

const LETTER = {
  a: '1', b: '12', c: '14', ç: '16', d: '145', e: '15', f: '124', g: '1245', ğ: '126', h: '125', ı: '35', i: '24', j: '245',
  k: '13', l: '123', m: '134', n: '1345', o: '135', ö: '246', p: '1234', r: '1235', s: '234', ş: '146', t: '2345', u: '136',
  ü: '1256', v: '1236', y: '13456', z: '1356', q: '12345', w: '2456', x: '1346',
};
const DIGIT = { 1: '1', 2: '12', 3: '14', 4: '145', 5: '15', 6: '124', 7: '1245', 8: '125', 9: '24', 0: '245' }; // a-j ile aynı
const NUMBER_SIGN = '3456', CAPITAL = '6', ACCENT = '4', LETTER_SIGN = '56';
const ACCENTED = { â: 'a', î: 'i', û: 'u' };
const PUNCT = {
  '.': '256', ',': '2', ';': '23', ':': '25', '!': '235', '?': '236', '-': '36', "'": '3', '’': '3', '‘': '3',
  '(': '2356', ')': '2356', '[': '2356', ']': '2356', '“': '236', '”': '356', '«': '236', '»': '356',
  '–': ['36', '36'], '—': ['36', '36'], '…': ['256', '256', '256'],
  '+': ['56', '26'], '=': ['56', '2356'], '*': ['56', '236'], '×': ['56', '236'], '/': ['56', '25'], '÷': ['56', '25'], '−': ['56', '36'],
};
const toCells = d => [].concat(d).map(cell).join('');
const DIGIT_LETTER_CELLS = new Set([...'abcdefghij'].map(l => cell(LETTER[l])));

// Türkçe büyük/küçük harf: I→ı, İ→i (toLowerCase bunu yanlış yapar).
const lower = c => c === 'I' ? 'ı' : c === 'İ' ? 'i' : c.toLowerCase();
const isUpper = c => /\p{L}/u.test(c) && c !== lower(c);
const isLetter = c => c !== undefined && /\p{L}/u.test(c);
const isDigit = c => c !== undefined && c >= '0' && c <= '9';

/** Metni Unicode Braille'e çevirir. Satır sonları (\n) korunur. { text, unknown } döner. */
export function translate(input) {
  const unknown = new Set(), out = [];
  for (const line of String(input ?? '').normalize('NFC').split(/\r\n|\r|\n/)) {
    const s = [...line];
    let r = '', num = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i], lc = lower(ch);
      if (isDigit(ch)) { if (!num) r += cell(NUMBER_SIGN); r += cell(DIGIT[ch]); num = true; continue; }
      if (num && (ch === ',' || ch === '.') && isDigit(s[i + 1])) { r += cell(PUNCT[ch]); continue; }
      const wasNum = num; num = false;
      if (isLetter(ch)) {
        const base = ACCENTED[lc] ?? lc;
        if (!(base in LETTER)) { r += cell('123456'); unknown.add(ch); continue; }
        if (wasNum && DIGIT_LETTER_CELLS.has(cell(LETTER[base]))) r += cell(LETTER_SIGN);
        if (isUpper(ch)) {
          let end = i; while (isLetter(s[end + 1])) end++;
          const word = s.slice(i, end + 1);
          if (!isLetter(s[i - 1]) && word.length > 1 && word.every(isUpper)) { r += cell(CAPITAL) + cell(CAPITAL); for (const w of word) r += letter(w, unknown); i = end; continue; }
          r += cell(CAPITAL);
        }
        r += letter(ch, unknown);
      } else if (/\s/u.test(ch)) r += S;
      else if (ch === '"') r += cell(!s[i - 1] || /[\s(\[]/.test(s[i - 1]) ? '236' : '356');
      else if (ch in PUNCT) r += toCells(PUNCT[ch]);
      else if (/\p{C}/u.test(ch)) continue;
      else { r += cell('123456'); unknown.add(ch); }
    }
    out.push(r);
  }
  return { text: out.join('\n'), unknown: [...unknown] };
}
function letter(ch, unknown) {
  const lc = lower(ch), base = ACCENTED[lc] ?? lc;
  if (!(base in LETTER)) { unknown.add(ch); return cell('123456'); }
  return (lc in ACCENTED ? cell(ACCENT) : '') + cell(LETTER[base]);
}
export const toBraille = text => translate(text).text;

// Braille deseni (nokta 1-6 → bit 0-5) sırasıyla 64 ASCII karakter: standart North American ASCII Braille.
const ASCII = " A1B'K2L@CIF/MSP\"E3H9O6R^DJG>NTQ,*5<-U8V.%[$+X!&;:4\\0Z7(_?W]#Y)=";
/** Unicode Braille → BRF (ASCII). Braille olmayan karakterler (\n, \f) olduğu gibi kalır. */
export const toBRF = u => [...u].map(c => { const n = c.codePointAt(0) - 0x2800; return n >= 0 && n < 64 ? ASCII[n] : n === 64 ? ' ' : c; }).join('');

/** Unicode Braille metnini kelime bölmeden satırlara ve sayfalara dizer: [[satır, ...], ...]. width ve lines Infinity olabilir. */
export function layout(u, { width = 40, lines = 25 } = {}) {
  const pages = [[]];
  const push = l => {
    let page = pages.at(-1);
    if (page.length >= lines) pages.push(page = []);
    if (l === '' && !page.length) return; // sayfa başında boş satır olmaz
    page.push(l);
  };
  let blank = false;
  for (const para of u.split('\n')) {
    if (!para.trim()) { blank = true; continue; }
    if (blank && (pages.length > 1 || pages[0].length)) push('');
    blank = false;
    let cur = '';
    for (let w of para.split(S).filter(Boolean)) {
      while ([...w].length > width) { // kelime tek satıra sığmıyorsa tireyle böl
        if (cur) { push(cur); cur = ''; }
        push([...w].slice(0, width - 1).join('') + cell(PUNCT['-'])); w = [...w].slice(width - 1).join('');
      }
      if (cur && [...cur].length + 1 + [...w].length > width) { push(cur); cur = ''; }
      cur = cur ? cur + S + w : w;
    }
    if (cur) push(cur);
  }
  if (pages.length > 1 && !pages.at(-1).length) pages.pop();
  return pages;
}

/** Düz metin → BRF dosyası: 40 hücre, 25 satır, her sayfa \f ile biter. Satır sonu CRLF (Duxbury/gofret yazıcı uyumlu). */
export const formatBRF = (text, { width = 40, lines = 25, eol = '\r\n' } = {}) =>
  layout(translate(text).text, { width, lines }).map(p => p.map(l => toBRF(l) + eol).join('') + '\f').join('');
/** Düz metin → Unicode Braille metni (sayfa yok, satır başına en çok width hücre, satır sonu \n). */
export const formatUnicode = (text, { width = 40 } = {}) =>
  layout(translate(text).text, { width, lines: Infinity })[0].join('\n');
