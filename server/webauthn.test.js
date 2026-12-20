// WebAuthn: gerçek doğrulama; yazılımsal bir ES256 authenticator ile (CBOR + imza) uçtan uca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 3997, ORIGIN = `http://localhost:${PORT}`, B = ORIGIN + '/api';
const j = async (p, body, tok, method) => {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (tok || '') }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};

// --- minimal CBOR (uint, negint, bytes, text, map) + software authenticator ---
const head = (m, n) => n < 24 ? Buffer.from([m << 5 | n]) : n < 256 ? Buffer.from([m << 5 | 24, n]) : Buffer.from([m << 5 | 25, n >> 8, n & 255]);
const cbor = v => Buffer.isBuffer(v) ? Buffer.concat([head(2, v.length), v])
  : typeof v === 'string' ? Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)])
  : typeof v === 'number' ? (v >= 0 ? head(0, v) : head(1, -1 - v))
  : Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
const b64u = b => Buffer.from(b).toString('base64url');
const sha = b => crypto.createHash('sha256').update(b).digest();
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

function authenticator() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }), credId = crypto.randomBytes(16);
  const cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]));
  const client = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin }));
  let counter = 0;
  return {
    credId: b64u(credId),
    create(opts, origin = ORIGIN) {
      const cd = client('webauthn.create', opts.challenge, origin);
      const authData = Buffer.concat([sha(opts.rp.id), Buffer.from([0x45]), u32(0), Buffer.alloc(16), Buffer.from([0, credId.length]), credId, cose]);
      return { id: b64u(credId), rawId: b64u(credId), type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform',
        response: { clientDataJSON: b64u(cd), attestationObject: b64u(cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]))), transports: ['internal'] } };
    },
    get(opts, { uv = true } = {}) {
      const cd = client('webauthn.get', opts.challenge, ORIGIN);
      const authData = Buffer.concat([sha(opts.rpId), Buffer.from([uv ? 0x05 : 0x01]), u32(++counter)]);
      const sig = crypto.sign('sha256', Buffer.concat([authData, sha(cd)]), privateKey);
      return { id: b64u(credId), rawId: b64u(credId), type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform',
        response: { clientDataJSON: b64u(cd), authenticatorData: b64u(authData), signature: b64u(sig) } };
    },
  };
}

