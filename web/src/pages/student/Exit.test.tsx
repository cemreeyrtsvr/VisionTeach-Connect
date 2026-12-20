import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';

const bio = vi.hoisted(() => ({ supported: false, cred: vi.fn() }));
vi.mock('@shared/webauthn-client.js', () => ({ isSupported: async () => bio.supported, getCredential: bio.cred, createCredential: vi.fn() }));

const me = { role: 'student', student: { id: 1, name: 'Ali', avatar: '🦁' }, parent: { mode: 'voice', settings: {} } };
const parentMe = { role: 'parent', children: [{ id: 1, name: 'Ali', avatar: '🦁', class: '3-A' }], parent: { name: 'V', phone: '5551112233', mode: 'voice', has_pin: true, intro_done: true, settings: {} } };

beforeEach(() => { bio.supported = false; bio.cred.mockReset(); });

function setup(extra: Record<string, unknown> = {}) {
  localStorage.setItem('tok', 'stud');
  const calls = mockApi({
    'GET /api/me': () => (localStorage.getItem('tok') === 'par' ? parentMe : me),
    'POST /api/student/exit': (b: unknown) => ((b as { pin: string }).pin === '1234' ? { token: 'par' } : [403, { error: 'PIN yanlış' }]),
    'GET /api/parent/today': { child: { id: 1, name: 'Ali', avatar: '🦁', note: '' }, posts: [], alarms: [], unread: 0, week: null },
    ...extra,
  });
  renderApp(<AppRoutes />, { route: '/student/exit' });
  return calls;
}

describe('student exit', () => {
  it('validates the PIN, shows a wrong PIN, then logs in as the parent', async () => {
    setup();
    const user = userEvent.setup();
    const pin = await screen.findByLabelText(/Veli PIN kodu/);
    expect(screen.queryByRole('button', { name: /Parmak izi/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Veli modunu aç' }));
    expect(await screen.findByText('PIN 4 ile 6 rakam arasında olmalı.')).toBeInTheDocument();
    expect(pin).toHaveFocus();
    expect(pin).toHaveAttribute('aria-invalid', 'true');

    await user.type(pin, '0000');
    await user.click(screen.getByRole('button', { name: 'Veli modunu aç' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('PIN yanlış');
    await waitFor(() => expect(pin).toHaveFocus());
    expect(pin).toHaveValue('');

    await user.type(pin, '1234');
    await user.click(screen.getByRole('button', { name: 'Veli modunu aç' }));
    await waitFor(() => expect(localStorage.getItem('tok')).toBe('par'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Bugün' })).toBeInTheDocument();
  });

  it('shows the lockout message and pauses the buttons', async () => {
    const calls = setup({ 'POST /api/student/exit': [429, { error: 'Çok fazla yanlış deneme. 5 dakika sonra tekrar deneyin' }] });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Veli PIN kodu/), '1234');
    await user.click(screen.getByRole('button', { name: 'Veli modunu aç' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('5 dakika sonra tekrar deneyin');
    expect(screen.getByRole('button', { name: 'Veli modunu aç' })).toHaveAttribute('aria-disabled', 'true');
    await user.type(screen.getByLabelText(/Veli PIN kodu/), '1234');
    await user.click(screen.getByRole('button', { name: 'Veli modunu aç' }));
    expect(calls.filter(c => c.url.pathname === '/api/student/exit')).toHaveLength(1);
  });

  it('offers fingerprint / face when registered, and a cancel does not count or show an error', async () => {
    bio.supported = true;
    bio.cred.mockRejectedValue(Object.assign(new Error('İşlem iptal edildi ya da süre doldu'), { cancelled: true }));
    const calls = setup({ 'GET /api/webauthn/unlock/status': { available: true }, 'POST /api/webauthn/unlock/options': { challenge: 'x' } });
    const btn = await screen.findByRole('button', { name: 'Parmak izi ya da yüz ile aç' });
    await userEvent.setup().click(btn);
    await waitFor(() => expect(btn).toHaveFocus());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls.some(c => c.url.pathname === '/api/webauthn/unlock/verify')).toBe(false);
  });

  it('logs in with the parent token after a fingerprint / face check', async () => {
    bio.supported = true;
    bio.cred.mockResolvedValue({ id: 'c' });
    const calls = setup({
      'GET /api/webauthn/unlock/status': { available: true }, 'POST /api/webauthn/unlock/options': { challenge: 'x' },
      'POST /api/webauthn/unlock/verify': { token: 'par' },
    });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Parmak izi ya da yüz ile aç' }));
    await waitFor(() => expect(localStorage.getItem('tok')).toBe('par'));
    expect(calls.find(c => c.url.pathname === '/api/webauthn/unlock/verify')?.body).toEqual({ response: { id: 'c' } });
  });

  it('hides fingerprint when the device cannot verify the user', async () => {
    bio.supported = false;
    const calls = setup({ 'GET /api/webauthn/unlock/status': { available: true } });
    await screen.findByLabelText(/Veli PIN kodu/);
    expect(screen.queryByRole('button', { name: /Parmak izi/ })).toBeNull();
    expect(calls.some(c => c.url.pathname.includes('webauthn'))).toBe(false);
  });
});
