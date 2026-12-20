import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { parentMe } from './fixtures';
import { stopSpeaking, TEST_SENTENCE } from '@/a11y/speech';
import { stubSpeech, unstubSpeech, voice } from '@/test/speech';

const wa = vi.hoisted(() => ({ supported: true, create: vi.fn() }));
vi.mock('@shared/webauthn-client.js', () => ({ isSupported: async () => wa.supported, createCredential: (o: unknown) => wa.create(o), getCredential: vi.fn() }));

beforeEach(() => { wa.supported = true; wa.create.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'serviceWorker'); });

const open = () => { localStorage.setItem('tok', 't'); renderApp(<AppRoutes />, { route: '/parent/more/settings' }); };
const base = (over: Record<string, unknown> = {}, me = parentMe('voice', { tts: true, rate: 1.3, custom: 'keep' })) => ({
  'GET /api/me': me, 'GET /api/webauthn/credentials': [], 'PUT /api/parent/profile': { ok: true }, ...over,
});
const main = () => within(screen.getByRole('main'));

/** A device that supports Web Push. `sub` is the current subscription (null = not subscribed). */
function pushDevice(sub: { endpoint: string } | null, permission = 'granted') {
  const state = { sub, subscribeArg: null as unknown };
  const pushManager = {
    getSubscription: async () => state.sub,
    subscribe: async (arg: unknown) => { state.subscribeArg = arg; state.sub = { endpoint: 'https://push.test/e1' }; return { endpoint: 'https://push.test/e1', toJSON: () => ({ endpoint: 'https://push.test/e1', keys: { p256dh: 'a', auth: 'b' } }) }; },
  };
  const reg = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => reg, ready: Promise.resolve(reg) } });
  vi.stubGlobal('PushManager', class {});
  const n = { permission, requestPermission: async () => { n.permission = 'granted'; return 'granted'; } };
  vi.stubGlobal('Notification', n);
  return state;
}

