// Small actions shared by several parent pages: "Bunu okuyamadım" and the 1-hour reminder.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/api/client';
import { qk, qkParentX } from '@/api/queryKeys';
import type { Ok } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { getPushState } from './settings/push';

/** "Bunu okuyamadım": sends an 'unreadable' message about the post to the teacher (the reply arrives in Mesajlar). */
export function useUnreadable() {
  const announce = useAnnounce();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (postId: number) => api<Ok>(`/parent/posts/${postId}/unreadable`, { body: {} }),
    onSuccess: () => {
      announce('Öğretmeninize iletildi. Cevabı Mesajlar’a gelecek.');
      void qc.invalidateQueries({ queryKey: qk.parent.messages });
    },
    onError: e => announce(errorText(e)),
  });
}

/** Returns remind(title): a notification one hour from now. */
export function useRemind() {
  const announce = useAnnounce();
  const qc = useQueryClient();
  return async (title: string) => {
    // Push is on: the server sends it (POST /api/reminders), even if the app is closed by then.
    if ((await getPushState().catch(() => null))?.subscribed) {
      try {
        await api('/reminders', { body: { title, minutes: 60 } });
        void qc.invalidateQueries({ queryKey: qkParentX.reminders });
        announce('Tamam, 1 saat sonra bildirim gelecek.');
      } catch (e) { announce(errorText(e)); }
      return;
    }
    if (!('Notification' in window)) { announce('Bu cihaz hatırlatmayı desteklemiyor.'); return; }
    if (await Notification.requestPermission() !== 'granted') { announce('Bildirim izni verilmedi.'); return; }
    const reg = navigator.serviceWorker?.controller ? await navigator.serviceWorker.ready : null;
    // shortcut: without a push subscription this fires only while the app stays open; Ayarlar > Bildirimler turns push on.
    setTimeout(() => {
      if (reg) void reg.showNotification('VisionTeach hatırlatma', { body: title });
      else new Notification('VisionTeach hatırlatma', { body: title });
    }, 3600e3);
    announce('Tamam, 1 saat sonra hatırlatacağım.');
  };
}
