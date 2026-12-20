// Ödev ve duyuruları Braille'e gönderme: BRF (Braille yazıcı), Unicode metin (Braille ekran), yazdırılabilir HTML.
// Veli ayarı "autoBraille" parents.settings içinde istemci tarafından tutulur; sunucu yalnızca "yeni olanlar" listesini verir.
import { formatBRF, formatUnicode, layout, translate } from '../../shared/braille-tr.js';

const LABEL = { homework: 'Ödev', announcement: 'Duyuru', event: 'Etkinlik' };
const FORMATS = { brf: 'text/plain; charset=us-ascii', txt: 'text/plain; charset=utf-8', html: 'text/html; charset=utf-8' };
const TR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slug = t => String(t).toLowerCase().replace(/İ/g, 'i').replace(/[çğıöşüâîû]/g, c => TR[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'odev';
const date = d => /^\d{4}-\d\d-\d\d$/.test(d || '') ? d.split('-').reverse().join('.') : d;
// Cevap anahtarı (posts.key) hiçbir zaman buraya girmez: yalnızca başlık, metin ve teslim tarihi.
const plain = p => [`${LABEL[p.kind] || 'Paylaşım'}: ${p.title}`, p.due && `Teslim: ${date(p.due)}`, '', p.body].filter(x => x !== null && x !== undefined && x !== false).join('\n').trim();

function html(p, text) {
  const pages = layout(translate(text).text);
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)} (Braille)</title><style>
body{font:1rem/1.5 system-ui,sans-serif;margin:1rem auto;max-width:48rem;padding:0 1rem;color:#111;background:#fff}
pre{font:1.5rem/1.4 "Segoe UI Symbol","DejaVu Sans","Apple Braille",monospace;white-space:pre;overflow-x:auto;border:1px solid #444;padding:1rem;margin:1rem 0}
@media print{.screen{display:none}pre{border:0;font-size:18pt;page-break-after:always}}
</style></head><body><header class="screen"><h1>${esc(p.title)}</h1><p>Braille metni. Yazdırmak için tarayıcının yazdır komutunu kullanın (Ctrl+P).</p></header>
<main aria-label="Braille metni">${pages.map((pg, i) => `<section aria-label="Sayfa ${i + 1}"><pre lang="und">${esc(pg.join('\n'))}</pre></section>`).join('')}</main>
<section class="screen"><h2>Düz metin</h2><p lang="tr" style="white-space:pre-wrap">${esc(text)}</p></section></body></html>`;
}

export default function ({ app, auth, child, ppost, q, fail, now }) {
  const links = id => Object.fromEntries(Object.keys(FORMATS).map(f => [f, `/api/parent/posts/${id}/braille?format=${f}`]));

  app.get('/api/parent/posts/:id/braille', auth('parent'), (req, res) => {
    const p = ppost(child(req), req.params.id), format = String(req.query.format || 'brf');
    if (!(format in FORMATS)) fail(400, 'Biçim brf, txt ya da html olmalı');
    const text = plain(p);
    res.type(FORMATS[format]);
    res.set('Cache-Control', 'private, no-store');
    if (format !== 'html') res.set('Content-Disposition', `attachment; filename="${slug(p.title)}.${format}"`);
    res.send(format === 'brf' ? formatBRF(text) : format === 'txt' ? formatUnicode(text) : html(p, text));
  });

  // Son girişten beri gelen ödev ve duyurular; istemci dönen "now" değerini bir sonraki "since" olarak saklar.
  app.get('/api/parent/braille/new', auth('parent'), (req, res) => {
    const c = child(req), since = Number(req.query.since) || 0;
    const items = q("SELECT id,kind,title,due,created FROM posts WHERE class_id=? AND kind IN ('homework','announcement') AND created>? ORDER BY created DESC, id DESC LIMIT 50", c.class_id, since);
    res.json({ now: now(), student_id: c.id, items: items.map(p => ({ ...p, links: links(p.id) })) });
  });
}
