// Ambient types for the dependency-free shared/*.js modules used by the parent pages (tsc has no allowJs).
// Only function declarations: other sessions may declare the same modules; overloads merge, const would clash.
declare module '@shared/braille-tr.js' {
  export function translate(input: string): { text: string; unknown: string[] };
  export function toBraille(text: string): string;
}
declare module '@shared/webauthn-client.js' {
  export function isSupported(): Promise<boolean>;
  export function createCredential(options: unknown): Promise<unknown>;
  export function getCredential(options: unknown): Promise<unknown>;
}
