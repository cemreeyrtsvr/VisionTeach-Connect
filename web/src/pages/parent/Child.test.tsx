import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { kid, parentMe, studentMe } from './fixtures';

const weeks = (cls: number | null) => Array.from({ length: 12 }, (_, i) => ({
  start: '2026-10-' + String(5 + i).padStart(2, '0'), readings: i === 11 ? 2 : 0, wpm: i === 11 ? 22.5 : null, classMedian: i === 11 ? cls : null,
}));
const progress = (over: Record<string, unknown> = {}) => ({
  student: { id: 1, name: 'Ali' }, weeks: weeks(48), readings: [], status: 'ok', count: 5, needed: 0, medianWpm: 22.5, classMedian: 48,
  reasons: [], message: null, notice: 'Bu bir tanı değildir. Öğretmeninizle konuşun.', ...over,
});
const base = (over: Record<string, unknown> = {}) => ({
  'GET /api/me': parentMe(),
  'GET /api/parent/today': { child: { ...kid, note: 'Kesirlerde iyi gidiyor.' }, posts: [], alarms: [], unread: 0, week: null },
  'GET /api/parent/posts': [{ id: 1, kind: 'homework', done: 1 }, { id: 2, kind: 'homework', done: null }, { id: 3, kind: 'announcement', done: null }],
  'GET /api/parent/week': { id: 1, class_id: 1, subject: 'Matematik', topic: 'Kesirler', acts: [{}, {}, {}], approved: 1, created: 1, done: [{ ai: 0, note: '' }] },
  'GET /api/student/stars': { total: 7, streak: 2, badges: ['İlk yıldız'] },
  'GET /api/parent/reading-progress': progress(),
  ...over,
});
const open = () => { localStorage.setItem('tok', 't'); renderApp(<AppRoutes />, { route: '/parent/more/child' }); };

describe('Çocuğum', () => {
  it('shows progress, badges, the teacher note and the reading table with a class column', async () => {
    mockApi(base());
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ali' })).toBeInTheDocument();
    expect(await screen.findByText('1/2')).toBeInTheDocument(); // delivered homework: events are not counted
    expect(screen.getByText('1/3')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('İlk yıldız')).toBeInTheDocument();
    expect(screen.getByText('Kesirlerde iyi gidiyor.')).toBeInTheDocument();

    const section = await screen.findByRole('region', { name: 'Okuma gelişimi' });
    expect(within(section).getByRole('table', { name: /Haftalık okuma hızı/ })).toBeInTheDocument();
    expect(within(section).getByRole('columnheader', { name: 'Sınıfın ortancası' })).toBeInTheDocument();
    expect(within(section).getByText('22,5')).toBeInTheDocument();
    expect(section.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(within(section).queryByRole('region', { name: 'Dikkat edilecek işaretler' })).toBeNull();
    expect(within(section).getByText('Bu bir tanı değildir. Öğretmeninizle konuşun.')).toBeInTheDocument();
  });

  it('hides the class column when there is no class median and asks for more readings', async () => {
    mockApi(base({ 'GET /api/parent/reading-progress': progress({ status: 'insufficient', needed: 2, classMedian: null, weeks: weeks(null) }) }));
    open();
    const section = await screen.findByRole('region', { name: 'Okuma gelişimi' });
    expect(await within(section).findByText(/birkaç okuma daha gerekiyor \(2 kaldı\)/)).toBeInTheDocument();
    expect(within(section).queryByRole('columnheader', { name: 'Sınıfın ortancası' })).toBeNull();
    expect(within(section).getByRole('link', { name: 'Birlikte okumaya git' })).toHaveAttribute('href', '/parent/together/reading');
  });

  it('shows the early-warning card calmly with the server text as is', async () => {
    mockApi(base({ 'GET /api/parent/reading-progress': progress({
      status: 'attention', reasons: [{ code: 'confusion', pattern: 'b↔d', text: 'b ile d harflerini karıştırma işareti 3 farklı okumada görüldü.' }],
      message: 'Öğretmeniyle konuşmanızı, gerekirse RAM’a başvurmanızı öneririz.',
    }) }));
    open();
    const card = await screen.findByRole('region', { name: 'Dikkat edilecek işaretler' });
    expect(within(card).getByText('b ile d harflerini karıştırma işareti 3 farklı okumada görüldü.')).toBeInTheDocument();
    expect(within(card).getByText('Öğretmeniyle konuşmanızı, gerekirse RAM’a başvurmanızı öneririz.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Öğretmene yaz' })).toHaveAttribute('href', '/parent/messages');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/disleksi/i)).toBeNull();
  });

  it('creates a QR code and closes every device session only after confirming', async () => {
    const calls = mockApi(base({
      'POST /api/parent/qr': { svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', url: 'http://x.test/join/abc' },
      'POST /api/parent/revoke-devices': { ok: true, count: 2 },
    }));
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'QR kod oluştur' }));
    const title = await screen.findByRole('heading', { name: 'Bağlantı kodu hazır' });
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.getByRole('img', { name: /Çocuğun cihazı için QR kod/ })).toBeInTheDocument();
    expect(screen.getByText('http://x.test/join/abc')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tüm cihaz oturumlarını kapat' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(calls.some(c => c.url.pathname.endsWith('revoke-devices'))).toBe(false);
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toHaveFocus(); // the safe choice first
    await user.click(within(dialog).getByRole('button', { name: 'Oturumları kapat' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(calls.some(c => c.url.pathname.endsWith('revoke-devices'))).toBe(true);
    expect(screen.queryByRole('heading', { name: 'Bağlantı kodu hazır' })).toBeNull();
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('2 oturum kapatıldı.'));
  });

  it('keeps the dialog open and shows the error when closing the sessions fails', async () => {
    mockApi(base({ 'POST /api/parent/revoke-devices': [500, { error: 'Sunucuda bir sorun oldu.' }] }));
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Tüm cihaz oturumlarını kapat' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Oturumları kapat' }));
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });

  it('switches to child mode with the new token', async () => {
    let me: unknown = parentMe();
    mockApi({ ...base(), 'GET /api/me': () => me, 'POST /api/parent/student-mode': () => { me = studentMe; return { token: 'stok' }; } });
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Çocuk moduna geç' }));
    await waitFor(() => expect(localStorage.getItem('tok')).toBe('stok'));
    await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Ali' })).toBeNull());
  });

  it('says what to do when child mode needs a PIN first', async () => {
    mockApi(base({ 'POST /api/parent/student-mode': [400, { error: 'Önce Ayarlar bölümünden PIN belirleyin' }] }));
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Çocuk moduna geç' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Önce Ayarlar bölümünden PIN belirleyin');
    expect(localStorage.getItem('tok')).toBe('t');
  });

  it('saves the profile picture', async () => {
    const calls = mockApi(base({ 'PUT /api/parent/child': { ok: true } }));
    open();
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Profil resmi'), '🐼');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')?.body).toEqual({ avatar: '🐼' }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Profil resmi kaydedildi.'));
  });
});
