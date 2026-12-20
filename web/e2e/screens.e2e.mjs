// Every screen of every role at 320, 390, 768 and 1440 px: axe 0 violations, no horizontal scroll, no console errors.
// Plus dark theme, forced colors (Windows high contrast), more contrast and the easy-reading themes at 390 px.
// Needs the built app (npm run build). Run: npm run e2e  (WIDTHS=320 to run one width, CHROME=<chrome.exe>).
import { startServer, launch, newPage, axe, noHScroll, noErrors } from './lib.mjs';

const WIDTHS = (process.env.WIDTHS ?? '320,390,768,1440').split(',').filter(Boolean).map(Number);
const THEMES = process.env.THEMES !== '0';
const s = await startServer(), b = await launch();
const sms = async phone => { const { demoCode } = await s.api('/parent/sms', { phone }); return (await s.api('/parent/verify', { phone, code: demoCode })).token; };
const put = (tok, body) => s.api('/parent/profile', body, tok, 'PUT');

const tt = (await s.api('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).token;
const pt = await sms('5551112233');
const t0 = (await s.api('/teacher/register', { email: 'yeni@okul.com', password: 'yeni1234', name: 'Yeni Öğretmen' })).token; // no class yet
const st = (await s.api('/parent/qr', {}, pt)).url.split('/join/')[1];
// Parents stopped at each setup step.
const s1 = await sms('5553000001');
const s2 = await sms('5553000002'); await s.api('/parent/link', { invite: 'ZEY456', name: 'Elif' }, s2);
const s3 = await sms('5553000003'); await s.api('/teacher/students', { name: 'Ece' }, tt);
const ece = (await s.api('/teacher/students', null, tt)).find(x => x.name === 'Ece').invite;
await s.api('/parent/link', { invite: ece, name: 'Ece velisi' }, s3); await put(s3, { mode: 'voice' });
const s4 = await sms('5553000004'); await s.api('/parent/link', { invite: 'CAN789', name: 'Can velisi' }, s4); await put(s4, { mode: 'easy', pin: '1234' });
// Some data so lists are not empty.
await s.api('/parent/messages', { body: 'Merhaba, kesirlerde zorlanıyoruz.', kind: 'meeting' }, pt);
await s.api('/parent/week/1/done/0', { note: 'kesirlerde zorlandı' }, pt);

const SCREENS = [
  ['', '/'], ['', '/login/parent'], ['', '/login/teacher'], ['', '/bilinmeyen-sayfa'],
  [s1, '/parent/setup/child'], [s2, '/parent/setup/mode'], [s3, '/parent/setup/pin'], [s4, '/parent/setup/intro'],
  ...['today', 'homework', 'homework/1', 'together', 'together/reading', 'together/braille', 'messages', 'more', 'more/calendar', 'more/child', 'more/document', 'more/settings']
    .map(x => [pt, '/parent/' + x]),
  ...['class', 'posts', 'posts/1', 'posts/2', 'week', 'messages', 'messages/1', 'summary', 'impact'].map(x => [tt, '/teacher/' + x]),
  ...['homework', 'games', 'games/braille', 'stars', 'exit'].map(x => [st, '/student/' + x]),
  ...['class', 'posts', 'week', 'messages', 'summary', 'impact'].map(x => [t0, '/teacher/' + x]),
];

const fails = [];
async function visit(opts, sc) {
  try { await visit1(opts, sc); } catch (e) { fails.push(e.message.split('\n').slice(0, 6).join('\n')); console.error('✗ ' + fails.at(-1)); }
}
async function visit1({ width, media, settings }, [token, path]) {
  const p = await newPage(b, { width, token });
  if (media) await p.emulateMedia(media);
  await p.goto(s.origin + path);
  await p.locator('h1').first().waitFor();
  await p.waitForLoadState('networkidle');
  await p.waitForFunction(() => !document.querySelector('[aria-busy="true"], .loading'), null, { timeout: 10000 }).catch(() => undefined);
  const where = `${path} @ ${width}px ${JSON.stringify(media || settings || '')}`;
  await axe(p, where);
  await noHScroll(p, where);
  noErrors(p, where);
  await p.context().close();
}

let n = 0;
// Four pages at a time; each has its own browser context.
const all = (opts, list) => new Promise(done => {
  let i = 0, active = 0;
  const next = () => {
    if (i === list.length && !active) return done();
    while (active < 4 && i < list.length) { active++; n++; visit(opts, list[i++]).finally(() => { active--; next(); }); }
  };
  next();
});
try {
  for (const width of WIDTHS) {
    console.log(`=== ${width}px`);
    await all({ width }, SCREENS);
  }
  for (const media of THEMES ? [{ colorScheme: 'dark' }, { forcedColors: 'active' }, { contrast: 'more' }, { forcedColors: 'active', colorScheme: 'dark' }] : []) {
    console.log('=== 390px ' + JSON.stringify(media));
    await all({ width: 390, media }, SCREENS);
  }
  // Easy-reading mode: every background, the biggest text, each font.
  for (const settings of THEMES ? [{ font: 'lexend', size: 'xl', bg: 'cream' }, { font: 'verdana', size: 'l', bg: 'blue' }, { font: 'atkinson', size: 'xl', bg: 'yellow' }, { font: 'lexend', size: 'm', bg: 'dark' }] : []) {
    console.log('=== kolay okuma ' + JSON.stringify(settings));
    await put(pt, { mode: 'easy', settings: { tts: false, rate: 1, ...settings } });
    await all({ width: 390, settings }, SCREENS.filter(x => x[0] === pt || x[0] === st));
  }
  await put(pt, { mode: 'voice', settings: { tts: false, rate: 1, font: 'atkinson', size: 'l', bg: 'cream' } });
  if (fails.length) throw new Error(fails.length + ' ekranda sorun var');
  console.log(`E2E SCREENS OK (${n} ekran)`);
} finally { await b.close(); s.stop(); }
