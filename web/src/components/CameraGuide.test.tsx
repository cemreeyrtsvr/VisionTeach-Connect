import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CameraGuide from './CameraGuide';
import { stubCamera, unstubCamera } from '@/test/camera';

const g = vi.hoisted(() => ({ script: [] as Record<string, unknown>[], n: 0 }));
vi.mock('@shared/camera-quality.js', () => ({
  rgbaToGray: (_d: unknown, width: number, height: number) => ({ data: new Uint8Array(width * height), width, height }),
  createGuide: () => ({ reset() {}, update: () => g.script[Math.min(g.n++, g.script.length - 1)] }),
  assessPhoto: () => ({ ok: true, issues: [] }),
}));
const step = (o: Record<string, unknown>) => ({ code: 'x', text: '', speak: null, capture: false, ready: false, readyProgress: 0, ...o });

beforeEach(() => { g.n = 0; vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { vi.useRealTimers(); unstubCamera(); });
const tick = (ms = 250) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('CameraGuide', () => {
  it('speaks guidance into a live region, auto-captures when ready and hands the file back after "Kullan"', async () => {
    const cam = stubCamera();
    g.script = [step({ text: 'Biraz sola', speak: 'Sayfa kadrajın solunda, telefonu sola kaydırın.' }), step({ text: 'Harika', speak: 'Harika, çekiyorum.', ready: true, capture: true })];
    const onCapture = vi.fn();
    render(<CameraGuide isOpen autoCapture onCapture={onCapture} onCancel={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: 'Fotoğraf çekin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toHaveFocus();
    await tick();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Sayfayı hazır edin, uygun olunca kendim çekeceğim. Elle çekmek için Çek düğmesine basın. Sayfa kadrajın solunda'));

    await tick();
    const use = await screen.findByRole('button', { name: 'Kullan' });
    expect(use).toHaveFocus();
    expect(cam.stop).toHaveBeenCalled();
    expect(screen.getByRole('img', { name: 'Çektiğiniz fotoğrafın önizlemesi' })).toBeInTheDocument();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(use);
    const file = onCapture.mock.calls[0]?.[0] as File;
    expect(file.type).toBe('image/jpeg');
    expect(file.name).toMatch(/^foto-\d+\.jpg$/);
  });

  it('manual shutter works while guidance says there is a problem; "Tekrar çek" reopens the camera', async () => {
    const cam = stubCamera();
    g.script = [step({ text: 'Biraz daha ışık gerekli.', speak: null })];
    render(<CameraGuide isOpen autoCapture={false} onCapture={vi.fn()} onCancel={vi.fn()} />);
    await tick();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await user.click(await screen.findByRole('button', { name: 'Tekrar çek' }));
    await waitFor(() => expect(cam.getUserMedia).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: 'Fotoğraf çek' })).toBeInTheDocument();
  });

  it('shows an alert and a way back when the camera cannot open', async () => {
    stubCamera({ denied: true });
    const onCancel = vi.fn();
    render(<CameraGuide isOpen onCapture={vi.fn()} onCancel={onCancel} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Kamera açılamadı. Dosya seçerek devam edebilirsiniz.');
    const back = screen.getByRole('button', { name: 'Dosya seçmeye dön' });
    expect(back).toHaveFocus();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(back);
    expect(onCancel).toHaveBeenCalled();
  });

  it('does not fire hints back to back or repeat the same one', async () => {
    stubCamera();
    g.script = [step({ speak: 'Biraz sola.' }), step({ speak: 'Biraz yukarı.' }), step({ speak: 'Biraz sola.' })];
    render(<CameraGuide isOpen autoCapture={false} onCapture={vi.fn()} onCancel={vi.fn()} />);
    await tick();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Biraz sola.'));
    await tick(); // 220 ms later: under the minimum gap, dropped
    await tick(100);
    expect(screen.getByRole('status')).toHaveTextContent('Biraz sola.');
    expect(screen.getByRole('status')).not.toHaveTextContent('Biraz yukarı.');
  });

  it('releases the camera when it closes', async () => {
    const cam = stubCamera();
    g.script = [step({})];
    const { unmount } = render(<CameraGuide isOpen onCapture={vi.fn()} onCancel={vi.fn()} />);
    await tick();
    unmount();
    expect(cam.stop).toHaveBeenCalled();
  });
});
