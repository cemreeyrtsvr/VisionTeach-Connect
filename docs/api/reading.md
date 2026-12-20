# Okuma gelişimi ve erken uyarı API'si

Kaynak: `server/features/reading.js`, `shared/reading-align.js`, `shared/reading-flags.js`.
Tüm uçlar `Authorization: Bearer <token>` ister. Veli uçları `X-Student` başlığıyla seçili çocuğu kullanır.
**Öğrenci oturumu bu uçların hiçbirine erişemez (401).** Bu bilgiyi yalnızca veli ve öğretmen görür; öğrenci ekranında hız, uyarı ya da "kötü" gibi bir ifade göstermeyin.
**Bu bir tanı değildir:** arayüzde "disleksi", "tanı", "hastalık" gibi sözcükler kullanmayın; uyarı metnini (`message`/`notice`) olduğu gibi gösterin.

Hatalar: `{ "error": "Türkçe mesaj" }` (400 geçersiz girdi, 401 oturum/rol, 404 okuma bu çocuğa ait değil).

## Önerilen akış (Birlikte okuma sayfası)

1. Veli sayfa fotoğrafını `POST /api/parent/reading` ile yükler → `{ id, description, text, questions }`.
2. **"Çocuğunuz sayfayı okusun"** adımı (sorulardan önce). `text` ekranda gösterilir; çocuk sesli okur.
   - `SpeechRecognition` / `webkitSpeechRecognition` varsa: `lang = 'tr-TR'`, `continuous = true`, `interimResults = false`. **Başla** düğmesinde `start()`, **Bitti** düğmesinde `stop()`. Yalnızca `isFinal` sonuçların `transcript`lerini boşlukla birleştirin. Süre = Başla ile Bitti arası (`performance.now()`).
   - Yoksa ya da mikrofon izni reddedildiyse: aynı iki düğme yalnızca zamanlayıcı olur (`transcript` gönderilmez). Kısa bir cümleyle belirtin: "Bu cihazda sesli tanıma yok; yalnızca süre ölçülecek."
   - Düğmeler gerçek `<button>`; durum değişimi `aria-live="polite"` ile duyurulur ("Dinleniyor", "Kayıt bitti"). Sesli moddaki veli için "Başla" odaklı gelir. Atlama bağlantısı verin: "Ölçmeden sorulara geç" (metrik göndermeden 4. adıma geçilebilir).
3. `POST /api/parent/reading/:id/metrics` ile gönderin. Yanıttaki `wpm` isteğe bağlı gösterilir ("Dakikada 24 kelime"); çocuğa değil, yalnızca veliye. İstek başarısız olursa okumayı engellemeyin, sorulara devam edin.
4. Sorular (`/check/:i`) mevcut akışla devam eder.

## POST /api/parent/reading/:id/metrics

Rol: veli. Okuma, seçili çocuğa ait olmalı (aksi 404). Sunucu sayıları **kendisi hesaplar**; istemcinin gönderdiği `wpm`/`accuracy` gibi alanlar yok sayılır. Sayfa metni veritabanından alınır.

İstek:
```json
{ "durationMs": 31500, "transcript": "dede bana bal verdi ..." }
```
- `durationMs` (zorunlu): 3000–1 800 000. Dışında 400 "Okuma süresi geçersiz"; sayfa için dakikada 400 kelimeyi aşan hız 400 "Süre çok kısa görünüyor…".
- `transcript` (isteğe bağlı, en çok 20 000 karakter): tanıma sonucu. Boş ya da yoksa yalnızca süre kullanılır.
- Sayfada 5 kelimeden az metin varsa 400 "Bu sayfada ölçülecek kadar metin yok".

Yanıt 200:
```json
{ "id": 7, "readingId": 12, "source": "speech", "fallback": false,
  "words": 13, "correct": 12, "substituted": 1, "skipped": 0, "inserted": 0, "read": 13, "notReached": 0,
  "accuracy": 0.923, "wpm": 24,
  "confusions": { "b↔d": { "count": 1, "examples": [["bana", "dana"]] } } }
```
- `source`: `"speech"` ya da `"timer"`. Transkript sayfayla yeterince örtüşmezse (doğruluk < %50, gürültü/yanlış sayfa) sunucu zamanlayıcı sonucuna düşer: `source: "timer"`, `fallback: true`.
- `timer` kaynağında `accuracy`, `correct`, `substituted`, `skipped`, `inserted` `null`; `confusions` `{}`; wpm = sayfadaki kelime / dakika (sayfanın tamamı okundu varsayılır).
- `accuracy` 0–1; `notReached` sayfa sonunda hiç okunmayan kelimeler (doğruluğa girmez). `wpm` = doğru okunan kelime / dakika.
- `confusions` anahtarları: `b↔d`, `p↔b`, `p↔q`, `m↔n`, `u↔n`, `ı↔i`, `ters`. Yalnızca kelime içi tek harf değişimi (ve 2–6 harfli ters çevirme) sayılır; m↔n, p↔b, u↔n, ı↔i için bir okumada en az 2 kez gerekir.
- Aynı okuma için yeniden gönderim önceki ölçümün yerine geçer (`id` aynı kalır).
- Ölçüm sonucu öğrenciye gösterilmez.

