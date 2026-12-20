// Tarayıcı tarafı WebAuthn yardımcıları: bağımlılıksız, saf ESM. Sunucu sözleşmesi: docs/api/webauthn.md
export const b64uToBuf = s => {
  const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(s).length / 4) * 4, '='));
  return Uint8Array.from(b, c => c.charCodeAt(0)).buffer;
};
export const bufToB64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Bu cihazda parmak izi / yüz / ekran kilidi doğrulaması kullanılabilir mi? */
export async function isSupported() {
  try {
    return !!(globalThis.PublicKeyCredential && navigator.credentials &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

const creds = list => (list || []).map(c => ({ ...c, id: b64uToBuf(c.id) }));
const fail = (e, fallback) => Object.assign(new Error(e.name === 'NotAllowedError' ? 'İşlem iptal edildi ya da süre doldu' : fallback), { cause: e, cancelled: e.name === 'NotAllowedError' });

/** register/options cevabını alır; sunucuya register/verify için {response} olarak gidecek nesneyi döner. */
export async function createCredential(options) {
  let c;
  try {
    c = await navigator.credentials.create({ publicKey: {
      ...options, challenge: b64uToBuf(options.challenge), user: { ...options.user, id: b64uToBuf(options.user.id) }, excludeCredentials: creds(options.excludeCredentials),
    } });
  } catch (e) { throw fail(e, 'Bu cihaz tanıtılamadı'); }
  return {
    id: c.id, rawId: bufToB64u(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment || undefined,
    response: {
      clientDataJSON: bufToB64u(c.response.clientDataJSON), attestationObject: bufToB64u(c.response.attestationObject),
      transports: c.response.getTransports?.() || [],
    },
  };
}

/** unlock/options cevabını alır; sunucuya unlock/verify için {response} olarak gidecek nesneyi döner. */
export async function getCredential(options) {
  let c;
  try {
    c = await navigator.credentials.get({ publicKey: { ...options, challenge: b64uToBuf(options.challenge), allowCredentials: creds(options.allowCredentials) } });
  } catch (e) { throw fail(e, 'Doğrulanamadı'); }
  const r = c.response;
  return {
    id: c.id, rawId: bufToB64u(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment || undefined,
    response: {
      clientDataJSON: bufToB64u(r.clientDataJSON), authenticatorData: bufToB64u(r.authenticatorData), signature: bufToB64u(r.signature),
      userHandle: r.userHandle ? bufToB64u(r.userHandle) : undefined,
    },
  };
}