describe('Ayarlar: kullanım', () => {
  it('saves everything and keeps settings keys the form does not know', async () => {
    const calls = mockApi(base());
    open();
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ayarlar' })).toBeInTheDocument();
    expect(main().queryByRole('heading', { name: 'Görünüm' })).toBeNull(); // voice mode: no look & feel
    await user.click(await screen.findByRole('switch', { name: /^Uygulama kendi sesiyle/ })); // was on → off
    await user.click(screen.getByRole('switch', { name: /^Yeni ödevleri otomatik Braille/ }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')).toBeDefined());
    expect(calls.find(c => c.method === 'PUT')?.body).toEqual({
      mode: 'voice',
      settings: { custom: 'keep', tts: false, rate: 1.3, font: 'atkinson', size: 'l', bg: 'cream', autoBraille: true, cameraGuide: true, autoCapture: true },
    });
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Ayarlar kaydedildi.'));
  });

  it('easy mode shows the look and feel choices and saves them', async () => {
    const calls = mockApi(base({}, parentMe('easy', { font: 'lexend' })));
    open();
    const user = userEvent.setup();
    expect(await main().findByRole('heading', { name: 'Görünüm' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Arka plan'), 'blue');
    await user.selectOptions(screen.getByLabelText('Yazı boyutu'), 'xl');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')?.body).toMatchObject({ mode: 'easy', settings: { font: 'lexend', size: 'xl', bg: 'blue' } }));
  });

  it('auto capture follows camera guidance', async () => {
    mockApi(base());
    open();
    const user = userEvent.setup();
    const auto = await screen.findByRole('switch', { name: /^Otomatik çekim/ });
    expect(auto).toBeEnabled();
    await user.click(screen.getByRole('switch', { name: /^Kamera yönlendirme/ }));
    expect(auto).toBeDisabled();
    expect(auto).not.toBeChecked();
  });

  it('shows a server error and keeps the form', async () => {
    mockApi(base({ 'PUT /api/parent/profile': [500, { error: 'Sunucuda bir sorun oldu.' }] }));
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });

  it('links to the PIN and add-child pages', async () => {
    mockApi(base());
    open();
    expect(await screen.findByRole('link', { name: 'PIN kodunu değiştir' })).toHaveAttribute('href', '/parent/setup/pin');
    expect(screen.getByRole('link', { name: 'Başka çocuk ekle' })).toHaveAttribute('href', '/parent/setup/child');
  });
});

describe('Ayarlar: ses', () => {
  afterEach(() => { stopSpeaking(); unstubSpeech(); });

  it('"Sesi dene" speaks the sample at the chosen, not yet saved speed', async () => {
    const s = stubSpeech();
    mockApi(base());
    open();
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Okuma hızı'), '0.8');
    await user.click(screen.getByRole('button', { name: 'Sesi dene' }));
    await waitFor(() => expect(s.spoken.map(u => [u.text, u.rate])).toContainEqual([TEST_SENTENCE.split(' ')[0], 0.8])); // first sentence chunk
    expect(screen.getByText('Kullanılan ses: Yelda')).toBeInTheDocument();
  });

  it('warns when the device has no Turkish voice', async () => {
    const s = stubSpeech({ voices: [voice('Samantha', 'en-US')] });
    mockApi(base());
    open();
    const user = userEvent.setup();
    expect(await screen.findByText(/Bu cihazda Türkçe ses yok/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sesi dene' }));
    expect(s.spoken.filter(u => TEST_SENTENCE.startsWith(u.text))).toHaveLength(0); // never with an English voice
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent(/Türkçe ses yok/));
  });
});

describe('Ayarlar: bildirimler', () => {
  it('says so when the browser cannot show notifications', async () => {
    mockApi(base());
    open();
    expect(await screen.findByText(/Bu tarayıcı bildirimleri desteklemiyor/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bildirimleri aç' })).toBeNull();
  });

  it('turns notifications on: permission, VAPID key, subscribe', async () => {
    const dev = pushDevice(null, 'default');
    const calls = mockApi(base({ 'GET /api/push/key': { key: 'AQAB' }, 'POST /api/push/subscribe': { ok: true }, 'GET /api/reminders': [] }));
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Bildirimleri aç' }));
    expect(await screen.findByText('Bu cihazda açık')).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname === '/api/push/subscribe')?.body).toEqual({ subscription: { endpoint: 'https://push.test/e1', keys: { p256dh: 'a', auth: 'b' } } });
    expect(dev.subscribeArg).toMatchObject({ userVisibleOnly: true });
  });

  it('refused permission shows how to fix it', async () => {
    pushDevice(null, 'denied');
    mockApi(base());
    open();
    expect(await screen.findByText(/Bildirim izni kapalı/)).toBeInTheDocument();
  });

  it('sends a test notification and reports the server error', async () => {
    pushDevice({ endpoint: 'e' });
    mockApi(base({ 'GET /api/reminders': [], 'POST /api/push/test': [404, { error: 'Bu cihaz için bildirim aboneliği yok' }] }));
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Deneme bildirimi gönder' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bu cihaz için bildirim aboneliği yok');
  });

  it('adds, lists and deletes a reminder (delete needs confirmation)', async () => {
    pushDevice({ endpoint: 'e' });
    let list = [] as { id: number; student_id: number; at: number; title: string; body: string; url: null }[];
    const calls = mockApi(base({
      'GET /api/reminders': () => list,
      'POST /api/reminders': (b: unknown) => { list = [{ id: 5, student_id: 1, at: Date.now() + 3600e3, title: (b as { title: string }).title, body: '', url: null }]; return { id: 5, at: list[0]!.at }; },
      'DELETE /api/reminders/5': () => { list = []; return { ok: true }; },
    }));
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Hatırlatma ekle' }));
    expect(await screen.findByText('Hatırlatma için kısa bir başlık yazın.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Ne hatırlatılsın/)).toHaveFocus();
    await user.type(screen.getByLabelText(/Ne hatırlatılsın/), 'Kesir ödevi');
    await user.click(screen.getByRole('button', { name: 'Hatırlatma ekle' }));
    expect(await screen.findByText('Kesir ödevi')).toBeInTheDocument();
    expect(calls.find(c => c.method === 'POST' && c.url.pathname === '/api/reminders')?.body).toEqual({ title: 'Kesir ödevi', minutes: 60 });

    await user.click(screen.getByRole('button', { name: 'Kesir ödevi hatırlatmasını sil' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(calls.some(c => c.method === 'DELETE')).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Sil' }));
    expect(await screen.findByText('Bekleyen hatırlatma yok.')).toBeInTheDocument();
  });

  it('rejects a custom reminder time in the past', async () => {
    pushDevice({ endpoint: 'e' });
    mockApi(base({ 'GET /api/reminders': [] }));
    open();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Ne hatırlatılsın/), 'Toplantı');
    await user.selectOptions(screen.getByLabelText('Ne zaman?'), 'custom');
    await user.type(screen.getByLabelText(/Gün ve saat/), '2020-01-01T10:00');
    await user.click(screen.getByRole('button', { name: 'Hatırlatma ekle' }));
    expect(await screen.findByText('Gelecekte bir zaman seçin.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Gün ve saat/)).toHaveFocus();
  });
});

describe('Ayarlar: parmak izi ya da yüz', () => {
  it('explains when the device cannot do it', async () => {
    wa.supported = false;
    mockApi(base());
    open();
    expect(await screen.findByText('Bu cihaz parmak izi ya da yüz tanımayı desteklemiyor. PIN kullanın.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bu cihazı tanıt' })).toBeNull();
  });

  it('registers this device and lists it', async () => {
    let list: { id: number; label: string; created: number }[] = [];
    wa.create.mockResolvedValue({ id: 'cred' });
    const calls = mockApi(base({
      'GET /api/webauthn/credentials': () => list,
      'POST /api/webauthn/register/options': { challenge: 'x' },
      'POST /api/webauthn/register/verify': () => { list = [{ id: 3, label: 'Ayşe telefon', created: Date.now() }]; return { id: 3, label: 'Ayşe telefon' }; },
    }));
    open();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Cihaz adı/), 'Ayşe telefon');
    await user.click(screen.getByRole('button', { name: 'Bu cihazı tanıt' }));
    expect(await screen.findByRole('button', { name: 'Ayşe telefon cihazını kaldır' })).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname.endsWith('/register/verify'))?.body).toEqual({ response: { id: 'cred' }, label: 'Ayşe telefon' });
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Cihaz tanıtıldı.'));
  });

  it('a cancelled prompt is not an error and focus returns to the button', async () => {
    wa.create.mockRejectedValue(Object.assign(new Error('İşlem iptal edildi ya da süre doldu'), { cancelled: true }));
    mockApi(base({ 'POST /api/webauthn/register/options': { challenge: 'x' } }));
    open();
    const user = userEvent.setup();
    const btn = await screen.findByRole('button', { name: 'Bu cihazı tanıt' });
    await user.click(btn);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Bu cihazı tanıt' })).toHaveFocus());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the server message when the device is already registered', async () => {
    wa.create.mockResolvedValue({ id: 'cred' });
    mockApi(base({ 'POST /api/webauthn/register/options': { challenge: 'x' }, 'POST /api/webauthn/register/verify': [409, { error: 'Bu cihaz zaten tanıtılmış' }] }));
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Bu cihazı tanıt' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bu cihaz zaten tanıtılmış');
  });

  it('removes a device only after confirmation', async () => {
    let list = [{ id: 3, label: 'Ayşe telefon', created: 1 }];
    const calls = mockApi(base({ 'GET /api/webauthn/credentials': () => list, 'DELETE /api/webauthn/credentials/3': () => { list = []; return { ok: true }; } }));
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ayşe telefon cihazını kaldır' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('PIN ile açmaya devam edebilirsiniz.');
    expect(calls.some(c => c.method === 'DELETE')).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Kaldır' }));
    expect(await screen.findByText('Henüz tanıtılan cihaz yok.')).toBeInTheDocument();
  });
});
