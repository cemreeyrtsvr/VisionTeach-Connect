// Kamera yönlendirme: görüntü kalitesi analizi. Saf ESM, bağımlılıksız; tarayıcıda ve Node'da çalışır.
// Girdi her yerde bir "kare": { data: Uint8Array | Uint8ClampedArray (gri, satır sırasıyla), width, height }.
// Küçük örnek kullanın (önerilen 160x120, dikey telefonda 120x160). Eşikler bu boyuta göre ayarlıdır.

/**
 * Eşikler. analyze/createGuide'a verilen opts bunların üstüne yazılır. Hepsi gerçek cihazda ince ayar ister.
 */
export const DEFAULTS = {
  // Işık
  darkP95: 100,        // %95'lik parlaklık bunun altındaysa "karanlık" (kağıt bile parlak değil)
  darkMean: 40,        // ortalama bunun altındaysa "karanlık"
  overLevel: 250,      // bu değer ve üstü "aşırı pozlanmış" piksel sayılır
  overRatio: 0.25,     // aşırı pozlanmış piksel oranı bunu aşarsa "çok parlak"
  // Kadraj
  flatContrast: 20,    // bulanıklaştırılmış karede %95-%5 farkı bunun altındaysa kare tek düzedir (sayfa kadrajı doldurur)
  blurRadius: 2,       // kağıt bölgesi bulmadan önce kutu bulanıklığı yarıçapı (yazıyı kağıda karıştırır)
  minPageArea: 0.04,   // en büyük açık bölge kare alanının bu oranından küçükse sayfa yok
  edgeMargin: 0.02,    // sayfa kutusu kenara bu oranda yakınsa "kenardan taşıyor" sayılır
  minCoverage: 0.30,   // sayfa kutusunun kare alanına oranı bunun altındaysa "çok uzak"
  closeCoverage: 0.85, // kenardan taşıyan sayfa bu orandan büyükse kaydırma değil "uzaklaşın" denir
  // Netlik
  blurVar: 1000,       // sayfa içi Laplacian varyansı bunun altındaysa bulanık (sentetik: net ~14000, hafif bulanık ~2400, bulanık ~450; gerçek cihazda ayarlanmalı)
  contentStd: 10,      // sayfa içi gri sapma bunun altındaysa içerik yok (boş sayfa): netlik ölçülemez, bulanık sayılmaz
  // Metin
  edgeThr: 24,         // kenar pikseli sayılması için gradyan eşiği
  textEdgeMin: 0.02,   // kenar yoğunluğu bunun üstündeyse metin var
  requireText: false,  // true ise metin görünmeden "hazır" olunmaz ("no_text")
  // Hareket
  motionMax: 5,        // iki kare arası ortalama mutlak fark (0-255) bunu aşarsa "hareketli"
  // Zamanlama (createGuide)
  stableMs: 400,       // yeni durum bu kadar sürerse kabul edilir (histerezis)
  minGapMs: 2000,      // iki duyuru arası en az süre
  repeatMs: 8000,      // sorun sürüyorsa aynı mesajın tekrar süresi (hazır mesajı tekrarlanmaz)
  readyMs: 1000,       // kesintisiz hazır kalma süresi: sonra otomatik çekim önerilir
  autoCapture: true,   // false ise capture hiç önerilmez, hazır metni "Çekebilirsiniz" olur
};

export const CODES = ['dark', 'bright', 'no_page', 'frame_left', 'frame_right', 'frame_top', 'frame_bottom', 'too_close', 'too_far', 'no_text', 'blurry', 'motion', 'ready'];

const SIDE = { left: ['sol', 'sola'], right: ['sağ', 'sağa'], top: ['üst', 'yukarı'], bottom: ['alt', 'aşağı'] };
const POS = { left: 'solunda', right: 'sağında', top: 'üstünde', bottom: 'altında' };

