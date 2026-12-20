import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from '@/test/utils';
import { parentMe, renderParent } from './testing';

describe('Takvim', () => {
  it('groups items by day, labels the kind in text and links back to Diğer', async () => {
    const calls = mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/calendar': [
        { id: 1, kind: 'event', title: 'Veli toplantısı', body: 'Saat 15.00, sınıfta.', due: '2099-03-04' },
        { id: 2, kind: 'homework', title: 'Fen ödevi', body: '', due: '2099-03-04' },
        { id: 3, kind: 'event', title: 'Müze gezisi', body: '', due: '2099-03-10' },
      ],
      'POST /api/parent/posts/1/unreadable': { ok: true },
    });
    renderParent('/parent/more/calendar');
    expect(await screen.findByRole('heading', { level: 1, name: 'Takvim' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Diğer' })).toHaveAttribute('href', '/parent/more');

    const days = await screen.findAllByRole('region');
    expect(days).toHaveLength(2);
    const [first] = days as [HTMLElement, HTMLElement];
    expect(within(first).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Veli toplantısı', 'Fen ödevi']);
    expect(within(first).getByText('Ödev teslimi')).toBeInTheDocument();
    expect(within(first).getByText('Saat 15.00, sınıfta.')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(within(first).getByRole('button', { name: 'Bunu okuyamadım: Veli toplantısı' }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Öğretmeninize iletildi.'));
    expect(calls.some(c => c.url.pathname === '/api/parent/posts/1/unreadable')).toBe(true);
  });

  it('empty and error states', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/calendar': [] });
    const { unmount } = renderParent('/parent/more/calendar');
    expect(await screen.findByText('Yaklaşan bir şey yok.')).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/calendar': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderParent('/parent/more/calendar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });
});
