// Kamera kalite analizi: sentetik karelerle her yönlendirme durumu. Sunucu gerekmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, assessPhoto, boxBlur, createGuide, textFor, pageFrame, textPresence, brightness, rgbaToGray, resizeGray, CODES } from '../shared/camera-quality.js';

const W = 160, H = 120;
// Sentetik sayfa: koyu zemin, açık kağıt, satır satır "yazı"; sabit tohumlu gürültü.
function scene({ page = [30, 10, 130, 110], bg = 40, paper = 200, ink = 50, text = true, seed = 1, noise = 2 } = {}) {
  const lcg = (s) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, rnd = lcg(1), nz = lcg(seed); // yerleşim sabit, yalnızca gürültü tohuma bağlı
  const d = new Uint8Array(W * H).fill(bg), [x0, y0, x1, y1] = page;
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) d[y * W + x] = paper;
  if (text) for (let y = y0 + 6; y < y1 - 6; y += 6) for (let x = x0 + 5; x < x1 - 14;) {
    const len = 4 + Math.floor(rnd() * 10);
    for (let yy = y; yy < y + 3; yy++) for (let xx = x; xx < Math.min(x + len, x1 - 5); xx++) if (xx >= 0 && xx < W && yy >= 0 && yy < H) d[yy * W + xx] = ink;
    x += len + 3;
  }
  if (noise) for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, d[i] + Math.round((nz() - 0.5) * noise * 2)));
  return { data: d, width: W, height: H };
}
const map = (f, fn) => ({ ...f, data: f.data.map(fn) });
const shift = (f, dx) => { const d = new Uint8Array(f.data.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = f.data[y * W + Math.min(W - 1, Math.max(0, x - dx))]; return { ...f, data: d }; };
const good = scene(), good2 = scene({ seed: 7 });

test('hazır: iyi ışık, kadraj içinde, net, sabit', () => {
  const r = analyze(good, good2);
  assert.equal(r.code, 'ready', JSON.stringify({ c: r.code, s: r.metrics.sharpness, p: r.metrics.page }));
  assert.equal(r.text, 'Harika, çekiyorum.');
  assert.ok(r.metrics.text.present);
  assert.equal(analyze(good, good2, { autoCapture: false }).text, 'Harika, çekebilirsiniz.');
});

test('karanlık', () => {
  const r = analyze(map(good, (v) => v * 0.3), good);
  assert.equal(r.code, 'dark'); assert.equal(r.text, 'Biraz daha ışık gerekli.');
});

test('aşırı parlak', () => {
  const r = analyze(map(good, (v) => Math.min(255, v + 150)), good);
  assert.equal(r.code, 'bright');
  assert.ok(r.metrics.light.overexposed > 0.25);
});

test('bulanık (kutu bulanıklığı)', () => {
  const blurred = boxBlur(good, 3);
  const r = analyze(blurred, blurred);
  assert.equal(r.code, 'blurry', JSON.stringify({ s: r.metrics.sharpness, t: r.metrics.text }));
  assert.ok(r.metrics.sharpness < analyze(good, good).metrics.sharpness / 3);
});

test('sayfa solda taşıyor / sağda / üstte / köşede', () => {
  assert.equal(analyze(scene({ page: [-20, 10, 90, 110] }), null).text, 'Sayfa kadrajın solunda, telefonu sola kaydırın.');
  assert.equal(analyze(scene({ page: [70, 10, 190, 110] }), null).code, 'frame_right');
  assert.equal(analyze(scene({ page: [30, -20, 130, 80] }), null).code, 'frame_top');
  assert.equal(analyze(scene({ page: [30, 40, 130, 150] }), null).code, 'frame_bottom');
  const c = analyze(scene({ page: [-20, -20, 90, 80] }), null);
  assert.equal(c.code, 'frame_left_top'); assert.match(c.text, /sol üst köşesinde, telefonu sola ve yukarı/);
});

test('çok yakın: sayfa iki karşıt kenardan taşıyor ya da kareyi doldurur', () => {
  assert.equal(analyze(scene({ page: [-10, 20, 170, 100] }), null).code, 'too_close');
  assert.equal(analyze(scene({ page: [-10, -10, 170, 130] }), null).code, 'too_close');
  assert.equal(analyze(scene({ page: [0, 0, W, H] }), null).text, 'Biraz uzaklaşın.');
});

test('çok uzak: sayfa küçük', () => {
  const r = analyze(scene({ page: [60, 40, 100, 80] }), null);
  assert.equal(r.code, 'too_far'); assert.equal(r.text, 'Biraz yaklaşın.');
});

test('sayfa yok: dağınık küçük parlak parçalar', () => {
  const f = scene({ page: [0, 0, 0, 0], bg: 110, text: false });
  for (let k = 0; k < 8; k++) for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) f.data[(10 + (k >> 2) * 60 + y) * W + 12 + (k & 3) * 38 + x] = 230;
  const r = analyze(f, null);
  assert.equal(r.code, 'no_page', JSON.stringify(r.metrics.page));
});

