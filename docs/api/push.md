# Bildirimler: Web Push, hatırlatmalar, SMS

Tüm uçlar `/api` altındadır; veli uçları `Authorization: Bearer <token>` ister (rol: `parent`). Hatalar `{ "error": "Türkçe mesaj" }` döner.

## Abone olma akışı (React)

```ts
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function enablePush(api) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Bu tarayıcı bildirimleri desteklemiyor');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Bildirim izni verilmedi'); // kullanıcı tıklamasından sonra çağırın
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('/push/key');                       // VAPID genel anahtarı (base64url)
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  await api('/push/subscribe', { subscription: sub.toJSON() }); // { endpoint, keys: { p256dh, auth } }
}
async function disablePush(api) {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (sub) { await api('/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
}
```

Service worker: ana SW dosyasının başına `importScripts('/sw-push.js');` ekleyin (dosya `web/public/sw-push.js`). Aynı hesapla giriş yapan her cihaz kendi aboneliğini kaydeder. Çıkış yapılırsa `disablePush` çağırın; yoksa başka veli aynı cihazda abone olduğunda abonelik ona devredilir.

## Uçlar

| Uç | Girdi | Çıktı |
|---|---|---|
| `GET /api/push/key` | – | `{ key }` |
| `POST /api/push/subscribe` | `{ subscription: { endpoint, keys: { p256dh, auth } } }` (yalnızca https, alan adı) | `{ ok }`; geçersizse 400 |
| `POST /api/push/unsubscribe` | `{ endpoint }` | `{ ok }` |
| `POST /api/push/test` | – | `{ ok, sent }`; abonelik yoksa 404 |
| `POST /api/push/run-alarms` | – | `{ ok, sent }` — öğretmen (kendi sınıfı) ya da `NODE_ENV!=='production'` iken veli; aksi 403 |
| `POST /api/reminders` | `{ title, body?, url?, minutes? \| at? }` `at`: ISO metin ya da ms; gelecekte, en çok 1 yıl. `url` `/` ile başlamalı. Seçili çocuk `X-Student` ile | `{ id, at }` |
| `GET /api/reminders` | – | `[{ id, student_id, at, title, body, url }]` (gönderilmemiş olanlar) |
| `DELETE /api/reminders/:id` | – | `{ ok }`; başkasınınsa 404 |
| `POST /api/reminders/snooze` | `{ token }` — oturumsuz; SW kullanır; tek kullanımlık, 24 saat geçerli | `{ ok }` (1 saat sonrasına hatırlatma); geçersizse 401 |

Hatırlatmalar 30 sn aralıkla taranır ve vadesi gelince bir kez gönderilir. Veliye hiç abone cihaz yoksa gönderilmeden kapanır.

## Bildirim yükü (SW'nin aldığı JSON)

`{ title, body, tag, url, teacherUrl?, snooze?, actions: [{ action, title }] }`

Eylemler: `check` "Birlikte bak" (`url`), `teacher` "Öğretmene yaz" (`teacherUrl`), `snooze` "1 saat sonra hatırlat" (`snooze` jetonuyla SW kendisi sunucuya gider), `open` "Aç" (`url`). Gövdeye tıklama `url`'yi açar; açık pencere varsa o pencere yönlendirilir.

## Adresler (`url`) — React'in karşılaması gereken sorgu parametreleri

Rota belirlenmediği için tüm bildirimler kök adrese sorgu parametresiyle gelir; uygulama açılışta okuyup ilgili ekrana gitmelidir:

| Adres | Anlamı |
|---|---|
| `/?open=check&id=<postId>&student=<studentId>` | Ödevi çocukla birlikte kontrol et (eksik ödev alarmı) |
| `/?open=messages&student=<studentId>` | Öğretmenle yazışma |
| `/?open=post&id=<postId>&student=<studentId>` | Yeni ödev / duyuru |
| `/` | Ana sayfa |

`student` değeri `X-Student` başlığına konacak çocuk numarasıdır.

## Otomatik bildirimler

- **Eksik ödev alarmı:** her gün `ALARM_HOUR` (varsayılan 17, `TZ` saatiyle) sonrasında, teslim tarihi bugün olan ve teslim edilmemiş her ödev için veliye "Ali bugün Matematik ödevini teslim etmedi." Aynı ödev+öğrenci için bir kez (`alarm_sent`). En az bir abone cihazı olmayan veliler için bekletilir; abone olunca gönderilir.
- **Öğretmen mesajı:** "Öğretmeninizden yeni mesaj" (içerik kilit ekranına konmaz).
- **Yeni ödev / duyuru:** sınıftaki velilere `Yeni ödev` / `Yeni duyuru` + başlık. Etkinlikler (`event`) bildirilmez. Cevap anahtarı hiçbir bildirimde yoktur.

## Ortam değişkenleri

`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (yoksa üretilip `DATA_DIR/vapid.json` içine yazılır), `VAPID_SUBJECT` (varsayılan `mailto:admin@localhost`), `ALARM_HOUR`.

## SMS girişi (`POST /api/parent/sms` değişikliği)

| Durum | Yanıt |
|---|---|
| `SMS_PROVIDER=netgsm\|twilio` ve ayarlar tam | SMS gönderilir, yanıt `{ ok: true }` — kod **asla** dönmez |
| Sağlayıcı yok, `SMS_DEMO=1` | `{ ok: true, demoCode }` (yalnızca demo) |
| Sağlayıcı yok, `SMS_DEMO` başka | 503 "SMS servisi yapılandırılmadı" |
| Sağlayıcı hatası | 502 "SMS gönderilemedi, biraz sonra tekrar deneyin" |

Arayüz: `demoCode` varsa ekranda göstermeye devam edin; yoksa "Kod SMS ile gönderildi" deyin. Netgsm: `NETGSM_USER`, `NETGSM_PASS`, `NETGSM_HEADER`. Twilio: `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM`.