test('webauthn: kayıt, kilit açma, yetki, süre, kilitlenme', async t => {
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: mkdtempSync(join(tmpdir(), 'vtc-wa-')), ANTHROPIC_API_KEY: '', SMS_DEMO: '1', SMS_PROVIDER: '', WEBAUTHN_CHALLENGE_TTL_MS: '600' }, stdio: 'ignore' });
  t.after(() => srv.kill());
  for (let i = 0; i < 150; i++) { try { await fetch(B + '/me'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const login = async phone => {
    const sms = await j('/parent/sms', { phone });
    return (await j('/parent/verify', { phone, code: sms.b.demoCode })).b.token;
  };
  const p1 = await login('5551112233'), p2 = await login('5559998877');
  const dev1 = authenticator(), dev2 = authenticator();
  const register = async (tok, dev, opts = {}) => {
    const o = (await j('/webauthn/register/options', {}, tok)).b;
    return j('/webauthn/register/verify', { response: dev.create(o, opts.origin), label: opts.label }, tok);
  };

  // yetki: giriş yok, öğrenci kayıt yapamaz
  assert.equal((await j('/webauthn/register/options', {})).s, 401);
  const o = await j('/webauthn/register/options', {}, p1);
  assert.equal(o.s, 200);
  assert.equal(o.b.authenticatorSelection.userVerification, 'required');
  assert.equal(o.b.rp.id, 'localhost');
  let st = (await j('/parent/student-mode', {}, p1)).b.token;
  assert.equal((await j('/webauthn/register/options', {}, st)).s, 401, 'öğrenci kayıt yapamaz');
  assert.equal((await j('/webauthn/credentials', null, st)).s, 401);
  assert.equal((await j('/webauthn/unlock/status', null, st)).b.available, false);
  assert.equal((await j('/webauthn/unlock/options', {}, st)).s, 404, 'kayıt yokken seçenek yok');
  const exited = (await j('/student/exit', { pin: '1234' }, st)).b.token;

  // yanlış origin, tekrar kullanım, süre
  assert.equal((await register(exited, dev1, { origin: 'http://evil.test' })).s, 400, 'başka origin reddedilir');
  const o2 = (await j('/webauthn/register/options', {}, exited)).b, resp = dev1.create(o2);
  assert.equal((await j('/webauthn/register/verify', { response: resp, label: 'Telefon' }, exited)).s, 200);
  assert.equal((await j('/webauthn/register/verify', { response: resp }, exited)).s, 400, 'challenge tek kullanımlık');
  const o3 = (await j('/webauthn/register/options', {}, exited)).b;
  await new Promise(r => setTimeout(r, 800));
  assert.equal((await j('/webauthn/register/verify', { response: authenticator().create(o3) }, exited)).s, 400, 'challenge süresi doldu');

  // veli 2 kendi cihazını kaydeder; listeler ayrı, başkasının kaydı silinemez
  assert.equal((await register(p2, dev2, { label: 'Tablet' })).s, 200);
  const l1 = (await j('/webauthn/credentials', null, exited)).b, l2 = (await j('/webauthn/credentials', null, p2)).b;
  assert.equal(l1.length, 1); assert.equal(l1[0].label, 'Telefon'); assert.deepEqual(Object.keys(l1[0]).sort(), ['created', 'id', 'label']);
  assert.equal(l2.length, 1);
  assert.equal((await j('/webauthn/credentials/' + l1[0].id, null, p2, 'DELETE')).s, 404);

  // kilit açma
  st = (await j('/parent/student-mode', {}, exited)).b.token;
  assert.equal((await j('/webauthn/unlock/status', null, st)).b.available, true);
  assert.equal((await j('/webauthn/unlock/options', {}, exited)).s, 401, 'veli oturumu çocuk ucunu kullanamaz');
  const u = (await j('/webauthn/unlock/options', {}, st)).b;
  assert.deepEqual(u.allowCredentials.map(c => c.id), [dev1.credId], 'yalnız bu velinin kimlik bilgisi');
  assert.equal(u.userVerification, 'required');
  assert.equal((await j('/webauthn/unlock/verify', { response: dev2.get(u) }, st)).s, 403, 'başka velinin kimlik bilgisi geçmez');
  const u2 = (await j('/webauthn/unlock/options', {}, st)).b;
  assert.equal((await j('/webauthn/unlock/verify', { response: dev1.get(u2, { uv: false }) }, st)).s, 403, 'kullanıcı doğrulaması şart');
  const u3 = (await j('/webauthn/unlock/options', {}, st)).b;
  const ok = await j('/webauthn/unlock/verify', { response: dev1.get(u3) }, st);
  assert.equal(ok.s, 200);
  assert.equal((await j('/me', null, st)).s, 401, 'öğrenci oturumu kapandı');
  assert.equal((await j('/me', null, ok.b.token)).b.role, 'parent');

  // kilitlenme PIN ile ortak: 5 hatalı parmak izi → PIN de 429
  st = (await j('/parent/student-mode', {}, ok.b.token)).b.token;
  for (let i = 0; i < 5; i++) {
    const x = (await j('/webauthn/unlock/options', {}, st)).b;
    assert.equal((await j('/webauthn/unlock/verify', { response: dev2.get(x) }, st)).s, 403);
  }
  assert.equal((await j('/webauthn/unlock/options', {}, st)).s, 429);
  assert.equal((await j('/student/exit', { pin: '1234' }, st)).s, 429);

  // silme
  const p1b = (await j('/webauthn/credentials', null, p2)).b[0];
  assert.equal((await j('/webauthn/credentials/' + p1b.id, null, p2, 'DELETE')).s, 200);
  assert.equal((await j('/webauthn/credentials', null, p2)).b.length, 0);
});
