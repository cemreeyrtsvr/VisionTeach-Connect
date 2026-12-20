# Kamera yönlendirme

Görme engelli veli ödev ya da kitap sayfasının fotoğrafını çekerken sesli yönlendirme alır. Ayarlarda adı **"Kamera yönlendirme"**.
Sunucu tarafında yeni uç yoktur. Analiz tamamen cihazda yapılır, görüntü dışarı çıkmaz. Yalnızca çekilen dosya mevcut yükleme uçlarına (ödev fotoğrafı, okuma, belge) gider.

- Algoritma: `shared/camera-quality.js` (saf ESM, bağımlılıksız, tarayıcıda ve Node'da çalışır).
- Testler: `server/camera.test.js` (`npm test`).
- React tarafı `shared/` klasörünü içe aktarır, örn. Vite takma adı `@shared` -> `../shared` ve `server.fs.allow: ['..']`.

## Ayarlar

`parents.settings` içinde iki yeni anahtar. Okuma: `GET /api/me` -> `parent.settings`. Yazma: `PUT /api/parent/profile`.

| Anahtar | Tür | Varsayılan | Anlamı |
|---|---|---|---|
| `cameraGuide` | boolean | `true` | Kamera yönlendirmesi (sesli ve yazılı) açık. Kapalıysa yerel sistem kamerası (`<input type=file capture>`) kullanılır. |
| `autoCapture` | boolean | `true` | Hazır durum 1 sn sürünce otomatik çek. Kapalıysa yalnızca elle çekim düğmesi. |

**Dikkat:** `PUT /api/parent/profile` `settings` nesnesini **tamamen değiştirir**. Önce mevcut ayarları oku, anahtarı değiştir, hepsini gönder:
```js
await api('PUT', '/api/parent/profile', { settings: { ...me.parent.settings, cameraGuide: false } });
```
Anahtar yoksa varsayılan geçerlidir (`settings.cameraGuide !== false`). Ayarlar ekranında iki anahtar (switch): "Kamera yönlendirme" ve "Otomatik çekim". İkincisi, ilki kapalıyken devre dışı.

## shared/camera-quality.js

Kare = `{ data: Uint8Array (gri), width, height }`. Önerilen örnek boyutu 160x120 (dikey telefonda 120x160). Eşikler bu boyuta göre ayarlıdır.

| Dışa aktarım | Ne yapar |
|---|---|
| `createGuide(opts)` | Durumlu yönlendirici (bileşen bunu kullanır). `update(frame, nowMs)` ve `reset()`. |
| `analyze(frame, prev, opts)` | Tek kare için tek kod ve metin. Durumsuz. |
| `assessPhoto(frame, opts)` | Seçilen dosya için kalite kontrolü (kadraj bakılmaz). |
| `rgbaToGray(rgba, w, h)`, `resizeGray(frame, tw, th)` | Canvas `getImageData` çıktısını gri kareye çevirir ve küçültür. |
| `brightness`, `sharpness`, `motion`, `pageFrame`, `textPresence`, `boxBlur` | Parçalar (test ve ayar için). |
| `textFor(code, opts)`, `CODES`, `DEFAULTS` | Metin sözlüğü, kod listesi, eşikler. |

### Kodlar ve öncelik

Tek karede birden çok sorun varsa **ışık > kadraj > mesafe > netlik > hareket > hazır** sırasıyla ilki döner.

| Kod | Metin | Koşul (varsayılan eşik) |
|---|---|---|
| `dark` | Biraz daha ışık gerekli. | %95 parlaklık < 100 ya da ortalama < 40 |
| `bright` | Çok parlak. Işığı azaltın ya da telefonu hafifçe eğin. | ≥250 piksel oranı > 0,25 |
| `no_page` | Sayfayı göremiyorum. Telefonu sayfanın üzerine tutun. | en büyük açık bölge karenin %4'ünden küçük |
| `frame_left` `frame_right` `frame_top` `frame_bottom` | Sayfa kadrajın solunda, telefonu sola kaydırın. (sağ/sağa, üst/yukarı, alt/aşağı) | sayfa kutusu o kenara %2'den yakın |
| `frame_left_top` vb. | Sayfa kadrajın sol üst köşesinde, telefonu sola ve yukarı kaydırın. | iki bitişik kenar |
| `too_close` | Biraz uzaklaşın. | karşıt iki kenardan taşıyor ya da taşan sayfa kutusu ≥ %85 |
| `too_far` | Biraz yaklaşın. | sayfa kutusu kare alanının < %30'u |
| `no_text` | Sayfada yazı göremiyorum. | yalnızca `requireText: true` iken |
| `blurry` | Görüntü net değil. Telefonu sabit tutun. | sayfa içi Laplacian varyansı < 1000 (sayfada içerik varsa) |
| `motion` | Telefonu sabit tutun. | iki kare ortalama mutlak fark > 5 |
| `ready` | Harika, çekiyorum. (`autoCapture:false` ise "Harika, çekebilirsiniz.") | hepsi uygun |

Kenar yönü: sayfa **o kenardan taşıyorsa** telefon o yöne kaydırılır (sayfa solda taşıyorsa sola).

### Eşikler (opts)

`createGuide({...})` / `analyze(f, p, {...})`. Varsayılanlar `DEFAULTS` içinde, her biri kod yorumuyla belgeli. Önemlileri: `darkP95`, `darkMean`, `overRatio`, `minCoverage`, `closeCoverage`, `edgeMargin`, `blurVar`, `motionMax`, `requireText`; zamanlama: `stableMs` 400, `minGapMs` 2000, `repeatMs` 8000, `readyMs` 1000, `autoCapture`.
Eşikler sentetik karelerle ayarlandı. **Gerçek telefonlarda (özellikle `blurVar`, `motionMax`, `overRatio`) denenip ayarlanmalı.**

### createGuide(opts).update(frame, now)

Dönüş:
```ts
{ code: string,            // kararlı durum (histerezisli)
  text: string,            // ekranda gösterilecek metin
  speak: string | null,    // doluysa şimdi duyur (aralık ve tekrar kuralları uygulanmış)
  capture: boolean,        // true ise otomatik çek (çekim başına bir kez)
  ready: boolean,          // durum "hazır"
  readyProgress: number,   // 0..1, otomatik çekime kalan süre ilerlemesi
  metrics: {...} }         // hata ayıklama: light, page, text, sharpness, motion
```
Kurallar:
- Yeni durum 400 ms sürmeden kabul edilmez (titreme metni değiştirmez).
- `speak`: durum değişince, ama son duyurudan en az 2 sn sonra; sorun sürerse 8 sn'de bir tekrar; "hazır" tekrarlanmaz. Süre dolana dek değişiklik bekler, sonra konuşur.
- `capture`: `autoCapture` açıkken, hazır durum kesintisiz 1 sn sürünce bir kez true. Çekimden sonra `reset()` çağır.

## Bileşen tasarımı: `CameraGuideDialog`

Props: `{ open, onCapture(file: File), onCancel(), settings: { cameraGuide, autoCapture } }`.
Kullanım yerleri: ödev fotoğrafı, okuma (kitap sayfası) ve belge okuma formları. `cameraGuide === false` ya da kamera açılamazsa mevcut `<input type="file" accept="image/*" capture="environment">` alanına düşülür.

### Akış

1. **Açılış.** Tam ekran `<dialog>` (`showModal()`) ya da `role="dialog" aria-modal="true" aria-labelledby`. Başlık: "Fotoğraf çekin". Odak ilk olarak **Çek** düğmesine gider.
2. **Kamera.** `navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })`. Akış gizli olmayan bir `<video playsinline muted autoplay>` içinde gösterilir. İzin verilmezse ya da kamera yoksa: net hata metni ("Kamera açılamadı. Dosya seçerek devam edebilirsiniz.") ve dosya seçme düğmesi.
3. **Analiz döngüsü.** 160x120 (video dikeyse 120x160) bir `<canvas>` (ekranda yok, `willReadFrequently: true`). `setInterval` 220 ms (yaklaşık 4-5/sn): `drawImage(video, 0, 0, w, h)` -> `getImageData` -> `rgbaToGray` -> `guide.update(frame, performance.now())`. Sekme gizliyken (`document.hidden`) ve video hazır değilken (`video.readyState < 2`) atla. Analiz bir hata fırlatırsa döngüyü durdur, elle çekime düş.
4. **Duyuru.**
   - Görünür durum metni: `<p id="cam-status" role="status" aria-live="polite" aria-atomic="true">` ve `r.speak` doluyken güncellenir. Ekran okuyucu zaten okur. Her karede değil, **yalnızca `speak` doluyken** güncelle, yoksa okuyucu sürekli konuşur. Görünür metin her karede `r.text` ile güncellenebilir ama o ayrı, `aria-hidden` bir öğede olmalı.
   - Sesli okuma (isteğe bağlı, ayar: "Sesli yönlendirme"): `speechSynthesis.cancel(); speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(r.speak), { lang: 'tr-TR' }))`. Ekran okuyucu kullanan veli için yalnızca `aria-live` yeterli. İkisi birlikte çift okuma yapabilir; uygulamanın mevcut "sesli mod" ayarına uy (`parent.mode === 'voice'` ise speechSynthesis, değilse yalnızca aria-live).
   - Titreşim: `navigator.vibrate?.(…)`. Sorun duyurusunda `[60]`, hazır olunca `[40, 60, 40]`, çekimde `[120]`. Destek yoksa sessizce atla.
   - Sıklık sınırı `createGuide` içinde (en çok 2 sn'de bir). Bileşen ayrıca sınırlamamalı.
5. **Çekim.**
   - Otomatik: `autoCapture` açık ve `r.capture` true. Önce "Çekiliyor" duyur, sonra çek.
   - Elle: büyük **Çek** düğmesi (ekranın alt orta, en az 64x64 px, `aria-label="Fotoğraf çek"`), hep etkin. Yönlendirme sorun bildirse bile çekilebilir.
   - Çekim: tam çözünürlük için `video.videoWidth/Height` boyutunda canvas'a çiz, `canvas.toBlob(cb, 'image/jpeg', 0.9)` -> `new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' })`. Deklanşör sesi ve titreşim.
   - Çekimden sonra analizi durdur, akışı kapat. Çekilen kareyi küçük önizleme + **Kullan** / **Tekrar çek** ile göster (otomatik çekimde yanlış kare ihtimali var). "Kullan" -> `onCapture(file)`. Dosya, formdaki mevcut `<input type=file>` yerine `DataTransfer` ile atanır ya da doğrudan mevcut gönderme fonksiyonuna verilir (aynı `FormData` alanı: `file`).
6. **İptal.** **Vazgeç** düğmesi ve Esc. `onCancel()`, akış kapanır, odak diyaloğu açan düğmeye döner.
7. **Temizlik.** `stream.getTracks().forEach(t => t.stop())`, interval temizliği, `speechSynthesis.cancel()`. Bileşen kapanınca ve `unmount` olunca çalışır.

### Erişilebilirlik (WCAG 2.2 AA)

- **Odak tuzağı:** `<dialog>.showModal()` yerleşik tuzak sağlar. Kullanılmazsa Tab/Shift+Tab diyalog içinde döner, arka plan `inert`. Diyalogdaki odaklanabilir öğeler: Çek, Vazgeç (ve önizlemede Kullan, Tekrar çek).
- Düğmeler klavye ile (Enter/Boşluk) çalışır. Dokunmatik hedef ≥ 44x44 px (2.5.8). Çek düğmesi 64 px.
- Metin kontrastı ≥ 4,5:1 (video üstünde yarı saydam koyu şerit üzerinde açık metin). Durum yalnızca renkle değil metinle verilir.
- `prefers-reduced-motion`: otomatik çekim geri sayım animasyonu yerine metin ("Çekiliyor").
- Otomatik çekim sürpriz olmasın: açılışta "Sayfayı hazır edin, uygun olunca kendim çekeceğim. Elle çekmek için Çek düğmesine basın." duyurulur (otomatik açıksa).
- Kamera izni reddedilirse hata `role="alert"`.
- Yönlendirme metni her zaman görünür olmalı (disleksi ve az gören için büyük, ≥ 20 px, sans-serif).

### Seçilen dosyalar için kalite kontrolü

Kullanıcı kamera yerine dosya seçerse (ya da yönlendirme kapalıyken yerel kamera dosyası gelirse) gönderme öncesi:

```js
import { assessPhoto, rgbaToGray } from '@shared/camera-quality.js';

