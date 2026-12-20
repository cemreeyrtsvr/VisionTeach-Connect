# WebAuthn: parmak izi / yüz ile çocuk modundan çıkış

Veli bir cihazı bir kez tanıtır. Çocuk modunda PIN yerine parmak izi, yüz ya da ekran kilidi ile veli moduna dönülür. PIN her zaman yedek olarak kalır.

Kod: `server/features/webauthn.js`, tarayıcı yardımcısı: `shared/webauthn-client.js`. Platform authenticator (cihazın kendi doğrulaması), `userVerification: required`.

Tüm uçlar `Authorization: Bearer <token>` ister. Hata gövdesi: `{ "error": "Türkçe mesaj" }`.

## Akış

**Cihazı tanıtma (veli oturumu)**
1. `isSupported()` false ise bölümü gösterme (ya da "Bu cihaz desteklemiyor, PIN kullanın" yaz).
2. `POST /api/webauthn/register/options` → `options`
3. `const response = await createCredential(options)` (tarayıcı parmak izi/yüz ister)
4. `POST /api/webauthn/register/verify { response, label }` → `{ id, label }`

**Kilit açma (çocuk modu, öğrenci oturumu)**
1. `GET /api/webauthn/unlock/status` → `{ available }`. false ise yalnız PIN alanını göster.
2. Düğmeye basınca `POST /api/webauthn/unlock/options` → `options`
3. `const response = await getCredential(options)`
4. `POST /api/webauthn/unlock/verify { response }` → `{ token }`: yeni **veli** token'ı. Öğrenci oturumu silinmiştir; `/api/student/exit` ile aynı davranış. Token'ı saklayıp veli ekranına geç.

Not: Kayıt, çocuğun kullandığı cihazda yapılmalı (kilit açma o cihazın doğrulamasını kullanır). Challenge 5 dakika geçerli ve tek kullanımlıktır; süre dolarsa 400, adım 2'den yeniden başlayın.

## Uçlar

| Uç | Rol | Girdi | Çıktı |
|---|---|---|---|
| `POST /api/webauthn/register/options` | parent | — | `PublicKeyCredentialCreationOptionsJSON` (`createCredential`'a verilir) |
| `POST /api/webauthn/register/verify` | parent | `{ response, label? }` (label en çok 60 karakter, boşsa "Bu cihaz") | `{ id, label }` |
| `GET /api/webauthn/credentials` | parent | — | `[{ id, label, created }]` (`created`: ms) |
| `DELETE /api/webauthn/credentials/:id` | parent | — | `{ ok: true }`; başkasınınki ya da yoksa 404 |
| `GET /api/webauthn/unlock/status` | student | — | `{ available: boolean }` |
| `POST /api/webauthn/unlock/options` | student | — | `PublicKeyCredentialRequestOptionsJSON`; kayıt yoksa 404 |
| `POST /api/webauthn/unlock/verify` | student | `{ response }` | `{ token }` (veli) |

Hata kodları: 400 süre doldu / doğrulama yapılamadı (kayıt) · 401 oturum ya da rol uygun değil · 403 "Doğrulanamadı" (kilit açma) · 404 kayıt yok · 409 cihaz zaten tanıtılmış · 429 kilitlenme.

## Kilitlenme

PIN ile ortaktır: aynı öğrenci oturumunda 5 hatalı deneme (yanlış PIN ya da başarısız parmak izi/yüz) 5 dakika kilitler. Kilitliyken `unlock/options`, `unlock/verify` ve `/api/student/exit` 429 döner: "Çok fazla yanlış deneme. 5 dakika sonra tekrar deneyin". Kullanıcı vazgeçerse (`cancelled: true`) sunucuya gitme, sayılmaz.

## RP ID ve origin

İstekten türetilir: RP ID = `req.hostname`, origin = `protokol://host` (trust proxy açık). Ezmek için ortam değişkenleri: `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN`. `localhost` çalışır; başka makinede HTTPS gerekir. Tarayıcı, origin değişirse kayıtlı cihazı kullanamaz.

## shared/webauthn-client.js

| Dışa aktarım | Açıklama |
|---|---|
| `isSupported()` | `Promise<boolean>`: cihazda doğrulayıcı var mı |
| `createCredential(options)` | `register/options` cevabı → `register/verify`'e gidecek `response` |
| `getCredential(options)` | `unlock/options` cevabı → `unlock/verify`'e gidecek `response` |
| `b64uToBuf`, `bufToB64u` | base64url ↔ ArrayBuffer |

İptal/süre: `createCredential`/`getCredential` `Error` fırlatır; `e.cancelled === true` ise kullanıcı vazgeçmiştir (hata gösterme, düğmeye odağı geri ver). `e.message` Türkçe, doğrudan gösterilebilir.

## Arayüz metin önerileri

- Ayarlar başlığı: **Parmak izi ya da yüz ile aç**
- Açıklama: "Çocuk modundan PIN yerine parmak iziniz ya da yüzünüzle dönebilirsiniz."
- Düğme: **Bu cihazı tanıt** · etiket alanı: "Cihaz adı (ör. Ayşe'nin telefonu)"
- Başarı: "Cihaz tanıtıldı."
- Liste satırı düğmesi: "Kaldır" (onay: "Bu cihaz kaldırılsın mı? PIN ile açmaya devam edebilirsiniz.")
- Desteklenmiyor: "Bu cihaz parmak izi ya da yüz tanımayı desteklemiyor. PIN kullanın."
- Çocuk modu düğmesi: **Parmak izi ya da yüz ile aç**; yanında "ya da PIN girin"
- Hatalar: "Doğrulanamadı. Tekrar deneyin ya da PIN girin." · "İşlem iptal edildi ya da süre doldu"
- Erişilebilirlik: düğme gerçek `<button>`; durum ve hatalar `aria-live="polite"` alanında; tarayıcı penceresi kapanınca odak düğmeye döner; PIN alanı her zaman erişilebilir kalır.
