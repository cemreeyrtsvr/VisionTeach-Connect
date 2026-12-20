// Test doubles for the camera: getUserMedia, video size, canvas. Used by CameraGuide and PhotoInput tests.
import { vi } from 'vitest';

export function stubCamera({ denied = false } = {}) {
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => {
    if (denied) throw new DOMException('denied', 'NotAllowedError');
    return { getTracks: () => [{ stop }] } as unknown as MediaStream;
  });
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { get: () => 4, configurable: true });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { get: () => 640, configurable: true });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { get: () => 480, configurable: true });
  HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    drawImage: vi.fn(),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  })) as unknown as HTMLCanvasElement['getContext'];
  HTMLCanvasElement.prototype.toBlob = (cb: BlobCallback) => cb(new Blob(['jpeg'], { type: 'image/jpeg' }));
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('createImageBitmap', async () => ({ width: 640, height: 480, close() {} }));
  return { getUserMedia, stop };
}
export const unstubCamera = () => { Reflect.deleteProperty(navigator, 'mediaDevices'); };
