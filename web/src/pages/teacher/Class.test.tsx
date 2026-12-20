import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const students = [
  { id: 1, name: 'Ali', avatar: '🦁', invite: 'ALI123', note: 'İyi gidiyor', parent: 'Demo Veli', mode: 'voice', phone: '5551112233' },
  { id: 2, name: 'Zeynep', avatar: '🐱', invite: 'ZEY456', note: '', parent: null, mode: null, phone: null },
];

describe('teacher class page', () => {
  it('shows stats, invite codes and who has joined; adds a student', async () => {
    signIn();
    const list = [...students];
    const calls = mockApi({
      'GET /api/me': teacherMe(),
      'GET /api/teacher/students': () => list,
      'POST /api/teacher/students': (b: unknown) => { list.push({ id: 3, name: (b as { name: string }).name, avatar: '🐶', invite: 'CAN789', note: '', parent: null, mode: null, phone: null }); return { ok: true }; },
    });
    renderApp(<AppRoutes />, { route: '/teacher/class' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Sınıfım · 3-A' })).toBeInTheDocument();
    const ali = (await screen.findByRole('heading', { name: 'Ali' })).closest('section, div.card')!;
    expect(within(ali as HTMLElement).getByText('ALI123')).toBeInTheDocument();
    expect(within(ali as HTMLElement).getByText(/Veli katıldı: Demo Veli/)).toBeInTheDocument();
    expect(screen.getByText('Veli katılmadı')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Öğrenciyi ekle' }));
    expect(await screen.findByText('Öğrencinin adını yazın.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Ad soyad/)).toHaveFocus();

    await user.type(screen.getByLabelText(/Ad soyad/), 'Can Yılmaz');
    await user.click(screen.getByRole('button', { name: 'Öğrenciyi ekle' }));
    expect(await screen.findByRole('heading', { name: 'Can Yılmaz' })).toBeInTheDocument();
    expect(calls.find(c => c.method === 'POST')!.body).toEqual({ name: 'Can Yılmaz' });
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Can Yılmaz eklendi.'));
    expect(screen.getByLabelText(/Ad soyad/)).toHaveFocus();
  });

  it('saves a parent note and shows a server error', async () => {
    signIn();
    mockApi({
      'GET /api/me': teacherMe(),
      'GET /api/teacher/students': students,
      'PUT /api/teacher/students/1': [500, { error: 'Not kaydedilemedi, tekrar deneyin.' }],
    });
    renderApp(<AppRoutes />, { route: '/teacher/class' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ali notunu kaydet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not kaydedilemedi');
    expect(screen.getByLabelText('Ali için veliye not')).toHaveValue('İyi gidiyor');
  });

  it('asks a teacher without a class to create one, then shows the class', async () => {
    signIn();
    let has = false;
    mockApi({
      'GET /api/me': () => teacherMe(has),
      'GET /api/teacher/students': [],
      'POST /api/teacher/class': () => { has = true; return { ok: true }; },
    });
    renderApp(<AppRoutes />, { route: '/teacher/class' });
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Sınıfınızı oluşturun' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sınıfı oluştur' }));
    expect(await screen.findByText(/Sınıf adını yazın/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Sınıf adı/)).toHaveFocus();
    await user.type(screen.getByLabelText(/Sınıf adı/), '3-B');
    await user.click(screen.getByRole('button', { name: 'Sınıfı oluştur' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sınıfım · 3-A' })).toBeInTheDocument();
    expect(await screen.findByText('Henüz öğrenci yok. Yukarıdan ilk öğrenciyi ekleyin.')).toBeInTheDocument();
  });
});
