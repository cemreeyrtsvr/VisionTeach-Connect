// Parmak izi / yüz ile çocuk modundan çıkış (WebAuthn, platform authenticator). Ayrıntı: docs/api/webauthn.md
import crypto from 'node:crypto';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { db } from '../db.js';

db.exec('CREATE TABLE IF NOT EXISTS webauthn_creds(id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL, cred_id TEXT UNIQUE NOT NULL, public_key BLOB NOT NULL, counter INTEGER NOT NULL DEFAULT 0, transports TEXT, label TEXT, created INTEGER)');

export default function ({ app, auth, q, one, run, fail, need, now, lockout, exitStudent }) {
  const TTL = Number(process.env.WEBAUTHN_CHALLENGE_TTL_MS) || 5 * 60e3;
  const challenges = new Map(); // "kind:token" -> {challenge, exp}; in memory, one use only
  const putChallenge = (kind, tok, challenge) => {
    for (const [k, v] of challenges) if (v.exp < now()) challenges.delete(k);
    challenges.set(kind + ':' + tok, { challenge, exp: now() + TTL });
  };
  const takeChallenge = (kind, tok) => {
    const c = challenges.get(kind + ':' + tok); challenges.delete(kind + ':' + tok);
    return c && c.exp >= now() ? c.challenge : fail(400, 'İşlem süresi doldu, lütfen yeniden deneyin');
  };
  // RP ID and origin come from the request (trust proxy is on); env vars override.
  const rp = req => ({ rpID: process.env.WEBAUTHN_RP_ID || req.hostname, origin: process.env.WEBAUTHN_ORIGIN || req.protocol + '://' + req.host });
  const creds = pid => q('SELECT * FROM webauthn_creds WHERE parent_id=? ORDER BY id', pid);
  const allow = list => list.map(c => ({ id: c.cred_id, transports: c.transports ? JSON.parse(c.transports) : undefined }));

  // ---- parent: register ----
  app.post('/api/webauthn/register/options', auth('parent'), async (req, res) => {
    const p = need(one('SELECT * FROM parents WHERE id=?', req.s.uid)), { rpID } = rp(req);
    const o = await generateRegistrationOptions({
      rpName: 'VisionTeach Connect', rpID, userName: p.name || 'Veli', userDisplayName: p.name || 'Veli',
      userID: new TextEncoder().encode('parent-' + p.id), attestationType: 'none',
      excludeCredentials: allow(creds(p.id)),
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required' },
    });
    putChallenge('reg', req.s.token, o.challenge);
    res.json(o);
  });
  app.post('/api/webauthn/register/verify', auth('parent'), async (req, res) => {
    const expectedChallenge = takeChallenge('reg', req.s.token), { rpID, origin } = rp(req);
    let v;
    try { v = await verifyRegistrationResponse({ response: req.body.response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
    catch { fail(400, 'Doğrulama yapılamadı, lütfen yeniden deneyin'); }
    if (!v.verified) fail(400, 'Doğrulama yapılamadı, lütfen yeniden deneyin');
    const c = v.registrationInfo.credential, label = String(req.body.label || '').trim().slice(0, 60) || 'Bu cihaz';
    if (one('SELECT 1 x FROM webauthn_creds WHERE cred_id=?', c.id)) fail(409, 'Bu cihaz zaten tanıtılmış');
    const id = run('INSERT INTO webauthn_creds (parent_id,cred_id,public_key,counter,transports,label,created) VALUES (?,?,?,?,?,?,?)',
      req.s.uid, c.id, c.publicKey, c.counter, JSON.stringify(c.transports || []), label, now()).lastInsertRowid;
    res.json({ id: Number(id), label });
  });
  app.get('/api/webauthn/credentials', auth('parent'), (req, res) =>
    res.json(creds(req.s.uid).map(c => ({ id: c.id, label: c.label, created: c.created }))));
  app.delete('/api/webauthn/credentials/:id', auth('parent'), (req, res) => {
    need(run('DELETE FROM webauthn_creds WHERE id=? AND parent_id=?', Number(req.params.id) || 0, req.s.uid).changes ? true : null);
    res.json({ ok: true });
  });

  // ---- child mode: unlock ----
  app.get('/api/webauthn/unlock/status', auth('student'), (req, res) =>
    res.json({ available: creds(req.s.uid).length > 0 }));
  app.post('/api/webauthn/unlock/options', auth('student'), async (req, res) => {
    lockout.check(req.s.token);
    const list = creds(req.s.uid);
    if (!list.length) fail(404, 'Parmak izi ya da yüz tanıtılmamış. PIN ile açın');
    const o = await generateAuthenticationOptions({ rpID: rp(req).rpID, allowCredentials: allow(list), userVerification: 'required' });
    putChallenge('unlock', req.s.token, o.challenge);
    res.json(o);
  });
  app.post('/api/webauthn/unlock/verify', auth('student'), async (req, res) => {
    lockout.check(req.s.token);
    const expectedChallenge = takeChallenge('unlock', req.s.token), { rpID, origin } = rp(req);
    const miss = () => { lockout.miss(req.s.token); fail(403, 'Doğrulanamadı'); };
    const r = req.body.response, row = typeof r?.id === 'string' && one('SELECT * FROM webauthn_creds WHERE cred_id=? AND parent_id=?', r.id, req.s.uid);
    if (!row) miss();
    let v;
    try {
      v = await verifyAuthenticationResponse({
        response: r, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
        credential: { id: row.cred_id, publicKey: new Uint8Array(row.public_key), counter: row.counter, transports: row.transports ? JSON.parse(row.transports) : undefined },
      });
    } catch { miss(); }
    if (!v.verified) miss();
    run('UPDATE webauthn_creds SET counter=? WHERE id=?', v.authenticationInfo.newCounter, row.id);
    res.json(exitStudent(req));
  });
}
