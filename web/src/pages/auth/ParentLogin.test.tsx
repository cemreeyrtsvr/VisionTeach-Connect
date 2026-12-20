import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';

const parentMe = (over: Record<string, unknown> = {}) => ({
  role: 'parent', children: [],
  parent: { name: null, phone: '5551112233', mode: null, has_pin: false, intro_done: false, settings: {} }, ...over,
});

describe('parent login → setup gate', () => {
  it('phone, demo code, verify, then the first setup step', async () => {
    const calls = mockApi({
      'POST /api/parent/sms': { ok: true, demoCode: '123456' },
      'POST /api/parent/verify': (b: unknown) => ((b as { code: string }).code === '123456' ? { token: 'tok1' } : [401, { error: 'Kod yanlış' }]),
      'GET /api/me': parentMe(),
    });
    renderApp(<AppRoutes />, { route: '/login/parent' });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Kod gönder' }));
    expect(await screen.findByText('Telefon numarası 5 ile başlayan 10 hane olmalı.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Cep telefonu/)).toHaveAttribute('aria-invalid', 'true');

    await user.type(screen.getByLabelText(/Cep telefonu/), '0555 111 22 33');
    await user.click(screen.getByRole('button', { name: 'Kod gönder' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Doğrulama kodu' })).toBeInTheDocument();
    expect(screen.getByLabelText('1 2 3 4 5 6')).toHaveTextContent('123456');

    await user.type(screen.getByLabelText(/^Kod/), '000000');
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kod yanlış');

    await user.clear(screen.getByLabelText(/^Kod/));
    await user.type(screen.getByLabelText(/^Kod/), '123456');
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Çocuğunuzu ekleyin' })).toBeInTheDocument();
    expect(screen.getByText('Adım 1 / 4')).toBeInTheDocument();
    expect(localStorage.getItem('tok')).toBe('tok1');
    const me = calls.find(c => c.url.pathname === '/api/me')!;
    expect(me.headers.authorization).toBe('Bearer tok1');
    await waitFor(() => expect(document.title).toBe('Çocuğunuzu ekleyin – VisionTeach Connect'));
    expect(screen.queryByRole('navigation', { name: 'Ana menü' })).toBeNull();
  });

  it('a finished parent lands on Today with the main menu', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': parentMe({ children: [{ id: 1, name: 'Ali', avatar: '🦁', class: '3-A' }], parent: { name: 'V', phone: '5551112233', mode: 'voice', has_pin: true, intro_done: true, settings: {} } }) });
    renderApp(<AppRoutes />, { route: '/' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Bugün' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Ana menü' });
    expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent('Bugün');
    expect(localStorage.getItem('child')).toBe('1');
  });

  it('easy mode applies body data attributes', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': parentMe({ children: [{ id: 1, name: 'Ali', avatar: '🦁', class: '3-A' }], parent: { name: 'V', phone: '5551112233', mode: 'easy', has_pin: true, intro_done: true, settings: { font: 'lexend', bg: 'blue' } } }) });
    renderApp(<AppRoutes />, { route: '/parent/today' });
    await screen.findByRole('heading', { level: 1, name: 'Bugün' });
    expect(document.body.dataset).toMatchObject({ mode: 'easy', font: 'lexend', size: 'l', bg: 'blue' });
  });
});
