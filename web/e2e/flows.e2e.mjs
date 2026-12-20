// End-to-end flows in a real browser, keyboard only (Tab + Enter/Space/typing), at 390, 768 and 1440 px.
// Every screen: axe 0 violations, focus on h1 after a route change, no console errors, no horizontal scroll.
// Needs the built app (npm run build). Run: npm run e2e  (WIDTHS=390 to run one width, CHROME=<chrome.exe>).
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer, launch, newPage, axe, noHScroll, atPage, tabTo, press, type, noErrors, assert } from './lib.mjs';

const WIDTHS = (process.env.WIDTHS || '390,768,1440').split(',').map(Number);
let step = '', cur;
const log = s => { step = s; console.log('  · ' + s); };
// The visual toast (aria-hidden, pointer-events: none) briefly covers controls; axe target-size would flag that overlap.
const check = async (page, where) => { await page.waitForFunction(() => !document.querySelector('.toast.show'), null, { timeout: 10000 }); await axe(page, where); await noHScroll(page, where); noErrors(page, where); };
const role = (page, r, name, exact = true) => page.getByRole(r, { name, exact });
const nav = (page, name) => page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name, exact: true });

async function teacher(s, b, width) {
  const p = cur = await newPage(b, { width });
  log('öğretmen: giriş');
  await p.goto(s.origin + '/');
  await press(p, p.getByRole('link', { name: /Öğretmen girişi/ }));
  await atPage(p, 'Öğretmen girişi');
  await check(p, 'öğretmen giriş');
  await type(p, role(p, 'textbox', 'E-posta'), 'demo@okul.com');
  await type(p, role(p, 'textbox', 'Şifre'), 'demo1234');
  await press(p, role(p, 'button', 'Giriş yap'));
  await atPage(p, 'Sınıfım');
  await check(p, 'sınıfım');

  log('öğretmen: öğrenci ekleme');
  await type(p, role(p, 'textbox', 'Ad soyad'), 'Deniz Yıldız');
  await press(p, role(p, 'button', 'Öğrenciyi ekle'));
  await role(p, 'heading', 'Deniz Yıldız').waitFor();
  await check(p, 'öğrenci eklendi');

  log('öğretmen: ödev paylaşma');
  await press(p, nav(p, 'Paylaş'));
  await atPage(p, 'Paylaş');
  await type(p, role(p, 'textbox', 'Başlık'), 'Türkçe: Okuma soruları');
  await type(p, role(p, 'textbox', 'Metin'), '1) Hikâyenin kahramanı kim?');
  await press(p, role(p, 'button', 'Paylaş'));
  await atPage(p, 'Türkçe: Okuma soruları'); // paylaşınca ayrıntıya gider

  log('öğretmen: anahtarı düzenleme');
  await check(p, 'ödev ayrıntısı');
  const answer1 = p.getByRole('group', { name: 'Soru 1' }).getByRole('textbox', { name: 'Cevap' });
  await type(p, answer1, 'Ayşe');
  const saved = p.waitForResponse(r => /\/api\/teacher\/posts\/\d+$/.test(r.url()) && r.request().method() === 'PUT');
  await press(p, role(p, 'button', 'Kaydet'));
  assert.equal((await saved).status(), 200);
  const id = Number(p.url().split('/').pop());
  const post = await p.evaluate(async id => (await fetch('/api/teacher/posts/' + id, { headers: { authorization: 'Bearer ' + localStorage.getItem('tok') } })).json(), id);
  assert.equal(post.key[0].a, 'Ayşe', 'anahtar kaydedildi');

  log('öğretmen: haftalık etkinlik önerme ve onaylama');
  await press(p, nav(p, 'Haftanın konusu'));
  await atPage(p, 'Haftanın konusu');
  await type(p, role(p, 'textbox', 'Konu'), 'Bölme');
  await press(p, role(p, 'button', 'Etkinlik öner'));
  await role(p, 'button', 'Onayla ve velilere gönder').waitFor();
  await check(p, 'öneri (taslak)');
  const tok = await p.evaluate(() => localStorage.getItem('tok'));
  const pt = await parentToken(s);
  assert.equal((await s.api('/parent/week', null, pt)).topic, 'Kesirler', 'onaysız etkinlik veliye çıkmaz');
  const approve = role(p, 'button', 'Onayla ve velilere gönder');
  await press(p, approve);
  const dlg = p.getByRole('alertdialog').or(p.getByRole('dialog'));
  await dlg.waitFor();
  await check(p, 'onay diyaloğu');
  await p.keyboard.press('Escape'); // diyalog Esc ile kapanır, odak açan düğmeye döner
  await dlg.waitFor({ state: 'detached' });
  assert.ok(await approve.evaluate(e => e === document.activeElement), 'Esc sonrası odak düğmeye döndü');
  await p.keyboard.press('Enter');
  await dlg.waitFor();
  await press(p, role(p, 'button', 'Onayla ve gönder'));
  await p.getByText('Onaylandı', { exact: true }).waitFor();
  assert.equal((await s.api('/parent/week', null, pt)).topic, 'Bölme', 'onaydan sonra veliye çıkar');

  log('öğretmen: mesaja cevap');
  await press(p, nav(p, 'Mesajlar'));
  await atPage(p, 'Mesajlar');
  await check(p, 'mesajlar');
  await press(p, p.getByRole('link', { name: /^Ali velisi/ }));
  await atPage(p, 'Ali velisi');
  await type(p, role(p, 'textbox', 'Mesajınız'), 'Teşekkürler, yarın konuşalım.');
  await press(p, role(p, 'button', 'Cevabı gönder'));
  await p.getByRole('list', { name: 'Mesajlar' }).getByText('Teşekkürler, yarın konuşalım.').waitFor();
  await check(p, 'sohbet');

  log('öğretmen: özet ve etki');
  await press(p, nav(p, 'Haftalık özet'));
  await atPage(p, 'Haftalık özet');
  await check(p, 'özet');
  await press(p, nav(p, 'Etki'));
  await atPage(p, 'Etki');
  await check(p, 'etki');
  await p.context().close();
  return tok;
}

