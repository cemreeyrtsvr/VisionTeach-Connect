import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from '@/test/utils';
import { parentMe, renderParent } from './testing';

const pdf = () => new File(['x'], 'form.pdf', { type: 'application/pdf' });

describe('Belgeyi okut', () => {
  it('no file: field error and focus on the file input, nothing is sent', async () => {
    const calls = mockApi({ 'GET /api/me': parentMe() });
    renderParent('/parent/more/document');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Belgeyi oku' }));
    expect(await screen.findByText('Belgenin fotoğrafını ya da PDF’ini seçin.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Belge/)).toHaveFocus();
    expect(calls.some(c => c.method === 'POST')).toBe(false);
  });

  it('reads a document, shows text and the simple version, focuses the result', async () => {
    const calls = mockApi({
      'GET /api/me': parentMe('easy'),
      'POST /api/parent/read': { text: 'Sayın veli, yarın toplantı var.', simple: 'Yarın toplantı var.' },
    });
    renderParent('/parent/more/document');
    const user = userEvent.setup();
    expect(await screen.findByRole('checkbox', { name: /Sade hâlini de ver/ })).toBeChecked(); // easy mode default
    await user.upload(screen.getByLabelText(/^Belge/), pdf());
    await user.click(screen.getByRole('button', { name: 'Belgeyi oku' }));
    const h = await screen.findByRole('heading', { level: 2, name: 'Belgedeki yazı' });
    expect(h).toHaveFocus();
    expect(screen.getByText('Sayın veli, yarın toplantı var.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Sade hâli' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Dinle' })).toHaveLength(2);
    expect(calls.find(c => c.url.pathname === '/api/parent/read')?.body).toMatchObject({ simplify: true, file: expect.stringMatching(/^data:application\/pdf/) });
  });

  it('shows the server error', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'POST /api/parent/read': [500, { error: 'Yapay zekâ şu an yanıt veremiyor.' }] });
    renderParent('/parent/more/document');
    const user = userEvent.setup();
    await user.upload(await screen.findByLabelText(/^Belge/), pdf());
    await user.click(screen.getByRole('button', { name: 'Belgeyi oku' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Yapay zekâ şu an yanıt veremiyor.');
    expect(screen.queryByRole('heading', { name: 'Belgedeki yazı' })).toBeNull();
  });
});
