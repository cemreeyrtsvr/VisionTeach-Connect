# VisionTeach Connect

**Görme engelli ve disleksili velilerin çocuklarının okulunu takip etmesi ve evde onunla birlikte öğrenmesi için erişilebilir web uygulaması.** Telefonda PWA olarak "Ana ekrana ekle" ile kurulur; bilgisayarda ve tablette tarayıcıdan açılır.

> **Bu dosyayı bir yapay zekâ ajanı okuyorsa:** Önce [Hızlı kurulum](#hızlı-kurulum) ile ayağa kaldır, [Doğrulama](#doğrulama) adımlarıyla kontrol et. Kod değiştirmeden önce [Asla bozulmaması gereken kurallar](#asla-bozulmaması-gereken-kurallar) ve [web/CONVENTIONS.md](web/CONVENTIONS.md) dosyalarını oku.

## Ne çözüyor?

Okul uygulamaları gören ve rahat okuyan veliler için yapılıyor. Görme engelli bir veli çocuğunun ödevini kontrol edemiyor, öğretmenin duyurusunu okuyamıyor. Disleksili bir veli uzun metinlerde zorlanıyor. VisionTeach Connect bu velileri sürece eşit olarak katıyor:

- **Kulaklıktaki fısıltı:** Veli ödevi çocukla birlikte kontrol eder. Önce çocuğun cevabı kaydedilir. Ardından doğru cevap yalnızca velinin kulağına (uygulamanın sesi + kulaklık; ses çalınamazsa ekran okuyucu) söylenir; sesli modda cevap ekrana kendiliğinden yazılmaz. Her soru bir kez açılır. Öğretmen isterse yalnızca ipucu verilir.
- **Yapay zekâ ödevi okur:** Öğretmen ya da veli ödevin fotoğrafını veya PDF'ini yükler. Claude soruları ve cevap anahtarını çıkarır; öğretmen düzeltebilir. OCR kullanılmaz.
- **Haftalık döngü:** Ödev → yapay zekânın önerdiği, görme ya da uzun okuma gerektirmeyen ev etkinlikleri → **öğretmen onaylar** → veli çocukla yapar → "Nasıl geçti?" notu.
- **Braille:** "Gizli şifre" Braille oyunu ve her ödevi "Braille'e gönder" (BRF/TXT/HTML, Türkçe Braille çevirici).
- **Disleksi erken uyarısı:** Birlikte okumada okuma hızı ve harf karıştırmaları (b↔d gibi) ölçülür. Kalıcı bir örüntü varsa öğretmene ve veliye **tanı koymayan** bir uyarı gösterilir.
- **Kolay okuma modu:** Sade metin (yapay zekâ ile sadeleştirme), disleksi dostu yazı tipleri, krem zemin, kelime vurgulu sesli okuma.
- **Konuşarak Git:** Veli ve öğrenci panelinin her sayfasında bir mikrofon düğmesi bulunur. Sayfanın adı söylenir ("ödevler", "mesajlar", "geri") ve uygulama oraya gider. Kısayol: **Alt+K** (Mac'te Option+K). Öğretmen panelinde yoktur; konuşma tanıma desteklemeyen tarayıcıda düğme gizlenir.
- **Diğer:** Eksik ödev alarmı (bildirim), "Bunu okuyamadım" düğmesi (öğretmene düşer), sesli mesaj ve toplantı isteği, yaklaşık 3 dakikalık sesli tanıtım, kamera yönlendirmesi ("biraz sola", "daha aydınlık"), QR ile çocuk cihazı bağlama, çocuk modundan PIN ya da parmak izi ile çıkış, öğretmen için etki ekranı.

### Roller ve sayfalar

| Rol | Giriş | Sayfalar |
|---|---|---|
| **Veli** | Telefon + SMS kodu, sonra PIN. İlk girişte kurulum: çocuk ekle (davet kodu) → mod (sesli / kolay okuma) → PIN → tanıtım | Bugün, Ödevler, Ödevi kontrol et, Birlikte (etkinlikler, birlikte okuma, Braille oyunu), Mesajlar, Diğer (Takvim, Çocuğum, Belge okut, Ayarlar) |
| **Öğretmen** | E-posta + şifre (kayıt olabilir) | Sınıfım (öğrenciler; davet kodunu "Kopyala" ya da "Paylaş" ile hazır mesaj olarak gönderme), Paylaş (ödev/duyuru/etkinlik + cevap anahtarı), Haftanın konusu (etkinlik onayı), Mesajlar, Haftalık özet (okuma işaretleri), Etki |
| **Öğrenci** | Velinin cihazında "çocuk modu" ya da QR bağlantısı (`/join/<token>`) | Ödevlerim ("Bitirdim"), Oyunlar, Yıldızlarım, Çıkış (veli PIN'i / parmak izi) |

### Asla bozulmaması gereken kurallar

1. **Öğrenci cevap anahtarını ve kitap sorularını hiçbir yoldan görmez:** ekranda, ağ yanıtında ya da önbellekte bulunmaz. Öğrenci oturumu anahtar içeren uçlara erişemez.
2. **Doğru cevap yalnızca fısıltıyla verilir:** `useWhisper`. Sesli modda ekrana kendiliğinden yazılmaz, toast'a düşmez; tek istisna, ses çalınamadığında çıkan ve cevabı ancak veli "Göster"e basınca açan karttır. Kolay okuma modunda sonuç ekranda da gösterilir. Önce çocuğun cevabı kaydedilir, soru **bir kez** açılır (ikinci açılış 409).
3. **Etkinlikler öğretmen onayı olmadan veliye gösterilmez.**
4. **Veli mesajı gönderilmeden önce okunup onaylanır.**
5. **Erişilebilirlik:** WCAG 2.2 AA, tam klavye ve ekran okuyucu desteği, tek elle kullanım, 48 px dokunma hedefi, renk tek başına anlam taşımaz. axe taraması 0 ihlal olmalı.
6. **Erken uyarı tanı değildir:** Arayüzde "disleksi", "tanı" gibi sözcükler kullanılmaz; sunucunun `notice` metni olduğu gibi gösterilir.

## Hızlı kurulum

### Seçenek A: Docker (önerilen, tek komut)

Gerekli: Docker Desktop (Windows/Mac) ya da Docker Engine + Compose v2 (Linux).

```bash
# zip'ten çıkarılan klasörün içinde:
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
# İsteğe bağlı: .env içine ANTHROPIC_API_KEY=... yazın (yapay zekâ özellikleri için)
docker compose up -d --build    # ilk kurulum 1–3 dakika
# Tarayıcı: http://localhost:3000
```

- Başka port: `PORT=8080 docker compose up -d --build` (PowerShell: `$env:PORT=8080; docker compose up -d --build`).
- Durdurma: `docker compose down`. Verileri de silip demoyu sıfırlama: `docker compose down -v`.
- Loglar: `docker compose logs -f app`.

### Seçenek B: Docker'sız (Node.js)

Gerekli: **Node.js 24 veya üstü** (yerleşik `node:sqlite` kullanılıyor; ek veritabanı kurulumu yok).

```bash
npm ci                          # sunucu bağımlılıkları
npm --prefix web ci             # istemci bağımlılıkları
npm --prefix web run build      # React istemcisi → web/dist
SMS_DEMO=1 npm start            # http://localhost:3000
# PowerShell: $env:SMS_DEMO=1; npm start
```

Geliştirme: bir terminalde `SMS_DEMO=1 npm start`, diğerinde `npm --prefix web run dev` (http://localhost:5173; `/api` ve `/uploads` 3000'e yönlendirilir, `API_URL` ile değişir).

### Telefondan deneme (Docker + cloudflared)

Mikrofon, kamera, bildirim ve parmak izi telefonda yalnızca https ile çalışır. [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), bilgisayarınızdaki uygulamaya hesap açmadan geçici bir https adresi verir:

```bash
docker compose up -d --build                      # uygulama: http://localhost:3000
brew install cloudflared                          # Mac; diğer sistemler için Cloudflare belgelerine bakın
cloudflared tunnel --url http://localhost:3000
```

Terminalde çıkan `https://….trycloudflare.com` adresini telefonda açın. Başka port kullandıysanız komuttaki 3000'i değiştirin.

- Adres, komut çalıştığı sürece geçerlidir ve her seferinde değişir. Kapatmak için Ctrl+C.
- **Adresi bilen herkes uygulamaya girebilir.** Demo hesaplarının şifreleri bu dosyada yazılıdır ve `SMS_DEMO=1` iken SMS kodu ekranda görünür. Gerçek öğrenci verisiyle kullanmayın, denemeniz bitince tüneli kapatın.

### Doğrulama

Kurulumdan sonra şunlar beklenen sonucu vermeli:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/              # 200
curl -s -X POST http://localhost:3000/api/teacher/login \
  -H "content-type: application/json" \
  -d '{"email":"demo@okul.com","password":"demo1234"}'                      # {"token":"..."}
```

Tarayıcıda http://localhost:3000 → "Öğretmen girişi" → `demo@okul.com` / `demo1234` → "Sınıfım · 3-A" sayfası açılmalı.

### Sorun giderme

| Belirti | Çözüm |
|---|---|
| Eski bir arayüz görünüyor | Tarayıcı eski sürümü önbellekte tutuyor: **Ctrl+F5**. |
| "Yeni kod için 1 dakika bekleyin" | SMS kodu telefon başına dakikada 1 kez istenebilir. Bekleyin. |
| Veli girişinde "SMS servisi yapılandırılmadı" | `SMS_DEMO=1` verilmemiş ve sağlayıcı yok. Docker compose bunu varsayılan olarak 1 yapar; Node ile çalıştırırken ortam değişkenini verin. |
| Yapay zekâ işlemlerinde "Yapay zekâ ayarlı değil" | `.env` içinde `ANTHROPIC_API_KEY` yok. Anahtar olmadan uygulamanın geri kalanı çalışır. |
| Port 3000 dolu | `PORT=8080 docker compose up -d --build` |
| `node:sqlite` bulunamadı | Node sürümü eski; 24+ kurun. |
| Mikrofon, kamera, bildirim ya da parmak izi çalışmıyor | Tarayıcılar bunları yalnızca **https** ya da **localhost** üzerinde açar. Telefondan denemek için [cloudflared adımlarını](#telefondan-deneme-docker--cloudflared) izleyin. Parmak izi kendi vekil sunucunuzun arkasında çalışmazsa `WEBAUTHN_RP_ID` / `WEBAUTHN_ORIGIN` değerlerini ayarlayın. |

## Proje yapısı

| Yol | İçerik |
|---|---|
| `server/index.js` | Express 5 API'nin ana dosyası: kimlik (öğretmen, veli SMS, öğrenci), ödev/duyuru/etkinlik, kontrol (fısıltı), okuma, hafta, mesaj, özet, etki; `web/dist` ve SPA yönlendirmesi |
| `server/db.js` | SQLite şeması, yardımcılar (`q/one/run`), scrypt, demo verisi (`seed()`) |
| `server/ai.js` | Claude çağrıları: cevap anahtarı, sayfa okuma, etkinlik önerisi, belge okuma, sadeleştirme, cevap karşılaştırma. Test modu: `AI_FAKE=1` |
| `server/sms.js` | SMS sağlayıcıları (Netgsm, Twilio) ve demo modu |
| `server/features/*.js` | Kendiliğinden yüklenen modüller: `push.js` (bildirim, hatırlatma, eksik ödev alarmı), `braille.js`, `reading.js` (okuma ölçümü, erken uyarı), `webauthn.js` (parmak izi) |
| `server/*.test.js` | Sunucu testleri (`node --test`) |
| `shared/` | Sunucu ve istemcinin ortak kodu: Türkçe Braille çevirici, okuma hizalama ve uyarı kuralları, kamera kalite analizi, WebAuthn istemcisi |
| `web/src/pages/{auth,setup,parent,teacher,student}/` | Sayfalar (rol başına) |
| `web/src/components/` | Ortak erişilebilir bileşenler (form alanları, kart, diyalog, PhotoInput + CameraGuide, MicButton, AudioRecorder…) |
| `web/src/a11y/` | Ses katmanı: duyuru ve fısıltı canlı bölgeleri, Türkçe konuşma, sesli okuma, rota odağı |
| `web/src/api/` | `api()` istemcisi, tüm uçların tipleri (`types.ts`), sorgu anahtarları |
| `web/src/routes/` | Adresler (`paths.ts`), menü, rol korumaları, lazy rotalar |
| `web/src/styles/` | Tasarım token'ları ve genel stiller (koyu tema, kolay okuma, yüksek kontrast) |
| `web/e2e/` | Playwright uçtan uca testleri |
| `docs/api/*.md` | Uç belgeleri (braille, camera, push, reading, web, webauthn) |
| `web/CONVENTIONS.md` | İstemci kuralları: bileşenler, formlar, ses, stil, test. Kod yazmadan önce okunmalı |

**Teknoloji:** Node 24, Express 5, `node:sqlite`, `@anthropic-ai/sdk`, web-push, @simplewebauthn; React 19, TypeScript, Vite, React Router, TanStack Query, react-aria-components, lucide-react; Vitest, Testing Library, Playwright, axe-core.

## Deneme hesapları

İlk açılışta (boş veritabanı) otomatik oluşur:

- **Öğretmen:** `demo@okul.com` / `demo1234` (3-A sınıfı)
- **Veli:** telefon `5551112233`. `SMS_DEMO=1` iken SMS kodu ekranda gösterilir. PIN: `1234`. Çocuğu Ali.
- **Öğrenci:** veli "Diğer → Çocuğum → Çocuk moduna geç" ile ya da QR kodla girer. Ali'nin davet kodu `ALI123`.
- **Boşta davet kodları:** `ZEY456`, `CAN789` (yeni bir veli telefonuyla girip kurulumda yazın).

## Ortam değişkenleri

Örnek dosya: [.env.example](.env.example).

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `ANTHROPIC_API_KEY` | (boş) | Claude API anahtarı: fotoğraf/PDF okuma, cevap anahtarı, etkinlik önerisi, sadeleştirme. Boşsa bu uçlar 503 döner, arayüz "Yapay zekâ ayarlı değil" der; geri kalan her şey çalışır. |
| `CLAUDE_MODEL` | `claude-opus-5-5` | `claude-sonnet-5-5` ya da `claude-haiku-5-5` (en ucuz) |
| `SMS_PROVIDER` | `none` | `netgsm` (`NETGSM_USER`, `NETGSM_PASS`, `NETGSM_HEADER`) ya da `twilio` (`TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM`) |
| `SMS_DEMO` | `0` (compose'da `1`) | `1`: sağlayıcı yokken SMS kodu ekranda gösterilir. Yalnızca demo; canlıda `0`. |
| `PORT` | `3000` | Sunucu portu |
| `DATA_DIR` | `./data` (Docker: `/data`) | Veritabanı, yüklenen dosyalar, üretilen VAPID anahtarları |
| `TZ` | (sistem) (Docker: `Europe/Istanbul`) | "Bugün", teslim günü ve alarm saati bu saat dilimine göre |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | üretilir | Web Push anahtarları; boşsa ilk açılışta üretilip `DATA_DIR/vapid.json`'a yazılır |
| `ALARM_HOUR` | `17` | Eksik ödev bildiriminin gönderildiği saat (0–23) |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN` | istek adresi | Parmak izi/yüz ile girişte alan adı ve köken (vekil arkasında ayarlayın) |
| `AI_FAKE` | (boş) | Yalnızca demo ve test: `1` iken yapay zekâ çağrılmaz, şemaya uygun örnek veri döner. `NODE_ENV=production`'da (Docker imajı) etkisizdir. |

## Testler

```bash
npm test                                   # sunucu (node --test)
npm --prefix web run lint                  # eslint (jsx-a11y strict)
npm --prefix web test                      # vitest + Testing Library
npm --prefix web run build && npm --prefix web run e2e   # gerçek tarayıcıda uçtan uca
```

`npm run e2e` (web/e2e) geçici bir veritabanıyla kendi sunucusunu açar ve Playwright ile:
- **flows**: öğretmen, veli (SMS → kurulum → Bugün, Ödevler, Kontrol, Mesaj, Birlikte, Ayarlar, çocuk modu) ve öğrenci akışlarını **yalnızca klavyeyle** 390, 768 ve 1440 px'te yürütür; her ekranda axe-core, odak (rota değişince h1, görünür odak halkası, menünün altında kalmama), konsol hatası ve yatay kaydırma denetlenir;
- **screens**: tüm ekranları 320/390/768/1440 px'te, koyu tema, Windows yüksek kontrast (forced-colors), yüksek kontrast ve kolay okuma temalarında axe ile tarar;
- **voice-message**: sahte mikrofonla sesli mesaj kaydı ve öğretmen tarafında çalma.

Tarayıcı: Playwright'ın Chromium'u, yoksa kurulu Microsoft Edge; başka bir Chrome için `CHROME=<chrome.exe yolu>`. Tek genişlik: `WIDTHS=390`.

## Mimari kararlar

- **Görüntü/PDF → Claude (vision).** OCR yok: el yazısı ve silik yazıda OCR yanılıyor. Fotoğraflar telefonda 1568 piksele küçültülüp gönderilir, cevap anahtarı ödev başına **bir kez** çıkarılıp saklanır, sadeleştirmeler önbelleğe alınır.
- **Sesli okuma → ekran okuyucu (TalkBack/VoiceOver/NVDA).** Ücretli TTS yok. Metinler `aria-live` alanlarıyla okunur. Ekran okuyucu kullanmayanlar için tarayıcının ücretsiz sesi (Web Speech API) Ayarlar'dan açılabilir.
- **"Fısıltı"**: Sesli modda cevap, Ayarlar'daki uygulama sesi kapalı olsa bile tarayıcının sesiyle söylenir; ses hoparlörden de çıkabileceği için önce kulaklık takılması hatırlatılır. Ses çalınamazsa (destek yok, Türkçe ses yok, hata) cevap `aria-live=assertive` ile ekran okuyucuya gider (10 saniye sonra silinir) ve "Göster" düğmeli bir kart çıkar. Kolay okuma modunda sonuç ekranda gösterilir, uygulama sesi açıksa ayrıca okunur. Cevap anahtarı öğrenci oturumuna hiçbir uçtan gönderilmez. Her soru bir kez açılır. Önce çocuğun cevabı kaydedilir, sonra doğru cevap ya da yalnızca ipucu döner.
- **Konuşarak yazma**: tarayıcının ücretsiz konuşma tanıma özelliği (Chrome/Android, Safari).
- Node 24 + Express 5 + yerleşik `node:sqlite`.
- **İstemci: React 19 + Vite + TypeScript** (`web/`), react-router, TanStack Query, react-aria-components (erişilebilir diyalog, sekme, menü, anahtar). Sayfa başına kod bölme, rota değişince başlığa odak, iki canlı bölge (duyuru ve fısıltı), Atkinson Hyperlegible ve Lexend yazı tipleri pakette (internet gerekmez). Kurallar ve bileşenler: [web/CONVENTIONS.md](web/CONVENTIONS.md).
- **PWA:** service worker kabuğu network-first önbelleğe alır, `/api` ve `/uploads` hiç önbelleğe alınmaz. Öğrenci QR bağlantısı: `/join/<token>`.
- **Veri:** sunucu `DATA_DIR` altında tek SQLite dosyası ve `uploads/` tutar; Docker'da `data` biriminde kalıcıdır.