const apiAs = (p, path, init = {}) => p.evaluate(async ([path, init]) => {
  const r = await fetch('/api' + path, { ...init, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + localStorage.getItem('tok'), 'x-student': localStorage.getItem('child') || '' } });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [path, init]);

async function parent(s, b, width, tt) {
  const p = cur = await newPage(b, { width });
  log('veli: SMS ile giriş');
  await p.goto(s.origin + '/');
  await p.keyboard.press('Tab'); // ilk Tab: "İçeriğe geç"
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'İçeriğe geç');
  assert.ok(await p.evaluate(() => document.activeElement.getBoundingClientRect().top >= 0), 'atlama bağlantısı odakta görünür');
  await p.keyboard.press('Enter');
  assert.ok(await p.evaluate(() => document.querySelector('main').contains(document.activeElement)), 'odak ana içerikte');
  await press(p, p.getByRole('link', { name: /Veli girişi/ }));
  await atPage(p, 'Veli girişi');
  await check(p, 'veli giriş');
  await type(p, role(p, 'textbox', 'Cep telefonu'), '555 222 33 44');
  await press(p, role(p, 'button', 'Kod gönder'));
  const code = (await p.locator('.code-box').innerText()).replace(/\D/g, '');
  assert.equal(code.length, 6, 'demo kodu ekranda');
  await check(p, 'kod adımı');
  await type(p, role(p, 'textbox', 'Kod'), code);
  await press(p, role(p, 'button', 'Giriş yap'));

  log('veli: kurulum (çocuk → mod → PIN → tanıtım)');
  await atPage(p, 'Çocuğunuzu ekleyin');
  await check(p, 'kurulum çocuk');
  await type(p, role(p, 'textbox', 'Adınız soyadınız'), 'Elif Kaya');
  await type(p, role(p, 'textbox', 'Davet kodu'), 'ZEY456');
  await press(p, role(p, 'button', 'Ekle'));
  await atPage(p, 'Nasıl kullanmak istersiniz?');
  await check(p, 'kurulum mod');
  await press(p, p.getByRole('button', { name: /^Sesli mod/ }));
  await atPage(p, 'Veli PIN kodu');
  await check(p, 'kurulum PIN');
  await type(p, role(p, 'textbox', 'PIN kodu'), '1234');
  await type(p, role(p, 'textbox', 'PIN kodu (tekrar)'), '1234');
  await press(p, role(p, 'button', 'Kaydet'));
  await atPage(p, 'Sesli tanıtım');
  await check(p, 'tanıtım');
  while (await role(p, 'button', 'Sonraki').count()) await press(p, role(p, 'button', 'Sonraki'));
  await press(p, role(p, 'button', 'Tanıtımı bitir'));
  await atPage(p, 'Bugün');
  await check(p, 'bugün');

  log('veli: Ödevler ve "Bunu okuyamadım"');
  await press(p, nav(p, 'Ödevler'));
  await atPage(p, 'Ödevler ve duyurular');
  await check(p, 'ödevler');
  await press(p, p.getByRole('article', { name: 'Veli toplantısı' }).getByRole('button', { name: 'Bunu okuyamadım' }));
  const sid = (await s.api('/teacher/students', null, tt)).find(x => x.name === 'Zeynep').id;
  await p.waitForFunction(() => true);
  for (let i = 0; i < 50 && !(await s.api('/teacher/messages/' + sid, null, tt)).some(m => m.kind === 'unreadable'); i++) await p.waitForTimeout(100);
  assert.ok((await s.api('/teacher/messages/' + sid, null, tt)).some(m => m.kind === 'unreadable' && m.body.includes('Veli toplantısı')), 'okunamadı mesajı öğretmene gitti');
  await check(p, 'okuyamadım sonrası');

  log('veli: Kontrol (önce cevap, tek seferlik açılış, 409)');
  await press(p, p.getByRole('article', { name: 'Matematik: Kesirler' }).getByRole('link', { name: 'Ödevi kontrol et' }));
  await atPage(p, 'Matematik: Kesirler');
  await check(p, 'kontrol');
  await press(p, role(p, 'button', 'Kaydet ve kontrol et'));
  await p.getByText(/cevabını/).first().waitFor();
  assert.equal((await apiAs(p, '/parent/posts/1/check')).body.questions[0].given, null, 'boş cevapla açılmaz');
  await type(p, role(p, 'textbox', 'Çocuğun cevabı'), '1');
  await press(p, role(p, 'button', 'Kaydet ve kontrol et'));
  await p.waitForFunction(() => [...document.querySelectorAll('[aria-live="assertive"]')].some(e => e.textContent.includes('1 (bir bütün)')), null, { timeout: 10000 });
  const shown = await p.evaluate(() => {
    const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (w.currentNode.textContent.includes('bir bütün') && !w.currentNode.parentElement.closest('[aria-live="assertive"]')) out.push(w.currentNode.parentElement.outerHTML);
    return out;
  });
  assert.deepEqual(shown, [], 'sesli modda doğru cevap ekranda görünmez (yalnızca fısıltı bölgesinde)');
  await p.getByText(/sonucu yalnızca size söylendi/).waitFor();
  await role(p, 'button', 'Tekrar dinle').waitFor();
  await check(p, 'kontrol sonucu');
  const again = await apiAs(p, '/parent/posts/1/check/0', { method: 'POST', body: JSON.stringify({ given: '2' }) });
  assert.equal(again.status, 409, 'ikinci açılış 409');
  assert.equal(again.body.error, 'Bu soru zaten açıldı');
  await p.reload();
  await role(p, 'heading', 'Soru 2 / 3').waitFor();
  await check(p, 'kontrol yeniden yüklendi');

  log('veli: Mesaj (onay adımıyla)');
  await press(p, nav(p, 'Mesajlar'));
  await atPage(p, 'Mesajlar');
  await check(p, 'veli mesajlar');
  await type(p, role(p, 'textbox', 'Mesajınız'), 'Yarın okula geç geleceğiz.');
  await press(p, role(p, 'button', 'Devam et'));
  await role(p, 'button', 'Mesajı gönder').waitFor();
  await check(p, 'mesaj onayı');
  assert.ok(!(await s.api('/teacher/messages/' + sid, null, tt)).some(m => m.body.includes('geç geleceğiz')), 'onaydan önce gönderilmez');
  await press(p, role(p, 'button', 'Mesajı gönder'));
  await p.getByRole('list', { name: /Mesajlar/ }).getByText('Yarın okula geç geleceğiz.').waitFor();
  assert.ok((await s.api('/teacher/messages/' + sid, null, tt)).some(m => m.body === 'Yarın okula geç geleceğiz.'), 'mesaj öğretmene ulaştı');
  await check(p, 'mesaj gönderildi');

  log('veli: Birlikte (etkinlik yapıldı ve not)');
  await press(p, nav(p, 'Birlikte'));
  await atPage(p, 'Birlikte öğren');
  await check(p, 'birlikte');
  const act = p.getByRole('article').filter({ has: p.getByRole('heading', { name: 'Etkinlik 1' }) });
  await type(p, act.getByRole('textbox', { name: 'Nasıl geçti?' }), 'bölmede zorlandı');
  await press(p, act.getByRole('button', { name: 'Yapıldı olarak işaretle' }));
  for (let i = 0; i < 50 && !(await s.api('/teacher/summary', null, tt)).notes.length; i++) await p.waitForTimeout(100);
  assert.deepEqual((await s.api('/teacher/summary', null, tt)).notes, [{ name: 'Zeynep', note: 'bölmede zorlandı' }], 'not öğretmene ulaştı');
  await act.getByRole('button', { name: 'Notu güncelle' }).waitFor();
  await act.getByText('Yapıldı', { exact: true }).waitFor();
  await check(p, 'etkinlik yapıldı');

  log('veli: Ayarlar (mod, yazı, renk)');
  await press(p, nav(p, 'Diğer'));
  await atPage(p, 'Diğer');
  await check(p, 'diğer');
  await press(p, p.getByRole('link', { name: /^Ayarlar/ }));
  await atPage(p, 'Ayarlar');
  await check(p, 'ayarlar');
  await tabTo(p, p.getByRole('radio', { name: /^Sesli mod/ }));
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.getByRole('radio', { name: /^Kolay okuma modu/ }).isChecked(), true);
  const pick = async (name, value) => {
    const sel = role(p, 'combobox', name);
    await tabTo(p, sel);
    for (let i = 0; i < 6 && await sel.evaluate(e => e.selectedOptions[0].textContent) !== value; i++) await p.keyboard.press('ArrowDown');
    assert.equal(await sel.evaluate(e => e.selectedOptions[0].textContent), value, name);
  };
  await pick('Yazı tipi', 'Lexend');
  await pick('Yazı boyutu', 'Çok büyük');
  await pick('Arka plan', 'Koyu');
  const put = p.waitForResponse(r => r.url().endsWith('/api/parent/profile') && r.request().method() === 'PUT');
  await press(p, role(p, 'button', 'Kaydet'));
  assert.equal((await put).status(), 200);
  await p.reload();
  await atPage(p, 'Ayarlar');
  const body = await p.evaluate(() => ({ ...document.body.dataset }));
  assert.equal(body.mode, 'easy', 'mod kaydedildi');
  assert.equal(body.bg, 'dark', 'renk kaydedildi');
  assert.equal(await role(p, 'combobox', 'Yazı tipi').evaluate(e => e.selectedOptions[0].textContent), 'Lexend', 'yazı tipi kaydedildi');
  assert.equal(await role(p, 'combobox', 'Yazı boyutu').evaluate(e => e.selectedOptions[0].textContent), 'Çok büyük', 'yazı boyutu kaydedildi');
  await check(p, 'ayarlar (kolay okuma, koyu)');

  log('veli: çocuk moduna geçiş');
  await press(p, p.getByRole('link', { name: 'Diğer', exact: true }).first());
  await atPage(p, 'Diğer');
  await press(p, p.getByRole('link', { name: /^Çocuğum/ }));
  await atPage(p, 'Zeynep');
  await check(p, 'çocuğum');
  const seen = [];
  p.on('response', async r => { if (r.url().includes('/api/')) seen.push(r.url() + ' ' + await r.text().catch(() => '')); });
  await press(p, role(p, 'button', 'Çocuk moduna geç'));
  await atPage(p, 'Ödevlerim');
  await student(s, p, seen);
  await p.context().close();
}

