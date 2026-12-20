// Okuma gelişimi: erken uyarı kuralı (saf ESM, sunucuda çalışır; arayüz de etiketleri kullanabilir).
// Bu bir tanı değildir: kural yalnızca "öğretmenle konuşmaya değer" işaretleri bulur ve bilinçli olarak muhafazakârdır.
//
// Uyarı iki durumda çıkar (biri yeterli):
//  1. YAVAŞLIK: son `windowWeeks` haftada en az `minReadings` ölçüm (her biri en az `minWords` kelime) VAR,
//     çocuğun wpm medyanı sınıfın ortanca hızının `lowRatio` katından düşük VE okuması olan SON `lowWeeks` haftanın
//     her birinin medyanı da bu eşiğin altında. Sınıf karşılaştırması için en az `minClassStudents` öğrencinin ölçümü
//     gerekir; yoksa yavaşlık kuralı hiç çalışmaz.
//  2. HARF KARIŞTIRMA: aynı örüntü ('b↔d', 'ters', ...) son `windowWeeks` haftada en az `confusionReadings` FARKLI
//     okumada görüldü (her okumada örüntünün görülmesi için gereken eşik shared/reading-align.js MIN_HITS).
// Doğruluk (accuracy) kurala girmez: konuşma tanıma hataları onu aşağı çeker.

export const RULES = { windowWeeks: 8, minReadings: 4, minWords: 10, lowRatio: 0.6, lowWeeks: 3, minClassStudents: 3, confusionReadings: 3 };

export const NOTICE = 'Bu bir tanı değildir. Okuma hızı ve harf karıştırma yorgunluk, zor bir sayfa ya da sesli okuma tanımanın hatası gibi birçok nedenden olabilir. '
  + 'Okuma güçlüğü bazen aileden geçtiği için küçük işaretleri erken fark etmek önemlidir. Öğretmeniyle konuşmanızı, gerekirse Rehberlik ve Araştırma Merkezi\'ne (RAM) başvurmanızı öneririz.';
export const TEACHER_NOTICE = 'Bu bir tanı değildir. Okuma kayıtlarında dikkat edilecek işaretler görüldü. Veliyle konuşmanız, gerekirse Rehberlik ve Araştırma Merkezi\'ne (RAM) yönlendirmeniz önerilir. Bu bilgiyi yalnızca veli ve öğretmen görür.';

export const PATTERN_LABELS = { 'b↔d': 'b ile d harflerini karıştırma', 'p↔b': 'p ile b harflerini karıştırma', 'p↔q': 'p ile q harflerini karıştırma',
  'm↔n': 'm ile n harflerini karıştırma', 'u↔n': 'u ile n harflerini karıştırma', 'ı↔i': 'ı ile i harflerini karıştırma', ters: 'Kelimeyi ters okuma (ör. "ev" yerine "ve")' };

export const median = a => {
  const s = a.filter(Number.isFinite).sort((x, y) => x - y), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
};
const r1 = x => Math.round(x * 10) / 10;
/** Yerel saatle haftanın pazartesi 00:00'ı (ms) ve "YYYY-MM-DD" anahtarı. */
export const mondayMs = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
export const weekKey = ms => new Date(mondayMs(ms)).toLocaleDateString('sv');

/** Sınıf medyanı: öğrenci başına medyanların medyanı. rows: [{student_id, wpm, words, created}]. En az minClassStudents öğrenci yoksa null. */
export function classMedian(rows, rules = RULES, since = 0) {
  const by = new Map();
  for (const r of rows) if (r.created >= since && r.words >= rules.minWords) (by.get(r.student_id) ?? by.set(r.student_id, []).get(r.student_id)).push(r.wpm);
  return by.size >= rules.minClassStudents ? median([...by.values()].map(median)) : null;
}

/**
 * Bir öğrencinin ölçümlerini değerlendirir. rows: [{wpm, words, confusions (nesne), created}], classMed: sınıf medyanı ya da null.
 * Dönüş: { status: 'insufficient'|'ok'|'attention', count, needed, medianWpm, classMedian, reasons: [{code, pattern?, text}], message }
 */
export function evaluate(rows, classMed, rules = RULES, nowMs = Date.now()) {
  const since = nowMs - rules.windowWeeks * 7 * 864e5, inWin = rows.filter(r => r.created >= since);
  const own = inWin.filter(r => r.words >= rules.minWords), med = median(own.map(r => r.wpm)), reasons = [];
  const weeks = new Map();
  for (const r of own) (weeks.get(weekKey(r.created)) ?? weeks.set(weekKey(r.created), []).get(weekKey(r.created))).push(r.wpm);
  const limit = classMed == null ? null : classMed * rules.lowRatio;
  const recent = [...weeks.keys()].sort().slice(-rules.lowWeeks);
  if (limit != null && own.length >= rules.minReadings && recent.length >= rules.lowWeeks && med < limit && recent.every(k => median(weeks.get(k)) < limit))
    reasons.push({ code: 'slow', text: `Okuma hızı son ${rules.lowWeeks} haftadır sınıfın ortanca hızının belirgin biçimde altında (dakikada ${r1(med)} kelime; sınıfın ortancası ${r1(classMed)}).` });
  const count = {};
  for (const r of inWin) for (const k of Object.keys(r.confusions || {})) count[k] = (count[k] || 0) + 1;
  for (const [k, n] of Object.entries(count)) if (n >= rules.confusionReadings && PATTERN_LABELS[k])
    reasons.push({ code: 'confusion', pattern: k, text: `${PATTERN_LABELS[k]} işareti ${n} farklı okumada görüldü.` });
  const status = reasons.length ? 'attention' : own.length >= rules.minReadings ? 'ok' : 'insufficient';
  return { status, count: own.length, needed: Math.max(0, rules.minReadings - own.length), medianWpm: med == null ? null : r1(med), classMedian: classMed == null ? null : r1(classMed), reasons, message: reasons.length ? NOTICE : null };
}