/** Kod -> Türkçe yönlendirme metni. Köşe taşmaları "frame_left_top" gibi birleşik kod alır. */
export function textFor(code, o = DEFAULTS) {
  if (code.startsWith('frame_')) {
    const s = code.slice(6).split('_');
    if (s.length === 1) return `Sayfa kadrajın ${POS[s[0]]}, telefonu ${SIDE[s[0]][1]} kaydırın.`;
    return `Sayfa kadrajın ${SIDE[s[0]][0]} ${SIDE[s[1]][0]} köşesinde, telefonu ${SIDE[s[0]][1]} ve ${SIDE[s[1]][1]} kaydırın.`;
  }
  return ({
    dark: 'Biraz daha ışık gerekli.',
    bright: 'Çok parlak. Işığı azaltın ya da telefonu hafifçe eğin.',
    no_page: 'Sayfayı göremiyorum. Telefonu sayfanın üzerine tutun.',
    too_close: 'Biraz uzaklaşın.',
    too_far: 'Biraz yaklaşın.',
    no_text: 'Sayfada yazı göremiyorum.',
    blurry: 'Görüntü net değil. Telefonu sabit tutun.',
    motion: 'Telefonu sabit tutun.',
    ready: o.autoCapture === false ? 'Harika, çekebilirsiniz.' : 'Harika, çekiyorum.',
  })[code];
}

const pct = (hist, n, p) => { let c = 0; const t = n * p; for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= t) return i; } return 255; };

/** Parlaklık: ortalama, %5/%95 yüzdelik, aşırı pozlanmış piksel oranı. */
export function brightness({ data, width, height }, o = DEFAULTS) {
  const n = width * height, h = new Uint32Array(256); let sum = 0, over = 0;
  for (let i = 0; i < n; i++) { const v = data[i]; h[v]++; sum += v; if (v >= o.overLevel) over++; }
  return { mean: sum / n, p5: pct(h, n, 0.05), p95: pct(h, n, 0.95), overexposed: over / n };
}

const fullBox = (f) => ({ x0: 0, y0: 0, x1: f.width - 1, y1: f.height - 1 });
const shrink = (b, k) => ({ x0: b.x0 + k, y0: b.y0 + k, x1: b.x1 - k, y1: b.y1 - k });

/** Netlik: Laplacian varyansı (kutu verilirse yalnızca kutu içinde). Büyük = keskin. */
export function sharpness(f, box = fullBox(f)) {
  const { data: d, width: w } = f; let s = 0, s2 = 0, n = 0;
  for (let y = Math.max(1, box.y0); y <= Math.min(f.height - 2, box.y1); y++)
    for (let x = Math.max(1, box.x0); x <= Math.min(w - 2, box.x1); x++) {
      const i = y * w + x, l = 4 * d[i] - d[i - 1] - d[i + 1] - d[i - w] - d[i + w];
      s += l; s2 += l * l; n++;
    }
  if (!n) return 0;
  const m = s / n; return s2 / n - m * m;
}

/** İki kare arası hareket: ortalama mutlak fark (0-255). Boyutlar farklıysa 0. */
export function motion(a, b) {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return 0;
  let s = 0; const n = a.data.length;
  for (let i = 0; i < n; i++) s += Math.abs(a.data[i] - b.data[i]);
  return s / n;
}

