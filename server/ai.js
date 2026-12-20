import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
// Server-side refusal fallbacks exist only on these model lines (not on Haiku).
const FALLBACK = /opus-5|sonnet-5-5|fable/.test(MODEL);
let client;

const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: 'string' };
const list = (props) => ({ type: 'array', items: obj(props) });

// file = { mime, b64 } — photos and PDFs go straight to Claude (no OCR: handwriting and faint text need vision).
const fileBlock = f => f.mime === 'application/pdf'
  ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.b64 } }
  : { type: 'image', source: { type: 'base64', media_type: f.mime, data: f.b64 } };

// Test hook: AI_FAKE=1 answers every AI call with fixed sample data shaped by the schema, so AI flows can be
// demoed and tested without ANTHROPIC_API_KEY. Ignored in production. Strings: "Cevap 1", "Soru 2"…; booleans false
// (isCorrect still says true for an exact answer through its own fast path).
const FAKE_LABEL = { q: 'Soru', a: 'Cevap', hint: 'İpucu', title: 'Etkinlik', steps: 'Adımlar', materials: 'Malzeme', description: 'Resim', text: 'Metin', simple: 'Sade metin' };
const FAKE_PAGE = 'Ali sabah erken kalktı. Bahçede kedisiyle oynadı. Sonra annesiyle okula yürüdü.'; // ≥ 5 words: measurable
const fake = (s, key = '', n = 1) => key === 'text' && s.type === 'string' ? FAKE_PAGE : s.type === 'object' ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, fake(v, k, n)]))
  : s.type === 'array' ? [1, 2, 3].map(i => fake(s.items, key, i)) : s.type === 'boolean' ? false : `${FAKE_LABEL[key] ?? key} ${n}`;

async function ask(system, parts, schema, effort = 'low') {
  if (process.env.AI_FAKE === '1' && process.env.NODE_ENV !== 'production') return fake(schema);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) throw Object.assign(new Error('Yapay zekâ ayarlı değil (ANTHROPIC_API_KEY eksik)'), { status: 503 });
  client ??= new Anthropic();
  const params = {
    model: MODEL, max_tokens: 8000, system,
    messages: [{ role: 'user', content: parts.filter(Boolean) }],
    output_config: { effort, format: { type: 'json_schema', schema } },
  };
  let r;
  try {
    r = FALLBACK
      ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await client.messages.create(params);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw Object.assign(new Error('Yapay zekâ şu an yoğun, biraz sonra deneyin'), { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) throw Object.assign(new Error('Yapay zekâ anahtarı geçersiz'), { status: 503 });
    if (e instanceof Anthropic.APIError) throw Object.assign(new Error('Yapay zekâ hatası: ' + e.message), { status: 502 });
    throw e;
  }
  if (r.stop_reason === 'refusal') throw Object.assign(new Error('Yapay zekâ bu içeriği işleyemedi'), { status: 422 });
  if (r.stop_reason === 'max_tokens') throw Object.assign(new Error('Belge çok uzun, daha kısa bir bölüm gönderin'), { status: 422 });
  return JSON.parse(r.content.filter(b => b.type === 'text').map(b => b.text).join(''));
}

const VOICE = 'Yazdıkların görme engelli ya da disleksili bir veliye ekran okuyucuyla sesli okunacak: kısa, açık Türkçe cümleler kullan, emoji ve tablo kullanma.';

export const homeworkKey = (text, file) => ask(
  `İlkokul öğretmen asistanısın. Ödevdeki her soruyu sırayla çıkar; her soru için kısa doğru cevabı ve cevabı söylemeyen bir ipucu yaz. El yazısı ya da silik yazıyı dikkatle oku; okuyamadığın kısmı soruya "(okunamadı)" diye yaz, uydurma. ${VOICE}`,
  [file && fileBlock(file), { type: 'text', text: 'Ödev metni:\n' + (text || '(yalnızca görsel)') }],
  obj({ questions: list({ q: str, a: str, hint: str }) }), 'medium');

export const reading = (file) => ask(
  `Çocuk bu kitap sayfasını velisine sesli okuyacak. Veli sayfayı göremiyor ya da okumakta zorlanıyor. Sayfadaki resmi 2-3 cümleyle betimle (resim yoksa boş bırak). Sayfanın metnine dayanan tam 3 kısa anlama sorusu ve kısa cevaplarını yaz. Sayfadaki metni de text alanına aynen yaz. ${VOICE}`,
  [fileBlock(file), { type: 'text', text: 'Kitap sayfası ektedir.' }],
  obj({ description: str, text: str, questions: list({ q: str, a: str }) }));

export const activities = (subject, topic, notes) => ask(
  `Görme engelli ya da disleksili bir velinin ilkokul çağındaki çocuğuyla evde yapacağı 3 etkinlik öner. Kurallar: hiçbiri görmeyi gerektirmez (dokunma, ses, konuşma, sayma, hareket kullan), hiçbiri uzun okuma gerektirmez, evde bulunan malzemelerle 10-20 dakikada biter. Adımları kısa cümlelerle yaz. ${VOICE}`,
  [{ type: 'text', text: `Ders: ${subject}\nKonu: ${topic}\nGeçen hafta velilerin notları (zorlanılan yerlere ağırlık ver):\n${notes || '(not yok)'}` }],
  obj({ activities: list({ title: str, steps: str, materials: str }) }));

export const readDoc = (file, simplify) => ask(
  `Belgedeki yazıyı okuma sırasıyla metne dök. ${simplify ? 'Ardından simple alanına disleksili bir yetişkin için kısa cümlelerle, önemli bilgiyi (tarih, saat, yapılacak iş) başa alarak sadeleştirilmiş hâlini yaz.' : 'simple alanını boş bırak.'} ${VOICE}`,
  [fileBlock(file), { type: 'text', text: 'Belge ektedir.' }], obj({ text: str, simple: str }));

export const simplify = (text) => ask(
  `Metni disleksili bir yetişkin için sadeleştir: kısa cümleler, yaygın kelimeler, önemli bilgi (tarih, saat, yapılacak iş) başta. Anlamı değiştirme. ${VOICE}`,
  [{ type: 'text', text }], obj({ simple: str }));

const norm = s => String(s).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}/]+/gu, ' ').trim();
export async function isCorrect(question, answer, given) {
  const a = norm(answer), g = norm(given);
  // Exact match, or the numeric core of the answer ("2" for "2 dilim", "1/2" for "2/4 yani 1/2"); anything else goes to the judge.
  const nums = a.match(/\d+(?:\/\d+)?/g) || [];
  if (g && (a === g || a.replace(/\s*\(.*?\)/g, '') === g || (/^\d+(\/\d+)?$/.test(g) && nums.includes(g)))) return true;
  try {
    return (await ask('Bir ilkokul öğrencisinin sözlü cevabını değerlendir. Yazım ve söyleyiş farklarını (örn. "on iki" ile "12") doğru say.',
      [{ type: 'text', text: `Soru: ${question}\nDoğru cevap: ${answer}\nÇocuğun cevabı: ${given}` }], obj({ correct: { type: 'boolean' } }))).correct;
  } catch { return null; } // unknown: the parent still hears the right answer
}