test('hareketli', () => {
  const r = analyze(good, shift(good, 6));
  assert.equal(r.code, 'motion'); assert.equal(r.text, 'Telefonu sabit tutun.');
  assert.ok(r.metrics.motion > 5);
  assert.ok(analyze(good, good2).metrics.motion < 5, 'yalnızca gürültü hareket sayılmaz');
});

test('öncelik: ışık > kadraj > mesafe > netlik > hareket', () => {
  const left = scene({ page: [-20, 10, 90, 110] }), dark = map(left, (v) => v * 0.3);
  assert.equal(analyze(dark, shift(dark, 6)).code, 'dark');
  assert.equal(analyze(left, shift(left, 6)).code, 'frame_left');
  const far = boxBlur(scene({ page: [60, 40, 100, 80] }), 2);
  assert.equal(analyze(far, shift(far, 6)).code, 'too_far');
  const b = boxBlur(good, 3);
  assert.equal(analyze(b, shift(b, 6)).code, 'blurry');
});

test('boş sayfa bulanık sayılmaz; requireText metin ister', () => {
  const blank = scene({ text: false });
  assert.equal(analyze(blank, scene({ text: false, seed: 3 })).code, 'ready');
  assert.equal(analyze(blank, null, { requireText: true }).code, 'no_text');
  assert.equal(analyze(blank).metrics.text.present, false);
  assert.equal(analyze(good).metrics.text.present, true);
});

test('parçalar: parlaklık ve sayfa kutusu', () => {
  const b = brightness(good);
  assert.ok(b.mean > 100 && b.p95 >= 190 && b.overexposed === 0);
  const p = pageFrame(good);
  assert.ok(p.found && Math.abs(p.box.x0 - 30) <= 2 && Math.abs(p.box.x1 - 129) <= 3 && p.coverage > 0.45 && p.coverage < 0.6);
  assert.deepEqual(Object.values(p.touches), [false, false, false, false]);
});

test('her kodun metni var', () => {
  for (const c of CODES) assert.ok(textFor(c), c);
});

test('dosya kalite kontrolü', () => {
  assert.deepEqual(assessPhoto(good).issues, []);
  assert.deepEqual(assessPhoto(map(good, (v) => v * 0.3)).issues, ['dark']);
  assert.deepEqual(assessPhoto(boxBlur(good, 3)).issues, ['blurry']);
  // kadraj bakılmaz: taşan sayfa sorun değil
  assert.equal(assessPhoto(scene({ page: [-20, 10, 90, 110] })).ok, true);
  // büyük kare indirilir
  const big = { data: new Uint8Array(320 * 240).fill(10), width: 320, height: 240 };
  assert.deepEqual(assessPhoto(big).issues, ['dark']);
});

test('yardımcılar: rgbaToGray, resizeGray', () => {
  const g = rgbaToGray(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]), 2, 1);
  assert.deepEqual([...g.data], [255, 0]);
  assert.deepEqual([...resizeGray({ data: Uint8Array.of(0, 100, 100, 200), width: 2, height: 2 }, 1, 1).data], [100]);
});

test('createGuide: histerezis, duyuru aralığı, 1 sn hazırdan sonra otomatik çekim', () => {
  const g = createGuide();
  const dark = map(good, (v) => v * 0.3);
  let r = g.update(dark, 0);
  assert.equal(r.code, 'dark'); assert.equal(r.speak, 'Biraz daha ışık gerekli.');
  // 1 karelik titreme durumu değiştirmez, tekrar da duyurmaz
  r = g.update(good, 200); assert.equal(r.code, 'dark'); assert.equal(r.speak, null);
  r = g.update(dark, 400); assert.equal(r.code, 'dark'); assert.equal(r.speak, null);
  // ışık düzelir: 400 ms sürince kabul, ama son duyurudan 2 sn geçmeden konuşmaz
  let spoken = [], captured = null;
  for (let t = 600; t <= 4000; t += 200) {
    r = g.update(t % 400 ? good : good2, t);
    if (r.speak) spoken.push([t, r.speak]);
    if (r.capture && captured == null) captured = t;
  }
  assert.deepEqual(spoken, [[2000, 'Harika, çekiyorum.']]);
  assert.ok(captured >= 1600 && captured <= 1800, 'hazır başlangıcı 600 + 1000 ms: ' + captured);
  assert.equal(g.update(good, 4200).capture, false, 'bir kez önerir');
  g.reset(); assert.equal(g.update(good, 5000).code, 'ready');
});

test('createGuide: sorun sürerse repeatMs sonra tekrar; autoCapture kapalıysa çekim önerilmez', () => {
  const g = createGuide({ autoCapture: false }), dark = map(good, (v) => v * 0.3);
  const said = []; let cap = false;
  for (let t = 0; t <= 9000; t += 250) { const r = g.update(dark, t); if (r.speak) said.push(t); }
  assert.deepEqual(said, [0, 8000]);
  for (let t = 10000; t <= 13000; t += 250) { const r = g.update(t % 500 ? good : good2, t); cap ||= r.capture; }
  assert.equal(cap, false);
});