async function student(s, p, seen) {
  log('öğrenci: ödevler (anahtar ve sorular sızmıyor)');
  await check(p, 'öğrenci ödevler');
  await p.getByRole('article', { name: 'Türkçe: Okuma soruları' }).waitFor();
  const leaks = ['"key"', '1 (bir bütün)', 'İki yarım elmayı', 'Ayşe', 'Cevap 1', 'İpucu 1', '"hint"', '"answer"', '"questions"'];
  const leaked = () => seen.filter(x => leaks.some(l => x.includes(l)));

  log('öğrenci: "Bitirdim"');
  const hw = p.getByRole('article', { name: 'Türkçe: Okuma soruları' });
  await press(p, hw.getByRole('button', { name: /Bitirdim/ }));
  await hw.getByText(/Teslim ettin|Bitirdin|teslim/i).first().waitFor();
  await check(p, 'bitirdim');

  log('öğrenci: yıldızlar');
  await press(p, nav(p, 'Yıldızlarım'));
  await atPage(p, 'Yıldızlarım');
  await check(p, 'yıldızlar');
  const stars = await apiAs(p, '/student/stars');
  assert.ok(stars.body.total >= 2, 'ödev + etkinlik yıldızı');
  assert.match(await p.locator('main').innerText(), new RegExp(stars.body.total + '\\s*Yıldız'));
  await p.getByText('İlk yıldız').waitFor();
  await press(p, nav(p, 'Oyunlarım'));
  await atPage(p, 'Oyunlarım');
  await check(p, 'oyunlar');

  log('öğrenci: PIN ile çıkış');
  await press(p, nav(p, 'Veli modu'));
  await atPage(p, 'Veli moduna dön');
  await check(p, 'veli moduna dön');
  await type(p, role(p, 'textbox', 'Veli PIN kodu'), '9999');
  await press(p, role(p, 'button', 'Veli modunu aç'));
  await p.getByRole('alert').filter({ hasText: /PIN/ }).first().waitFor();
  await type(p, role(p, 'textbox', 'Veli PIN kodu'), '1234');
  await press(p, role(p, 'button', 'Veli modunu aç'));
  await atPage(p, 'Bugün');
  assert.ok(seen.some(x => x.includes('/api/student/posts')), 'öğrenci yanıtları izlendi');
  assert.deepEqual(leaked(), [], 'öğrenci ağ yanıtlarında anahtar/soru yok');
  const dom = await p.evaluate(() => JSON.stringify(localStorage));
  assert.ok(!dom.includes('bir bütün'), 'localStorage temiz');
}

