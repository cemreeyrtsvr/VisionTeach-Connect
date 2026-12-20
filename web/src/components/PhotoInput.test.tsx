import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhotoInput } from './PhotoInput';
import { mockApi, renderApp } from '@/test/utils';
import { stubCamera, unstubCamera } from '@/test/camera';

const q = vi.hoisted(() => ({ issues: [] as string[] }));
vi.mock('@shared/camera-quality.js', () => ({
  rgbaToGray: (_d: unknown, width: number, height: number) => ({ data: new Uint8Array(width * height), width, height }),
  createGuide: () => ({ reset() {}, update: () => ({ code: 'x', text: 'Kamera hazır', speak: null, capture: false, ready: false, readyProgress: 0 }) }),
  assessPhoto: () => ({ ok: !q.issues.length, issues: q.issues }),
}));

const parent = (settings = {}, mode: string | null = 'voice') => ({
  role: 'parent', children: [{ id: 1, name: 'Ali', avatar: '🦁', class: '3-A' }],
  parent: { name: 'V', phone: '5551112233', mode, has_pin: true, intro_done: true, settings },
});
const student = { role: 'student', student: { id: 1, name: 'Ali', avatar: '🦁' }, parent: { mode: 'voice', settings: {} } };

beforeEach(() => { q.issues = []; localStorage.setItem('tok', 't'); });
afterEach(unstubCamera);

function setup(me: unknown, props: Partial<Parameters<typeof PhotoInput>[0]> = {}) {
  stubCamera();
  mockApi({ 'GET /api/me': me });
  const onChange = vi.fn();
  renderApp(<PhotoInput label="Ödevin fotoğrafı" onChange={onChange} {...props} />, { route: '/' });
  return onChange;
}

describe('PhotoInput camera guidance', () => {
  it('parent: camera button opens the guide and the captured photo comes back through onChange', async () => {
    const onChange = setup(parent());
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kamerayla çek' }));
    await user.click(await screen.findByRole('button', { name: 'Fotoğraf çek' }));
    await user.click(await screen.findByRole('button', { name: 'Kullan' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('data:image/jpeg;base64,AAAA', expect.any(File)));
    expect(await screen.findByRole('img', { name: 'Seçilen fotoğrafın önizlemesi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kamerayla çek' })).toHaveFocus();
  });

  it('is off when the parent turned it off, for students, and with guide={false}', async () => {
    setup(parent({ cameraGuide: false }));
    await screen.findByLabelText('Ödevin fotoğrafı');
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: 'Kamerayla çek' })).toBeNull();
  });

  it('students never get it', async () => {
    setup(student);
    await screen.findByLabelText('Ödevin fotoğrafı');
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: 'Kamerayla çek' })).toBeNull();
  });

  it('guide={false} hides it', async () => {
    setup(parent(), { guide: false });
    await screen.findByLabelText('Ödevin fotoğrafı');
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: 'Kamerayla çek' })).toBeNull();
  });

  it('a dark chosen photo asks "Tekrar çekmek ister misiniz?"; "Yine de kullan" keeps it', async () => {
    q.issues = ['dark'];
    const onChange = setup(parent());
    await screen.findByRole('button', { name: 'Kamerayla çek' });
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Ödevin fotoğrafı'), new File(['x'], 'a.png', { type: 'image/png' }));
    expect(await screen.findByRole('alertdialog', { name: 'Fotoğraf çok karanlık görünüyor. Tekrar çekmek ister misiniz?' })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Yine de kullan' }));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
  });

  it('"Tekrar çek" opens the camera instead of keeping the photo', async () => {
    q.issues = ['blurry'];
    const onChange = setup(parent());
    await screen.findByRole('button', { name: 'Kamerayla çek' });
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Ödevin fotoğrafı'), new File(['x'], 'a.png', { type: 'image/png' }));
    await user.click(await screen.findByRole('button', { name: 'Tekrar çek' }));
    expect(await screen.findByRole('button', { name: 'Fotoğraf çek' })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