/** Kutu bulanıklığı (integral görüntü ile). */
export function boxBlur({ data, width: w, height: h }, r) {
  const I = new Int32Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += data[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    out[y * w + x] = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return { data: out, width: w, height: h };
}

function otsu(h, n) {
  let sumAll = 0; for (let i = 0; i < 256; i++) sumAll += i * h[i];
  let wB = 0, sumB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += h[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
    sumB += i * h[i]; const mB = sumB / wB, mF = (sumAll - sumB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; t = i; }
  }
  return t;
}

/**
 * Sayfa kadrajı: bulanıklaştır, Otsu ile eşikle, en büyük açık (4-bağlantılı) bölgeyi al.
 * Dönüş: { found, uniform, box:{x0,y0,x1,y1}, area, coverage, touches:{left,right,top,bottom} }
 * area = bölge piksel oranı, coverage = sınırlayıcı kutunun kare alanına oranı.
 * shortcut: kağıt arka plandan açık varsayılır (koyu kağıt/açık masa desteklenmez), eğik sayfa yalnızca kutu olarak ölçülür.
 */
export function pageFrame(f, o = DEFAULTS) {
  const { width: w, height: h } = f, n = w * h, b = boxBlur(f, o.blurRadius), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[b.data[i]]++;
  const touchesOf = (bx) => {
    const mx = Math.max(1, Math.ceil(o.edgeMargin * w)), my = Math.max(1, Math.ceil(o.edgeMargin * h));
    return { left: bx.x0 < mx, right: bx.x1 >= w - mx, top: bx.y0 < my, bottom: bx.y1 >= h - my };
  };
  if (pct(hist, n, 0.95) - pct(hist, n, 0.05) < o.flatContrast) {
    const bx = fullBox(f); return { found: true, uniform: true, box: bx, area: 1, coverage: 1, touches: touchesOf(bx) };
  }
  const t = otsu(hist, n), seen = new Uint8Array(n), q = new Int32Array(n);
  let best = null;
  for (let s = 0; s < n; s++) {
    if (seen[s] || b.data[s] <= t) continue;
    let head = 0, tail = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; q[tail++] = s; seen[s] = 1;
    while (head < tail) {
      const i = q[head++], x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
        if (j >= 0 && !seen[j] && b.data[j] > t) { seen[j] = 1; q[tail++] = j; }
    }
    if (!best || tail > best.size) best = { size: tail, box: { x0, y0, x1, y1 } };
  }
  if (!best || best.size / n < o.minPageArea) return { found: false, uniform: false, box: null, area: best ? best.size / n : 0, coverage: 0, touches: null };
  const bx = best.box;
  return { found: true, uniform: false, box: bx, area: best.size / n, coverage: (bx.x1 - bx.x0 + 1) * (bx.y1 - bx.y0 + 1) / n, touches: touchesOf(bx) };
}

/** Metin varlığı tahmini (kutu içinde): kenar yoğunluğu ve gri sapma. Dönüş: { present, edgeDensity, contrast } */
export function textPresence(f, box = fullBox(f), o = DEFAULTS) {
  const { data: d, width: w } = f; let n = 0, e = 0, s = 0, s2 = 0;
  for (let y = Math.max(1, box.y0); y <= Math.min(f.height - 2, box.y1); y++)
    for (let x = Math.max(1, box.x0); x <= Math.min(w - 2, box.x1); x++) {
      const i = y * w + x, g = Math.abs(d[i + 1] - d[i - 1]) + Math.abs(d[i + w] - d[i - w]);
      if (g >= o.edgeThr) e++; s += d[i]; s2 += d[i] * d[i]; n++;
    }
  if (!n) return { present: false, edgeDensity: 0, contrast: 0 };
  const m = s / n, contrast = Math.sqrt(Math.max(0, s2 / n - m * m)), edgeDensity = e / n;
  return { present: edgeDensity >= o.textEdgeMin && contrast >= o.contentStd, edgeDensity, contrast };
}

/**
 * Tek kare için tek yönlendirme. Öncelik: ışık > kadraj > mesafe > netlik > hareket > hazır.
 * Dönüş: { code, text, ready, metrics:{ light, page, text, sharpness, motion } } (metrikler her zaman hesaplanır).
 */
export function analyze(frame, prevFrame = null, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const light = brightness(frame, o), page = pageFrame(frame, o), mot = motion(frame, prevFrame);
  const inner = page.found ? shrink(page.box, 2) : fullBox(frame);
  const text = textPresence(frame, inner, o), sharp = sharpness(frame, inner);
  const metrics = { light, page, text, sharpness: sharp, motion: mot };
  const out = (code) => ({ code, text: textFor(code, o), ready: code === 'ready', metrics });

  if (light.p95 < o.darkP95 || light.mean < o.darkMean) return out('dark');
  if (light.overexposed > o.overRatio) return out('bright');
  if (!page.found) return out('no_page');
  const t = page.touches, edges = ['left', 'right', 'top', 'bottom'].filter((k) => t[k]);
  if ((t.left && t.right) || (t.top && t.bottom) || (edges.length && page.coverage >= o.closeCoverage)) return out('too_close');
  if (edges.length) return out('frame_' + [...edges.filter((k) => k === 'left' || k === 'right'), ...edges.filter((k) => k === 'top' || k === 'bottom')].join('_'));
  if (page.coverage < o.minCoverage) return out('too_far');
  if (o.requireText && !text.present) return out('no_text');
  if (text.contrast >= o.contentStd && sharp < o.blurVar) return out('blurry');
  if (mot > o.motionMax) return out('motion');
  return out('ready');
}

/**
 * Seçilen dosya için kalite kontrolü (kadraj bakılmaz). Kare büyükse 160 genişliğe indirilir.
 * Dönüş: { ok, issues: ('dark'|'bright'|'blurry')[], text } -> issues doluysa "Tekrar çekmek ister misiniz?" sorun.
 * shortcut: 160 px örnekte yalnızca belirgin bulanıklık/karanlık yakalanır; ince odak kaymasını yakalamaz.
 */
export function assessPhoto(frame, opts = {}) {
  const o = { ...DEFAULTS, ...opts }, f = frame.width > 160 ? resizeGray(frame, 160, Math.max(1, Math.round(frame.height * 160 / frame.width))) : frame;
  const a = analyze(f, null, o), issues = [];
  if (a.code === 'dark' || a.code === 'bright') issues.push(a.code);
  else if (a.metrics.text.contrast >= o.contentStd && a.metrics.sharpness < o.blurVar) issues.push('blurry');
  return { ok: !issues.length, issues, text: a.metrics.text };
}

/** Yardımcı: RGBA (canvas getImageData) -> gri Uint8Array (Rec.601). */
export function rgbaToGray(rgba, width, height) {
  const g = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data: g, width, height };
}