async function checkFile(file) {
  const bmp = await createImageBitmap(file);            // PDF için atla: file.type.startsWith('image/')
  const w = 160, h = Math.round(bmp.height * w / bmp.width);
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0, w, h);
  return assessPhoto(rgbaToGray(x.getImageData(0, 0, w, h).data, w, h));
}
```
`{ ok, issues }` içinde `issues` `'dark'`, `'bright'`, `'blurry'` olabilir. `ok` false ise onay diyaloğu:
"Fotoğraf çok karanlık görünüyor. Tekrar çekmek ister misiniz?" (`bright`: "Fotoğraf çok parlak görünüyor.", `blurry`: "Fotoğraf bulanık görünüyor.", sonuna aynı soru). Düğmeler: **Tekrar çek** (kamera diyaloğunu açar) ve **Yine de kullan**. Karar kullanıcıda; engelleme yok. Kontrol başarısız olursa (bozuk dosya, `createImageBitmap` yok) sessizce geçilir, dosya olduğu gibi gönderilir.
Bu kontrol yalnızca belirgin karanlık ve bulanıklığı yakalar (160 px örnek). İnce odak kaymasını yakalamaz.

## Sunucu

Değişiklik yok. Çekilen JPEG mevcut uçlara gider (`file` alanı, veri URL'si ya da multipart; hangisi kullanılıyorsa onun gibi). Cevap anahtarı ile ilgisi yoktur. `cameraGuide` ve `autoCapture` yalnızca `parents.settings` JSON'unda saklanır, sunucu içeriğini yorumlamaz.
