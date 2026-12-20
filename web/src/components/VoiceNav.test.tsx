import { afterEach, describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi, renderApp } from '@/test/utils';
import { AppRoutes } from '@/routes/AppRoutes';
import { parentMe } from '@/pages/parent/testing';
import { teacherMe } from '@/pages/teacher/testing';

class FakeRec {
  static last: FakeRec | undefined;
  lang = ''; interimResults = false; maxAlternatives = 1;
  onresult: ((e: unknown) => void) | null = null; onerror: ((e: { error: string }) => void) | null = null; onend: (() => void) | null = null;
  constructor() { FakeRec.last = this; }
  start() {} stop() { this.onend?.(); } abort() {}
  say(t: string) { this.onresult?.({ results: [[{ transcript: t }]] }); this.onend?.(); }
}
const withMic = () => { (window as { SpeechRecognition?: unknown }).SpeechRecognition = FakeRec; };
const show = (route: string) => { localStorage.setItem('tok', 't'); return renderApp(<AppRoutes />, { route }); };
const current = () => within(screen.getByRole('navigation', { name: 'Ana menü' })).getByRole('link', { current: 'page' });

describe('Konuşarak git (parent and student panels)', () => {
  afterEach(() => { FakeRec.last = undefined; delete (window as { SpeechRecognition?: unknown }).SpeechRecognition; });

  it('sits in the app frame on any parent page; Alt+K starts it and a spoken page name goes there', async () => {
    withMic();
    mockApi({ 'GET /api/me': parentMe() });
    show('/parent/more');
    const b = await screen.findByRole('button', { name: 'Konuşarak Git' });
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Konuşarak Git' })).toBe(b);
    expect(b).toHaveAttribute('aria-keyshortcuts', 'Alt+K');
    expect(current()).toHaveTextContent('Diğer');

    await userEvent.keyboard('{Alt>}k{/Alt}');
    await waitFor(() => expect(b).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() => expect(FakeRec.last!.lang).toBe('tr-TR'));
    act(() => FakeRec.last!.say('Mesajlar'));
    await waitFor(() => expect(current()).toHaveTextContent('Mesajlar'));
  });

  it('says what to try when it did not understand', async () => {
    withMic();
    mockApi({ 'GET /api/me': parentMe() });
    show('/parent/more');
    await userEvent.click(await screen.findByRole('button', { name: 'Konuşarak Git' }));
    await waitFor(() => expect(FakeRec.last).toBeDefined());
    act(() => FakeRec.last!.say('pizza'));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('“pizza” anlaşılamadı'));
    expect(current()).toHaveTextContent('Diğer');
  });

  it('is not on the teacher panel', async () => {
    withMic();
    mockApi({ 'GET /api/me': teacherMe() });
    show('/teacher/impact');
    expect(await screen.findByRole('navigation', { name: 'Ana menü' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Konuşarak Git' })).toBeNull();
  });

  it('is hidden without speech recognition', async () => {
    mockApi({ 'GET /api/me': parentMe() });
    show('/parent/more');
    expect(await screen.findByRole('navigation', { name: 'Ana menü' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Konuşarak Git' })).toBeNull();
  });
});