async function paging(s, b, width, tt) {
  log('sayfalama: "Daha fazla göster"');
  for (let i = 1; i <= 22; i++) await s.api('/teacher/posts', { kind: 'announcement', title: 'Duyuru ' + i, body: 'Kısa duyuru ' + i }, tt);
  const p = cur = await newPage(b, { width, token: await parentToken(s) });
  await p.goto(s.origin + '/parent/homework');
  await atPage(p, 'Ödevler ve duyurular').catch(() => undefined); // ilk yüklemede odak taşınmaz
  const arts = p.locator('main article');
  await arts.first().waitFor();
  assert.equal(await arts.count(), 20);
  await press(p, role(p, 'button', 'Daha fazla göster'));
  await p.waitForFunction(() => document.querySelectorAll('main article').length > 20);
  const n = await arts.count();
  assert.equal(n, 25, 'kalan kayıtlar yüklendi');
  assert.ok(await arts.nth(20).evaluate(e => e.contains(document.activeElement) || e.closest('li')?.contains(document.activeElement) || document.activeElement.contains(e)), 'odak ilk yeni kayıtta');
  await p.waitForFunction(() => /kayıt daha yüklendi/.test(document.body.textContent));
  assert.equal(await role(p, 'button', 'Daha fazla göster').count(), 0, 'son sayfada düğme yok');
  await check(p, 'sayfalama');
  await p.context().close();
}