## GET /api/parent/reading-progress

Rol: veli (seçili çocuk). Son 12 hafta (içinde bulunulan hafta dahil, pazartesi başlangıçlı, yerel saat).
```json
{ "student": { "id": 1, "name": "Ali" },
  "weeks": [ { "start": "2026-10-05", "readings": 2, "wpm": 31.5, "classMedian": 48 } ],
  "readings": [ { "id": 7, "readingId": 12, "created": 1781690000000, "wpm": 24, "accuracy": 0.923, "words": 13, "source": "speech", "description": "Bir tilki ..." } ],
  "status": "insufficient", "count": 2, "needed": 2, "medianWpm": 22.5, "classMedian": 48,
  "reasons": [ { "code": "slow", "text": "..." }, { "code": "confusion", "pattern": "b↔d", "text": "..." } ],
  "message": null, "notice": "Bu bir tanı değildir. ..." }
```
- `weeks`: her zaman 12 öğe, eskiden yeniye. `wpm`: o haftaki ölçümlerin ortalaması (ölçüm yoksa `null`, `readings: 0`). `classMedian`: o hafta sınıfta en az 3 öğrencinin ölçümü yoksa `null`.
- `readings`: son 100 ölçüm, yeniden eskiye. `accuracy` zamanlayıcı ölçümlerinde `null`.
- `classMedian` (üst düzey): son 8 haftada en az 3 farklı öğrencinin ölçümü varsa sınıfın ortanca hızı; yoksa `null` → sınıf karşılaştırması **gösterilmez**.
- `status`: `insufficient` (kural için yeterli ölçüm yok; `count` ölçüm var, `needed` daha gerekli), `ok`, `attention`.
- `message`: yalnızca `attention` iken dolu uyarı metni; `notice` her zaman dolu (çocuğum sayfasındaki açıklama için).
- `count`: son 8 haftada kurala giren ölçüm sayısı (en az 10 kelimelik sayfalar).

## GET /api/teacher/reading-flags

Rol: öğretmen (kendi sınıfı). Yalnızca `attention` durumundaki öğrenciler.
```json
{ "notice": "Bu bir tanı değildir. ...", "classMedian": 48,
  "students": [ { "id": 1, "name": "Ali", "avatar": "🦁", "count": 5, "medianWpm": 22.5, "classMedian": 48, "reasons": [ { "code": "slow", "text": "..." } ] } ] }
```

## Uyarı kuralı (muhafazakâr)

Ayarlar `shared/reading-flags.js` içindeki `RULES` nesnesindedir: `windowWeeks 8, minReadings 4, minWords 10, lowRatio 0.6, lowWeeks 3, minClassStudents 3, confusionReadings 3`.

- **Yavaşlık** (`code: "slow"`): son 8 haftada, en az 10 kelimelik sayfalardan en az 4 ölçüm var; çocuğun wpm medyanı sınıf medyanının %60'ından düşük; ve ölçümü olan son 3 haftanın her birinin medyanı da bu eşiğin altında. Sınıf medyanı yoksa (3'ten az öğrenci) kural çalışmaz. Sınıf medyanı = öğrenci medyanlarının medyanı.
- **Harf karıştırma** (`code: "confusion"`, `pattern`): aynı örüntü son 8 haftada en az 3 farklı okumada görüldü.
- Doğruluk kurala girmez (konuşma tanıma hataları onu düşürür). Tek bir kötü gün uyarı üretmez.

## Çocuğum sayfasında "Okuma gelişimi" (öneri)

- Bölüm başlığı `<h2>Okuma gelişimi</h2>`. `status === 'insufficient'` ise: "Okuma gelişimi için birkaç okuma daha gerekiyor ({needed} kaldı)." + okuma sayfasına bağlantı.
- **Grafik**: görsel çizgi grafiği `aria-hidden="true"`; aynı veri gerçek bir `<table>` ile verilir (`<caption>Haftalık okuma hızı (dakikada kelime)</caption>`; sütunlar: Hafta, Okuma sayısı, Ortalama hız, Sınıfın ortancası). Ölçüm olmayan haftada "—". Sınıf sütunu/çizgisi yalnızca `classMedian` null değilse. Renkle tek başına anlam taşımayın (çizgi stilleri + tablo). Tabloyu görsel olarak gizlemeyin; ekran okuyucu ve disleksili kullanıcılar asıl veriyi oradan okur.
- **Uyarı kartı** (yalnızca `attention`): `role="region"` + `aria-labelledby`; başlık "Dikkat edilecek işaretler" (kırmızı/alarm değil, sakin bir ton), `reasons[].text` liste olarak, ardından `message` aynen. Düğmeler: "Öğretmene yaz" (mevcut `/parent/messages` akışı) ve metin olarak RAM yönlendirmesi. `role="alert"` kullanmayın; sayfa yüklenince bağırmasın.
- Öğretmen paneli: `/teacher/reading-flags` listesi, `notice` ve her öğrenci için `reasons`. Tanı dili kullanmayın.
