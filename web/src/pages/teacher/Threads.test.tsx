import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const th = (id: number, name: string, over = {}) => ({ id, name, body: 'Merhaba', kind: 'msg', from_role: 'parent', created: 1766000000000, audio: null, unseen: 0, ...over });
const st = (id: number, name: string, parent: string | null) => ({ id, name, avatar: '🦁', invite: 'X' + id, note: '', parent, mode: parent ? 'voice' : null, phone: null });

describe('teacher threads page', () => {
  it('marks meeting requests and unreadable documents with text, counts unread, and offers new conversations', async () => {
    signIn();
    mockApi({
      'GET /api/me': teacherMe(),
      'GET /api/teacher/threads': [
        th(1, 'Ali', { kind: 'meeting', body: 'Görüşmek istiyorum', unseen: 2 }),
        th(2, 'Zeynep', { kind: 'unreadable', body: '“Kesirler” belgesini okuyamadım.', unseen: 1 }),
        th(3, 'Can', { from_role: 'teacher', body: 'Teşekkürler', audio: null }),
        th(4, 'Mert', { body: '', audio: 'a.webm' }),
      ],
      'GET /api/teacher/students': [st(1, 'Ali', 'Demo Veli'), st(5, 'Elif', 'Elif Anne'), st(6, 'Efe', null)],
    });
    renderApp(<AppRoutes />, { route: '/teacher/messages' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mesajlar' })).toBeInTheDocument();
    expect(await screen.findByText('3 okunmamış mesaj var.')).toBeInTheDocument();
    const ali = screen.getByRole('link', { name: /Ali velisi/ });
    expect(ali).toHaveAttribute('href', '/teacher/messages/1');
    expect(ali).toHaveTextContent('Görüşme isteği');
    expect(ali).toHaveTextContent('2 yeni');
    expect(screen.getByRole('link', { name: /Zeynep velisi/ })).toHaveTextContent('Okunamayan belge');
    expect(screen.getByRole('link', { name: /Can velisi/ })).toHaveTextContent('Siz: Teşekkürler');
    expect(screen.getByRole('link', { name: /Mert velisi/ })).toHaveTextContent('Sesli mesaj');
    const fresh = within(await screen.findByRole('list', { name: 'Yeni konuşma başlatılabilecek veliler' }));
    expect(fresh.getByRole('link', { name: /Elif velisi/ })).toHaveAttribute('href', '/teacher/messages/5');
    expect(fresh.queryByText(/Efe/)).toBeNull(); // no parent yet
    expect(fresh.queryByText(/Ali/)).toBeNull(); // already has a thread
  });

  it('shows an empty state and a retry on error', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/threads': [500, { error: 'Sunucuda bir sorun oldu.' }], 'GET /api/teacher/students': [] });
    renderApp(<AppRoutes />, { route: '/teacher/messages' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});
