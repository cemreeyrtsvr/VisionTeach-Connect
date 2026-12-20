// Ana service worker içinde: importScripts('/sw-push.js'). Sözleşme: docs/api/push.md
self.addEventListener('push', e => {
  let d;
  try { d = e.data.json(); } catch { d = { title: 'VisionTeach Connect', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'VisionTeach Connect', {
    body: d.body || '', tag: d.tag, renotify: !!d.tag, lang: 'tr', dir: 'ltr', actions: d.actions || [],
    icon: '/icon.svg', data: { url: d.url || '/', teacherUrl: d.teacherUrl, snooze: d.snooze },
  }));
});

async function openApp(path) {
  const url = new URL(path || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(w => new URL(w.url).origin === url.origin);
  if (c) { try { return (await c.navigate(url.href)).focus(); } catch { /* denetlenmeyen pencere: yenisini aç */ } }
  return self.clients.openWindow(url.href);
}

const say = (title, body) => self.registration.showNotification(title, { body, tag: 'snooze-result', lang: 'tr', icon: '/icon.svg' });

self.addEventListener('notificationclick', e => {
  const d = e.notification.data || {};
  e.notification.close();
  if (e.action === 'snooze' && d.snooze) {
    return e.waitUntil(fetch('/api/reminders/snooze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: d.snooze }) })
      .then(r => r.ok ? say('Hatırlatma kuruldu', '1 saat sonra yeniden hatırlatacağız.') : say('Hatırlatma kurulamadı', 'Uygulamayı açıp elle kurabilirsiniz.'))
      .catch(() => say('Hatırlatma kurulamadı', 'İnternet bağlantınızı kontrol edin.')));
  }
  e.waitUntil(openApp(e.action === 'teacher' && d.teacherUrl ? d.teacherUrl : d.url));
});
