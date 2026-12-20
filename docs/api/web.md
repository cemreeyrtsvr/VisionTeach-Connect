# İstemci sunumu (React, web/)

Arayüz geliştiricileri için kurallar: [web/CONVENTIONS.md](../../web/CONVENTIONS.md). Uçların TypeScript tipleri: `web/src/api/types.ts`.

## Sunucu davranışı (`server/index.js`)

| Durum | Sonuç |
|---|---|
| her zaman | `web/dist` sunulur (React). Derlenmemişse sunucu açılışta uyarır: `npm --prefix web run build`. Eski vanilla istemci (`public/`) kaldırıldı. |
| `GET /assets/*` | `Cache-Control: public, max-age=31536000, immutable` (adlar içerik özetli) |
| HTML isteyen, uzantısız, `/api` ve `/uploads` dışı her `GET` | `index.html` (`no-cache`) — istemci rotaları: `/parent/today`, `/join/<token>` … |
| `/api/*` bilinmeyen uç | `404 { "error": "Bulunamadı" }` |
| Uzantılı dosya yoksa (`/assets/x.js`) | 404 (index.html dönmez) |

## Değişen uç

`POST /api/parent/qr` → `{ svg, url }`. `url` artık `https://<host>/join/<token>` (eskiden `/#/join/<token>`). İstemci `/join/:token` rotasında jetonu `GET /api/me` ile doğrular, saklar ve adres çubuğundan siler.

## Kimlik ve başlıklar

- `Authorization: Bearer <token>` (localStorage `tok`), velide `X-Student: <çocuk id>` (localStorage `child`).
- 401: istemci oturumu kapatır ve `/`'a döner.

## Service worker

`web/public/sw.js`: kabuk network-first (çevrimdışıyken önbellekten), `/api` ve `/uploads` hiç önbelleğe alınmaz. Eski istemcinin SW'si de `/sw.js` adresindeydi; tarayıcı yeni dosyayı güncelleme olarak kurar ve `activate` adımı `vtc-` ile başlayan eski önbellekleri (`vtc-v1`) siler (web/e2e/flows'ta denetlenir). Bildirimler `importScripts('/sw-push.js')` ile yüklenir (docs/api/push.md).
