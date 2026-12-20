# Braille'e gönder — API sözleşmesi

Sunucu: `server/features/braille.js`. Çevirici: `shared/braille-tr.js` (saf ESM, tarayıcıda da çalışır).
Tüm uçlar `Authorization: Bearer <token>` ve veli rolü ister; çocuk `X-Student` başlığıyla seçilir (sahiplik kontrollü). Öğretmen/öğrenci oturumu 401, başka velinin ödevi 404 döner. Cevap anahtarı hiçbir çıktıya girmez.

## GET /api/parent/posts/:id/braille?format=brf|txt|html

Ödev/duyuru içeriği: `Ödev: <başlık>`, `Teslim: GG.AA.YYYY`, boş satır, metin.

| format | İçerik | Content-Disposition |
|---|---|---|
| `brf` (varsayılan) | BRF, ASCII. 40 hücre, 25 satır, satır sonu CRLF, her sayfa `\f` ile biter. Braille yazıcı için. | `attachment; filename="matematik-kesirler.brf"` |
| `txt` | Unicode Braille (⠁⠃…), satır başına en çok 40 hücre, kelime arası U+2800. Braille ekran için. | `attachment; filename="….txt"` |
| `html` | Yazdırılabilir sayfa (`<html lang="tr">`, sayfa başına bir `<pre>`, yazdırmada sayfa sonu; ekranda düz metin bölümü de var). | yok (sekmede açılır) |

Dosya adı başlıktan ASCII'ye çevrilir (`Matematik: Kesirler` → `matematik-kesirler`). Hatalar: 400 (geçersiz biçim), 401, 404. Gövde JSON değil; hata gövdesi `{ "error": "…" }`.

**Önemli:** İstek başlık ister, bu yüzden düz `<a href>` çalışmaz. `fetch` ile alıp Blob'dan indirin/açın:

```ts
const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, 'X-Student': String(studentId) } });
const blob = await r.blob();
// BRF/TXT: <a download="odev.brf" href={URL.createObjectURL(blob)}> ; HTML: window.open(URL.createObjectURL(blob)) sonra print()
```

## GET /api/parent/braille/new?since=<ms>

Seçili çocuğun sınıfında `since` (ms, `posts.created`) sonrası gelen ödev ve duyurular (etkinlik hariç), en yeni önce, en çok 50. `since` yoksa 0.

```json
{ "now": 1766172000000, "student_id": 1,
  "items": [{ "id": 1, "kind": "homework", "title": "Matematik: Kesirler", "due": "2026-12-19", "created": 1766170000000,
    "links": { "brf": "/api/parent/posts/1/braille?format=brf", "txt": "…&format=txt", "html": "…&format=html" } }] }
```

`links` göreli API yoludur; yukarıdaki gibi başlıkla çağrılır. İstemci başarılı yanıttan sonra `now` değerini sonraki `since` olarak saklar (ayarlarla aynı cihazda, ör. localStorage).

## Ayar: autoBraille

Sunucu ayrı saklamaz. `PUT /api/parent/profile` ile `settings.autoBraille: true` yazın (mevcut `settings` nesnesini koruyarak birleştirin; sunucu nesneyi bütünüyle değiştirir). Otomatik gönderim tarayıcı tarafında yapılır: uygulama açıkken ve Bugün sayfası yüklenince `braille/new` çağrılır.

## shared/braille-tr.js

`translate(text) → { text, unknown }` (Unicode Braille, `unknown` ⠿ ile gösterilen karakterler), `toBRF(unicode)`, `layout(unicode, {width, lines}) → string[][]`, `formatBRF(text, {width, lines, eol})`, `formatUnicode(text, {width})`. Türkçe Grade 1 (kısaltmasız): tüm Türk harfleri, â î û (nokta 4 öneki), büyük harf ⠠ (tamamı büyük kelime ⠠⠠), sayı işareti ⠼, yaygın noktalama. Doğrulanamayan işaretler dosya başındaki yorumda listelidir (ı = ⠔, sayıdan sonra harf göstergesi, matematik işaretleri).

## Arayüz önerileri (React)

- **Ödev kartında "Braille'e gönder" menüsü** (`<button aria-haspopup="menu" aria-expanded>` + `role="menu"`, ok tuşları, Esc kapatır). Üç seçenek:
  1. **Braille ekranda oku:** `format=txt` içeriğini sayfa içinde `<pre lang="und" aria-label="Braille metni">` olarak göster ve odağı ona ver. Yenilenebilir Braille ekranlar metni ekran okuyucudan alır; bu yüzden asıl metni (düz Türkçe) `<p>` içinde okunabilir bırakın, Braille bloğu `aria-hidden` olmasın ama ekran okuyucuya "Braille metni" etiketi verin. İsterseniz `shared/braille-tr.js` ile istemcide çevirin (ağ gerekmez).
  2. **Braille yazıcı için indir (BRF):** `format=brf` Blob indirmesi, `odev.brf`.
  3. **Braille metnini yazdır:** `format=html` Blob'unu yeni sekmede aç, `print()` çağır.
  İndirme başarılı olunca `aria-live="polite"` ile "Dosya hazır: matematik-kesirler.brf" duyurun.
- **Ayarlar:** "Yeni ödevleri otomatik hazırla" için `role="switch"` anahtarı → `settings.autoBraille`.
- **Bugün sayfası:** `autoBraille` açıksa "Yeni Braille dosyaları" bölümü (`<section aria-labelledby>`, liste): her öğe için başlık + BRF / Braille ekran / Yazdır düğmeleri (`links`). Liste boşsa "Yeni ödev yok" yazın. Düğme adlarında ödev başlığı geçsin ("Matematik: Kesirler, BRF indir").
- Odak göstergesi, 44px hedef boyutu, renge bağımlı olmayan durum (WCAG 2.2 AA).

## Açık kalanlar

- Ödeve eklenen fotoğraf/PDF çevrilmez (yalnızca yazılı metin). Fotoğraf için `/api/parent/read` ile metne çevirip `shared/braille-tr.js`'e vermek mümkün.
- Braille yazıcıya/ekrana doğrudan bağlantı (Web Serial/WebHID) yoktur; dosya ile gönderilir.
- Grade 2 (kısaltmalı) ve kesir/matematik kuralları yoktur.
