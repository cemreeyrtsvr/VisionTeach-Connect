// Types for the plain-JS modules in ../shared that the client imports (the folder has no .d.ts files).
declare module '@shared/camera-quality.js' {
  export type Frame = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
  export type GuideResult = { code: string; text: string; speak: string | null; capture: boolean; ready: boolean; readyProgress: number };
  export function createGuide(opts?: Record<string, unknown>): { update(frame: Frame, nowMs: number): GuideResult; reset(): void };
  export function assessPhoto(frame: Frame, opts?: Record<string, unknown>): { ok: boolean; issues: ('dark' | 'bright' | 'blurry')[] };
  export function rgbaToGray(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Frame;
}
declare module '@shared/webauthn-client.js' {
  export function isSupported(): Promise<boolean>;
  export function createCredential(options: unknown): Promise<unknown>;
  export function getCredential(options: unknown): Promise<unknown>;
}
