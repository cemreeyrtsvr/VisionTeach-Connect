import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const summary = {
  total: 4,
  homework: [{ id: 7, title: 'Kesirler', due: '2026-12-24', done: 3, checked: 2 }],
  week: { topic: 'Kesirler', families: 2 },
  hard: [{ title: 'Kesirler', wrong: 5 }],
  notes: [{ name: 'Ali', note: 'Kesirlerde zorlandı' }],
  waiting: [{ id: 1, name: 'Ali', body: '', kind: 'meeting' }],
};
const NOTICE = "Bu bir tanı değildir. Okuma kayıtlarında dikkat edilecek işaretler görüldü. Veliyle konuşmanız önerilir.";
const flags = { notice: NOTICE, classMedian: 48, students: [{ id: 2, name: 'Zeynep', avatar: '🐱', count: 5, medianWpm: 22.5, classMedian: 48, reasons: [{ code: 'slow', text: 'Okuma hızı sınıfın ortancasının altında.' }] }] };

describe('teacher summary page', () => {
  it('shows the week, tables, and reading flags with the server notice verbatim', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/summary': summary, 'GET /api/teacher/reading-flags': flags });
    renderApp(<AppRoutes />, { route: '/teacher/summary' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Haftalık özet' })).toBeInTheDocument();
    expect(await screen.findByText('2/4')).toBeInTheDocument();
    const table = within(screen.getByRole('region', { name: 'Ödev durumu tablosu' }));
    expect(table.getByRole('link', { name: 'Kesirler' })).toHaveAttribute('href', '/teacher/posts/7');
    expect(table.getByText('3 / 4')).toBeInTheDocument();
    expect(screen.getByText('5 yanlış')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ali velisi/ })).toHaveAttribute('href', '/teacher/messages/1');
    expect(screen.getByText('Görüşme isteği')).toBeInTheDocument();

    const sec = within(await screen.findByRole('region', { name: 'Dikkat edilecek işaretler' }));
    expect(sec.getByText(NOTICE)).toBeInTheDocument();
    expect(sec.getByRole('heading', { level: 3, name: 'Zeynep' })).toBeInTheDocument();
    expect(sec.getByText('Okuma hızı sınıfın ortancasının altında.')).toBeInTheDocument();
    expect(sec.getByRole('link', { name: 'Zeynep velisine yaz' })).toHaveAttribute('href', '/teacher/messages/2');
    expect(screen.queryByRole('alert')).toBeNull(); // calm: nothing shouts on load
    expect(document.body.textContent).not.toMatch(/(^|\s)tanı(?! değildir)/i);
  });

  it('a failing reading-flags call does not hide the summary', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/summary': { ...summary, homework: [], hard: [], notes: [], waiting: [], week: null }, 'GET /api/teacher/reading-flags': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderApp(<AppRoutes />, { route: '/teacher/summary' });
    expect(await screen.findByText('Bu hafta ödev yok.')).toBeInTheDocument();
    expect(screen.getByText('Hepsi cevaplandı.')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });

  it('says so when no student needs attention', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/summary': summary, 'GET /api/teacher/reading-flags': { ...flags, students: [] } });
    renderApp(<AppRoutes />, { route: '/teacher/summary' });
    expect(await screen.findByText(/dikkat edilecek bir işaret yok/)).toBeInTheDocument();
  });
});
