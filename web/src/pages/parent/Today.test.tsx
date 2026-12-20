import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from '@/test/utils';
import { todayStr } from '@/lib/format';
import { parentMe, post, renderParent } from './testing';

const today = (over: Record<string, unknown> = {}) => ({
  child: { id: 1, name: 'Ali', avatar: '🦁', note: '' },
  posts: [{ id: 1, kind: 'homework', title: 'Matematik: Kesirler', due: '2099-01-02' }, { id: 2, kind: 'announcement', title: 'Gezi', due: null }],
  alarms: [{ id: 5, title: 'Fen ödevi', due: todayStr() }],
  unread: 2,
  week: { subject: 'Fen', topic: 'Işık', total: 3, done: 1 },
  ...over,
});

describe('Bugün', () => {
  it('shows the summary, overdue alert with its three actions, stats and shortcuts', async () => {
    mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/today': today(),
      'GET /api/parent/posts': [post({ done: 1 }), post({ id: 9, title: 'Okuma ödevi', due: todayStr(), done: null })],
      'GET /api/parent/calendar': [{ id: 8, kind: 'event', title: 'Müze gezisi', body: 'Servis 9’da.', due: '2099-02-03' }],
    });
    renderParent('/parent/today');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bugün' })).toBeInTheDocument();

    const alert = await screen.findByRole('region', { name: /Ali bugün “Fen ödevi” ödevini teslim etmedi/ });
    expect(within(alert).getByRole('link', { name: 'Birlikte bak' })).toHaveAttribute('href', '/parent/homework/5');
    expect(within(alert).getByRole('link', { name: 'Öğretmene yaz' })).toHaveAttribute('href', '/parent/messages');
    expect(within(alert).getByRole('button', { name: '1 saat sonra hatırlat' })).toBeInTheDocument();

    const summary = screen.getByRole('region', { name: 'Günün özeti' });
    expect(summary).toHaveTextContent('Ali için bu hafta 1 ödev, 1 duyuru var. 2 yeni mesajınız var.');
    expect(within(summary).getByRole('button', { name: 'Özeti dinle' })).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /2\s*Yeni mesaj/ })).toHaveAttribute('href', '/parent/messages');
    expect(screen.getByRole('link', { name: /1\/3\s*Etkinlik/ })).toHaveAttribute('href', '/parent/together');
    expect(await screen.findByRole('region', { name: 'Yaklaşan etkinlik' })).toHaveTextContent('Müze gezisi');
    expect(await screen.findByText('1/2')).toBeInTheDocument(); // delivered homework this week
    expect(screen.getByRole('link', { name: /Okuma ödevi/ })).toHaveTextContent('Bugün teslim');
    expect(screen.getByRole('region', { name: 'Haftanın etkinlikleri' })).toHaveTextContent('3 etkinliğin 1 tanesi yapıldı.');
    expect(screen.getByRole('link', { name: 'Etkinliklere git' })).toHaveAttribute('href', '/parent/together');
  });

  it('the reminder says so when the device has no notifications', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/today': today(), 'GET /api/parent/posts': [], 'GET /api/parent/calendar': [] });
    renderParent('/parent/today');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '1 saat sonra hatırlat' }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Bu cihaz hatırlatmayı desteklemiyor.'));
  });

  it('quiet day: no alerts, no unread, no week', async () => {
    mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/today': today({ alarms: [], unread: 0, week: null, posts: [] }),
      'GET /api/parent/posts': [], 'GET /api/parent/calendar': [],
    });
    renderParent('/parent/today');
    expect(await screen.findByText('Bu hafta için onaylı etkinlik yok.')).toBeInTheDocument();
    expect(screen.getByText('Bu hafta paylaşılan bir şey yok.')).toBeInTheDocument();
    expect(screen.queryByText(/yeni mesajınız var/)).toBeNull();
    expect(screen.queryByRole('region', { name: /teslim etmedi/ })).toBeNull();
  });

  it('autoBraille: lists new Braille files and remembers the time it loaded', async () => {
    const calls = mockApi({
      'GET /api/me': parentMe('voice', { autoBraille: true }),
      'GET /api/parent/today': today({ alarms: [] }),
      'GET /api/parent/posts': [], 'GET /api/parent/calendar': [],
      'GET /api/parent/braille/new': { now: 777, student_id: 1, items: [{ id: 4, kind: 'homework', title: 'Sosyal Bilgiler', due: null, created: 1, links: { brf: '', txt: '', html: '' } }] },
    });
    renderParent('/parent/today');
    expect(await screen.findByRole('button', { name: 'Braille’e gönder: Sosyal Bilgiler' })).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname === '/api/parent/braille/new')?.url.searchParams.get('since')).toBe('0');
    expect(localStorage.getItem('brailleSince:1')).toBe('777');
  });

  it('shows an error with a retry button when Bugün cannot load', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/today': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderParent('/parent/today');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});