/** Yardımcı: gri kareyi kutu ortalamasıyla küçültür. */
export function resizeGray({ data, width: w, height: h }, tw, th) {
  const out = new Uint8Array(tw * th);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const x0 = Math.floor(x * w / tw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / tw)), y0 = Math.floor(y * h / th), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / th));
    let s = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) s += data[yy * w + xx];
    out[y * tw + x] = s / ((x1 - x0) * (y1 - y0));
  }
  return { data: out, width: tw, height: th };
}

/**
 * Durumlu yönlendirici: histerezis, duyuru aralığı ve otomatik çekim zamanlayıcısı.
 * const g = createGuide(opts); her örnekte r = g.update(frame, performance.now());
 * r.speak doluysa duyur (en çok her minGapMs'de bir), r.capture true ise çek; çekimden sonra g.reset().
 * r.readyProgress 0..1: hazır durumda otomatik çekime kalan ilerleme.
 */
export function createGuide(opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  let prev, stable, cand, readySince, notReadySince, lastCode, lastAt, captured;
  const reset = () => { prev = stable = cand = readySince = notReadySince = lastCode = null; lastAt = -Infinity; captured = false; };
  reset();
  function update(frame, now) {
    const r = analyze(frame, prev, o); prev = frame;
    if (stable == null) stable = r.code;
    else if (r.code === stable) cand = null;
    else {
      if (!cand || cand.code !== r.code) cand = { code: r.code, since: now };
      if (now - cand.since >= o.stableMs) { stable = cand.code; cand = null; }
    }
    if (r.code === 'ready') { notReadySince = null; readySince ??= now; }
    else { notReadySince ??= now; if (now - notReadySince >= o.stableMs) readySince = null; }
    const held = readySince == null ? 0 : now - readySince, ready = stable === 'ready';
    const capture = o.autoCapture !== false && !captured && ready && held >= o.readyMs;
    if (capture) captured = true;
    const text = textFor(stable, o);
    let speak = null;
    if ((stable !== lastCode || (stable !== 'ready' && now - lastAt >= o.repeatMs)) && now - lastAt >= o.minGapMs) { speak = text; lastCode = stable; lastAt = now; }
    return { code: stable, text, speak, capture, ready, readyProgress: ready ? Math.min(1, held / o.readyMs) : 0, metrics: r.metrics };
  }
  return { update, reset };
}