async function errorsAndSw(s, b, width) {
  log('hata durumu: sunucu hatası → "Tekrar dene"');
  const p = cur = await newPage(b, { width, token: await parentToken(s) });
  await p.route('**/api/parent/posts?*', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Sunucu hatası"}' }));
  await p.goto(s.origin + '/parent/homework');
  const retry = role(p, 'button', 'Tekrar dene');
  await retry.waitFor();
  await p.getByText('Sunucu hatası').first().waitFor();
  p.errors = [];
  await check(p, 'hata durumu');
  await p.unroute('**/api/parent/posts?*');
  await press(p, retry);
  await p.locator('main article').first().waitFor();
  await check(p, 'tekrar denendi');
  await p.context().close();

  log('service worker: eski istemcinin önbelleği (vtc-v1) silinir');
  const q = cur = await newPage(b, { width });
  await q.context().addInitScript(() => { caches.open('vtc-v1').then(c => c.put('/app.js', new Response('eski'))); });
  await q.goto(s.origin + '/');
  await q.evaluate(() => navigator.serviceWorker.ready);
  await q.waitForFunction(async () => !(await caches.keys()).includes('vtc-v1'), null, { timeout: 10000, polling: 200 });
  assert.deepEqual(await q.evaluate(() => caches.keys()), ['vtc-shell-v2']);
  await q.context().close();
}

async function noAi(b, width) {
  log('yapay zekâ yokken (503) arayüz hatayı söylüyor');
  const s = await startServer({ ai: false });
  try {
    const tt = (await s.api('/teacher/login', { email: 'demo@okul.com', password: 'demo1234' })).token;
    const p = cur = await newPage(b, { width, token: tt });
    await p.goto(s.origin + '/teacher/week');
    await role(p, 'heading', 'Haftanın konusu').waitFor();
    await type(p, role(p, 'textbox', 'Konu'), 'Bölme');
    await press(p, role(p, 'button', 'Etkinlik öner'));
    await p.getByRole('alert').filter({ hasText: 'Yapay zekâ ayarlı değil' }).waitFor();
    p.errors = p.errors.filter(e => !/503/.test(e));
    await check(p, 'AI 503');
    await p.context().close();
  } finally { s.stop(); }
}

let pTok;
async function parentToken(s) {
  if (pTok) return pTok;
  const { demoCode } = await s.api('/parent/sms', { phone: '5551112233' });
  return (pTok = (await s.api('/parent/verify', { phone: '5551112233', code: demoCode })).token);
}

for (const width of WIDTHS) {
  console.log(`\n=== ${width}px`);
  const s = await startServer(), b = await launch();
  pTok = null;
  try {
    const tt = await teacher(s, b, width);
    await parent(s, b, width, tt);
    await paging(s, b, width, tt);
    if (width === WIDTHS[0]) { await errorsAndSw(s, b, width); await noAi(b, width); }
  } catch (e) {
    console.error(`FAIL @ ${width}px, adım: ${step}`);
    if (cur && !cur.isClosed()) {
      const shot = join(tmpdir(), `vtc-e2e-fail-${width}.png`);
      await cur.screenshot({ path: shot, fullPage: true }).catch(() => undefined);
      console.error('URL: ' + cur.url() + '\nEkran görüntüsü: ' + shot + '\nHatalar: ' + JSON.stringify(cur.errors) + '\n' + (await cur.locator('main').ariaSnapshot().catch(() => '')).slice(0, 3000));
    }
    throw e;
  } finally { await b.close(); s.stop(); }
}
console.log('\nE2E FLOWS OK');
