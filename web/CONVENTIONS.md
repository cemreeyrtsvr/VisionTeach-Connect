# VisionTeach Connect · React istemcisi kuralları

Bu belge `web/` içindeki her sayfayı yazan herkes içindir. Önce okuyun; kural dışına çıkmanız gerekiyorsa nedenini kod yorumuna yazın.

## Komutlar

```bash
cd web
npm install
npm run dev        # http://localhost:5173 — /api ve /uploads → http://localhost:3000 (API_URL ile değişir)
npm run build      # tsc + vite build → web/dist (sunucu bunu otomatik sunar)
npm test           # vitest + Testing Library
npm run lint       # eslint (typescript-eslint, react-hooks, jsx-a11y strict)
```

Sunucuyu ayrı terminalde kökten başlatın: `npm start` (deneme için `SMS_DEMO=1`). API anahtarı olmadan yapay zekâlı akışları denemek için `AI_FAKE=1`: her AI çağrısı sabit örnek veri döner ("Cevap 1", "Soru 2"…; canlıda yok sayılır, `server/features.test.js`).

## Klasör yapısı

```
web/
  public/            manifest, ikonlar, sw.js (kabuk önbelleği), sw-push.js (bildirim; push oturumunun)
  src/
    main.tsx         fontlar, stiller, SW kaydı
    App.tsx          sağlayıcılar: QueryClient → VoiceProvider → RouterProvider (react-aria) → RouteFocus → Session
    api/             client.ts (api(), ApiError), types.ts (TÜM uçların tipleri), queryKeys.ts (qk)
    auth/            session.tsx (useSession, useMe), store.ts (localStorage: tok, child)
    a11y/            VoiceProvider (useAnnounce, useWhisper), speech.ts, useReadAloud, RouteFocus
    hooks/           usePaged (sayfalama)
    lib/             format.ts, files.ts (fileToDataUrl), spell.ts, recognition.ts
    components/      ortak bileşenler (index.ts'ten içe aktarın)
    routes/          paths.ts (PATHS, to()), nav.tsx (menü), guards.tsx, AppRoutes.tsx (lazy rotalar)
    pages/           Home, auth/, setup/, parent/, teacher/, student/
    styles/          tokens.css, base.css, layout.css, components.css
```

İçe aktarma: `@/…` = `web/src`, `@shared/…` = kökteki `shared/` (ör. `@shared/braille-tr.js`).

## Dosya sahipliği

| Alan | Dosyalar | Sahibi |
|---|---|---|
| Temel | `src/{api,auth,a11y,hooks,lib,components,routes,styles}`, `pages/{Home,NotFound,SessionError,Placeholder}.tsx`, `pages/auth/*`, `pages/setup/*`, `public/sw.js`, `public/manifest.webmanifest` | temel oturum |
| Veli sayfaları | `pages/parent/{Today,Homework,Check,Together,Reading,BrailleGame,Messages,Calendar,Child,Document,Settings,More}.tsx` | veli oturumu |
| Öğretmen sayfaları | `pages/teacher/{Class,Posts,PostDetail,Week,Threads,Thread,Summary,Impact}.tsx` | öğretmen oturumu |
| Öğrenci sayfaları | `pages/student/{Homework,Games,Stars,Exit}.tsx` | öğrenci oturumu |
| Bildirim | `public/sw-push.js` | push oturumu |

Kendi sayfanızın yanına yardımcı dosya açabilirsiniz (`pages/parent/check/…` gibi alt klasör). Ortak bir bileşen eksikse önce sayfanızın içinde yazın; temel dosyalarına dokunmanız gerekirse en küçük değişikliği yapıp raporda belirtin.

`BrailleGame` hem `/parent/together/braille` hem `/student/games/braille` rotasında açılır; `useSession().role` ile ayırın. `POST /api/star` iki rol için de çalışır.

## Rotalar

Tüm adresler `routes/paths.ts` içindedir; sayfalarda düz metin adres yazmayın: `<Link to={PATHS.parentMessages}>`, `to(PATHS.parentCheck, { id })`.

| Eski (`#/…`) | Yeni | Sayfa |
|---|---|---|
| giris | `/` | Home (giriş seçimi ya da rol ana sayfası) |
| veli-giris | `/login/parent` | auth/ParentLogin |
| ogretmen-giris | `/login/teacher` | auth/TeacherLogin (Giriş / Kayıt sekmeleri) |
| join/… | `/join/:token` | auth/Join (QR) |
| bagla · mod · pin · tanitim | `/parent/setup/child` · `/mode` · `/pin` · `/intro` | setup/* |
| bugun | `/parent/today` | parent/Today |
| odevler · kontrol/:id | `/parent/homework` · `/parent/homework/:id` | Homework · Check |
| birlikte · okuma · braille | `/parent/together` · `/reading` · `/braille` | Together · Reading · BrailleGame |
| mesajlar | `/parent/messages` | Messages |
| diger · takvim · cocugum · belge · ayarlar | `/parent/more` · `/more/calendar` · `/more/child` · `/more/document` · `/more/settings` | More · Calendar · Child · Document · Settings |
| sinif · paylas · post/:id | `/teacher/class` · `/teacher/posts` · `/teacher/posts/:id` | Class · Posts · PostDetail |
| hafta · tmesajlar · tmesaj/:sid | `/teacher/week` · `/teacher/messages` · `/teacher/messages/:studentId` | Week · Threads · Thread |
| ozet · etki | `/teacher/summary` · `/teacher/impact` | Summary · Impact |
| s-odev · s-oyun · braille · s-yildiz · s-cikis | `/student/homework` · `/student/games` · `/student/games/braille` · `/student/stars` · `/student/exit` | student/* |

Neden İngilizce ve iç içe: alt sayfa, menüdeki üst sekmenin altında durur (`/parent/more/settings` → "Diğer" seçili görünür); ayrı bir SECTION tablosu gerekmez.

**Korumalar:** `RequireRole` oturum yoksa `/`'a, rol yanlışsa o rolün ana sayfasına, velinin kurulumu bitmemişse sıradaki kurulum adımına (`useSession().gate`) yönlendirir. Kurulum sırası: çocuk → mod → PIN → tanıtım. Kurulum sırasında menü gizlidir.

**Bildirim bağlantıları:** `/?open=check|messages|post&id=&student=` adreslerini `pages/Home.tsx` karşılar: çocuğu seçer, ilgili sayfaya gider (docs/api/push.md).

### Yeni sayfa nasıl eklenir

1. `routes/paths.ts`'e adres ekleyin (alt sayfaysa üst sekmenin altına).
2. `pages/<rol>/Ad.tsx` dosyasında `export default function …` yazın.
3. `routes/AppRoutes.tsx`'e `const Ad = lazy(() => import('@/pages/<rol>/Ad'))` ve ilgili `RequireRole` grubuna `<Route>` ekleyin.
4. Menüde görünecekse `routes/nav.tsx`.
5. Sayfa ilk satırda `<PageHeader title="…" />` çizer (veri yüklenmeden önce).

## Sayfa iskeleti

```tsx
export default function ParentCalendar() {
  const q = useQuery({ queryKey: qk.parent.calendar, queryFn: ({ signal }) => api<CalendarItem[]>('/parent/calendar', { signal }) });
  return (
    <>
      <BackLink to={PATHS.parentMore}>Diğer</BackLink>
      <PageHeader title="Takvim" lead="Toplantılar, geziler ve teslim günleri." />
      <AsyncView query={q}>
        {list => list.length
          ? <List>{list.map(e => <ListItem key={e.id} title={e.title} sub={fmtDate(e.due)} />)}</List>
          : <EmptyState icon={<CalendarDays />}>Yaklaşan bir şey yok.</EmptyState>}
      </AsyncView>
    </>
  );
}
```

- Her sayfada **tek** `h1`: `PageHeader`. Başlıklar sırayla iner (h1 → h2 → h3), görünüm için seviye atlamayın.
- Rota değişince odak `h1`'e gider, `document.title` = "Başlık – VisionTeach Connect" olur (otomatik).
- Aynı rotada adım değişiyorsa (SMS kodu, sihirbaz) `<PageHeader focusOnMount …/>` ya da yeni içeriğe `tabIndex={-1}` + `focus()`.

## Veri: API ve react-query

- **Yalnızca** `api<T>(path, { body?, method?, signal? })` kullanın. Token, `X-Student` (seçili çocuk) ve Türkçe hatalar onda. `body` varsa varsayılan POST.
- Hata: `ApiError` (`status`, `message` sunucunun Türkçe metni). Bağlantı yoksa "Bağlantı kurulamadı. İnternetinizi kontrol edin." 401 gelirse oturum kapanır ve giriş ekranına dönülür; sayfanın ayrıca bir şey yapması gerekmez.
- Tipler: `api/types.ts` her ucun girdi ve çıktısını içerir. Uç değişirse önce tipi güncelleyin.
- **Sorgu anahtarları** yalnızca `qk` üzerinden: `qk.parent.posts`, `qk.teacher.post(id)`… Yeni anahtar gerekiyorsa `queryKeys.ts`'e ekleyin.
- Veli verisi seçili çocuğa bağlıdır. Çocuk değişince `me` dışındaki tüm sorgular silinir; anahtara çocuk eklemeyin.
- Yazma işlemleri `useMutation`; başarıda ilgili anahtarı `invalidateQueries` edin. Profil değişikliğinden sonra `await useSession().refresh()`.
- Yeni token alan işlemler (çocuk moduna geçiş, `/student/exit`): `await useSession().login(token)` — önbelleği temizler ve rol ana sayfasına gider.
- Cevap anahtarı (`posts.key`) hiçbir öğrenci ekranında, önbellekte ya da konsolda bulunmaz. Veli tarafında cevap yalnızca `check` uçlarının tek seferlik yanıtından gelir.

### Sayfalama: `usePaged`

```tsx
const p = usePaged<ParentPost>({ key: qk.parent.posts, path: '/parent/posts', limit: 20 });
// sohbet: usePaged<Message>({ key: qk.parent.messages, path: '/parent/messages', limit: 30, reverse: true })
<AsyncView query={p.query}>{() => (
  <>
    {/* sohbette LoadMore listenin ÜSTÜNDE, label="Önceki mesajları göster" */}
    <ol>{p.items.map(x => <li key={x.id} ref={p.focusRef(x.id)}>…</li>)}</ol>
    <LoadMore paged={p} />
  </>
)}</AsyncView>
```

`?limit=N&before=<id>` ile çalışır. "Daha fazla göster"den sonra yeni gelen ilk öğe (sohbette eskilerden en yenisi) odak alır, "N kayıt daha yüklendi." duyurulur. Gönderdikten sonra `invalidateQueries({ queryKey })` ile ilk sayfayı yenileyin.

## Formlar, hatalar, odak

- `<form noValidate onSubmit=…>`: doğrulamayı biz yaparız; tarayıcı balonları ekran okuyucuda tutarsız.
- Alanlar: `TextInput`, `TextArea`, `Select`, `PinInput`, `PhotoInput`, `Checkbox`, `RadioCards`, `Switch`. Hepsinde `label` zorunlu, `hint` `aria-describedby` ile, `error` `aria-invalid` + `aria-errormessage` ile bağlanır. Yer tutucu (placeholder) etiketin yerine geçmez.
- İstemci doğrulaması başarısızsa: alan hatalarını gösterin, **ilk hatalı alana odaklanın**. İkiden fazla hata varsa formun başına `<FormError fields={[{ id, message }]} />` (bağlantılar alana götürür).
- Sunucu hatası: gönder düğmesinin hemen üstünde `<FormError message={m.error?.message} />` (`role="alert"`, anında okunur).
- Gönder düğmesi `<Button type="submit" loading={m.isPending}>`. `disabled` kullanmayın: `loading`/`disabled` `aria-disabled` verir, odak kaybolmaz, çift tıklama engellenir.
- Yapay zekâ çağrısında (birkaç saniye) başlarken `announce('Yapay zekâ inceliyor, birkaç saniye sürebilir…')`.
- Geri alınamaz işlemler (silme, cihaz oturumlarını kapatma): `ConfirmDialog` (`tone="danger"`). `window.confirm` kullanmayın.
- `autoFocus` yasak (lint). Odak yalnızca rota değişiminde, adım değişiminde ve "Daha fazla göster"de taşınır.

## Duyuru, fısıltı, sesli okuma

| İhtiyaç | Kullanın | Davranış |
|---|---|---|
| Durum bildirimi ("Kaydedildi.", "Mesaj gönderildi.") | `const announce = useAnnounce(); announce('Kaydedildi.')` | polite canlı bölge + görsel toast (aria-hidden) + Ayarlar'da açıksa uygulama sesi |
| Yalnızca velinin kulağına (doğru cevap, gizli soru, ipucu) | `const { whisper, repeat } = useWhisper()` | assertive canlı bölge + uygulama sesi. **Ekranda asla görünmez.** "Tekrar dinle" için `repeat()` |
| Bir metni dinletme | `<ReadAloud text={…} />` ya da `useReadAloud(text, { highlight: isEasy })` | Uygulama sesiyle okur; kolay okuma modunda kelime kelime vurgular; ses yoksa canlı bölgeye yazar |
| Konuşarak yazma | `<MicButton onText={setX} mode="text|digits|spell" />` | tr-TR; `digits`: "bir iki üç" → 123 (PIN, SMS); `spell`: "ali bir iki üç" → ALI123 (davet kodu); `secret`: sonuç okunmaz |
| Sesli mesaj kaydı | `<AudioRecorder value onChange />` | data URL (AAC/MP4, yoksa WebM/Opus); en çok 3 dk / 8 MB; etiket sabit "Ses kaydı", `aria-pressed` kayıt durumunu söyler; süre 30 sn'de bir canlı bölgede |
| Sesli mesajı çalma | `<AudioPlayer src={uploadUrl(m.audio)} label="Sesli mesajı dinle" />` | tek düğme Dinle ⇄ Durdur (odak yerinde kalır), süre; çalamazsa "Ses kaydını indir" bağlantısı. Çıplak `<audio controls>` yerine bunu kullanın |
| Tanıma (ölçüm vb.) | `createRecognition()` (`lib/recognition.ts`) | tr-TR; `start()` önce uygulama sesini susturur. Hata metni: `recognitionError(e.error)` |
| Ayarlar: ses denetimi | `testVoice(rate)`, `useTurkishVoice()` (`a11y/speech.ts`) | `testVoice` → `'ok' | 'no-turkish' | 'unsupported'`; `useTurkishVoice()` → `{ supported, turkish: true/false/null, name }` |

**Ses kuralları (a11y/speech.ts, VoiceProvider):**
- *Tek ses:* uygulama sesi açıksa ve metni okuyabildiyse duyuru/fısıltı canlı bölgeye **yazılmaz**; ekran okuyucu + uygulama sesi birlikte açık olan veli aynı metni iki kez duymaz. Uygulama sesi kapalı, Türkçe ses yok ya da hata verdi → canlı bölge.
- *Sıra:* `announce` ve `whisper` birbirini kesmez, sıraya girer ("Kulaklığınızı takın" bitmeden cevap söylenmez). "Dinle", mikrofon, kayıt ve kamera keser.
- *Türkçe ses:* cihazda Türkçe ses yoksa İngilizce sesle okunmaz; metin canlı bölgeye gider. Ayarlar bunu `useTurkishVoice()` ile söyler.
- *Fısıltı:* ekranda ve toast'ta yok; canlı bölgeden 10 sn sonra silinir. Fısıldayan düğmenin **önüne** `HEADPHONES_HINT` (ya da aynı anlamda bir `Callout`) koyun; kulaklık algılanamaz, yalnızca hatırlatılır.
- *Uygulama sesine güvenen veli:* uygulama sesi açıkken sayfa başlığı (rota değişimi), `FormError`, `ErrorNotice`, alan hataları ve 1,5 sn'yi aşan `Loading` da kendiliğinden söylenir (`useSpeakOnChange`); ses kapalıyken yalnızca ekran okuyucu okur. Uygulama sesi başlarken çalan sesli mesaj durur.
- *Mikrofon:* `MicButton`/`AudioRecorder` önce "Dinliyorum…/Kayıt başlıyor…" der, ses bitince mikrofonu açar; kayıt sürerken uygulama sesi konuşmaz.

**Sesli mod / kolay okuma modu:** `useSession().isEasy`. Sesli modda (görme engelli veli) çocuğun göreceği ekrana cevap yazılmaz, yalnızca fısıldanır: `<Callout tone="whisper">Sonuç yalnızca size söylendi. <Button variant="link" onClick={repeat}>Tekrar dinle</Button></Callout>`. Kolay okuma modunda (gören, disleksili veli) sonuç ekranda da gösterilir.

Toast'u doğrudan çağırmayın; `announce` gösterir.

## Bileşenler (`@/components`)

| Bileşen | Örnek | Not |
|---|---|---|
| `PageHeader` | `<PageHeader title="Bugün" lead="…" eyebrow="Adım 2 / 4" />` | tek h1, başlık ve odak |
| `BackLink` | `<BackLink to={PATHS.parentMore}>Diğer</BackLink>` | alt sayfalarda başlığın üstünde |
| `Card` | `<Card title="Günün özeti" icon={<Volume2 />} tone="info">…</Card>` | tone: plain/info/success/alert; başlık varsa bölge onunla adlanır |
| `List`, `ListItem` | `<ListItem to={…} icon={<Book />} title="…" sub="…" end={<Pill>…</Pill>} />` | `to` verilirse tüm satır bağlantı |
| `Stat`, `StatGrid`, `Meter` | `<Stat value="3/5" label="Teslim edilen ödev" meter={{ value: 3, max: 5 }} />` | Meter aria-hidden; sayı metinde olmalı |
| `EmptyState` | `<EmptyState icon={<Book />}>Henüz ödev yok.</EmptyState>` | |
| `Table` | `<Table label="Ödev durumu"><thead>…</thead><tbody>…</tbody></Table>` | `role=region`, klavyeyle kaydırılır; `th scope` kullanın |
| `Callout` | `<Callout tone="warn">Kulaklığı takın.</Callout>` | tone: warn/info/success/danger/whisper; sonradan çıkan mesajda `role="status"` |
| `Pill`, `Meta` | `<Meta><Pill tone="ok">Teslim edildi</Pill></Meta>` | renk tek başına anlam taşımaz |
| `Button`, `ButtonLink` | `<Button variant="secondary" icon={<Mic aria-hidden="true" />} loading>…</Button>` | variant: primary/secondary/ghost/danger/link; size="lg"; block. Gezinme için `ButtonLink to` |
| `TextInput`, `TextArea`, `Select` | `<TextInput id="x" label="E-posta" hint="…" error={err} addon={<MicButton …/>} />` | `Field` render-prop ile özel kontrol de bağlanabilir |
| `Checkbox`, `RadioCards`, `Switch` | `<RadioCards label="Mod" value={m} onChange={setM} options={[…]} />` | react-aria; büyük dokunma alanı |
| `PinInput` | `<PinInput value={pin} onChange={setPin} autoComplete="new-password" />` | tek alan + PIN söyle |
| `PhotoInput` | `<PhotoInput label="Ödevin fotoğrafı" capture="environment" onChange={setFile} />` | foto → 1568px JPEG 0.85, PDF olduğu gibi (≤15 MB). **Kamera yönlendirmesi kendiliğinden gelir:** veli oturumunda (`settings.cameraGuide !== false`, kamera varsa) "Kamerayla çek" düğmesi canlı kamera + sesli/aria-live yönlendirme + otomatik çekim açar (`CameraGuide`, lazy); seçilen karanlık/bulanık foto için "Tekrar çekmek ister misiniz?" sorulur. Öğrenci/öğretmende ya da `guide={false}` ile kapalı; kamera yoksa yalnızca dosya seçimi. `renderExtra={({ setFile }) => …}` başka eklentiler içindir |
| `ConfirmDialog` | `<ConfirmDialog isOpen onOpenChange title="Silinsin mi?" tone="danger" onConfirm={…} />` | odak tuzağı, Esc, odak geri döner |
| `AsyncView`, `Loading`, `ErrorNotice` | `<AsyncView query={q}>{data => …}</AsyncView>` | yükleniyor / hata + Tekrar dene |
| `LoadMore` | `<LoadMore paged={p} label="Önceki mesajları göster" />` | |
| `FormError` | `<FormError message={m.error?.message} />` | role=alert |
| `ReadAloud` | `<ReadAloud text={post.body} className="pre" />` | "Dinle" düğmesiyle |
| `MicButton`, `AudioRecorder` | yukarıda | desteklenmeyen tarayıcıda görünmez |

İkonlar: `lucide-react`, her zaman `aria-hidden="true"` (anlam metinde). Yüklenen dosya adresi: `uploadUrl(file)`, tarih: `fmtDate`, `fmtTime` (`lib/format.ts`).

## Stil

- Düz CSS, `styles/` altında; token'lar `tokens.css`. Renk, boşluk, yarıçap için **yalnızca token** (`var(--primary)`, `var(--r)`…). Sabit renk yazmayın; koyu tema, kolay okuma arka planları ve yüksek kontrast token'ları değiştirerek çalışır.
- Sayfaya özel stil gerekiyorsa sayfanın yanında `Ad.module.css` (CSS Modules) kullanın; Tailwind yok.
- Kolay okuma modu `<body data-mode="easy" data-font data-size data-bg>` ile gelir (SessionProvider uygular). Yazı boyutu `rem` üzerinden ölçeklenir: boyutları `rem`/`em` verin.
- Dokunma hedefi en az 48px (`--target`), birincil eylem 60px (`size="lg"`). Odak halkası: `--focus-ring`; asla `outline: none` yapmayın.
- `prefers-reduced-motion`, `prefers-contrast`, `forced-colors` ve koyu tema genel stillerde ele alındı; yeni bileşende `data-focus-visible`/`:focus-visible` ve `forced-colors` kenarlığı ekleyin.
- Breakpoint: ≤1023px üst çubuk + alt menü, ≥1024px tam boy yan menü (logo → menü → hesap/çocuk seçici). Mobil önce yazın; tablo dışında yatay kaydırma olmamalı (320px genişlikte deneyin).

## Görsel dil

Sakin, sıcak, kurumsal. Krem zemin üstünde hafif gölgeli kartlar; tek marka rengi (lacivert-mavi `--primary`), dekor için güneş sarısı `--accent` (asla metin rengi değil).

- **Yüzeyler:** `--bg` (sayfa) → `--surface` (kart) → `--surface-2` (gömülü: tablo başı, sohbet penceresi, sekme rayı) → `--surface-3` (yan menü, satır üzeri). Kenarlık `--border`, belirgin kenarlık `--border-strong`. Gölge: `--shadow-sm` (düğme), `--shadow` (kart), `--shadow-lg` (üzerine gelinen kutu, açılış). Koyu temada gölgeler kısılır.
- **Ritim:** 4/8 px, `--s1`…`--s8` (rem; yazı boyutuyla büyür). Kart iç boşluğu mobilde `--s4`, ≥768px `--s5`; bölümler arası `--s5`–`--s6`.
- **Tipografi:** gövde Atkinson Hyperlegible, başlıklar ve büyük sayılar Lexend (`--font-head`; kolay okuma modunda okurun seçtiği yazı tipi). h1 ≈2.25rem, h2 ≈1.4rem, h3 1.12rem. Paragraf en fazla `--measure` (70ch). İtalik, iki yana yaslı metin, büyük harfli uzun metin yok (yalnızca kısa `eyebrow`).
- **Sayfa başlığı:** `PageHeader` renkli bir başlık bandıdır (`--hero` geçişi + braille hücresi deseni, dekor). Birincil eylem varsa `actions` ile sağa koyun.
- **Düzen:** içerik en fazla `--content-max` (78rem), form alanı en fazla `--form-max` (40rem). İki sütun için:
  - `<div className="dash"><div>ana</div><div>yan</div></div>`: pano (≥1200px ana + 19–24rem yan sütun; `dash side-first` dar sütunu sola alır). Yan sütundaki 4 `Stat` 2×2 dizilir.
  - `<div className="split">form, liste</div>`: form solda (≤40rem), liste ya da yardım sağda.
  - **Sütunlar yalnızca DOM’da komşu blokları gruplar**; okuma sırası değişmez. Yan sütuna, sırada ana sütundan sonra gelmeyen bir blok koymayın.
  - Tek akışlı sayfalar (sohbet, sihirbaz, ayarlar, tek form) `narrow` (44rem, ortalı); giriş ve kurulum `auth` (32rem).
- **Bileşen dili:** `Stat` sol kenarında renkli şerit ve Lexend sayı; bağlantılı `Stat`, `ListItem` ve `choice` üzerine gelince 2px kalkar. `EmptyState` halkalı ikon diskiyle gelir; metni kısa ve eylem söyler. Durum rozetinde metin + ikon: `<Pill tone="ok"><CircleCheck aria-hidden="true" />Teslim edildi</Pill>`. Sohbet: `--surface-2` pencere; sizin mesajınız sağda dolu `--primary` balon, karşı taraf solda `--surface` balon.
- **Hareket:** yalnızca 150ms renk/gölge değişimi ve 2px kalkma; `prefers-reduced-motion` hepsini kapatır.
- **Yeni ekran kontrol listesi:** 1440, 1024, 768, 390 genişlikte; açık, koyu, kolay okuma (`data-bg=cream` ve `dark`), `prefers-contrast: more` ve `forced-colors` görünümünde bakın; axe-core 0 ihlal. Yeni dekor (`::before/::after`, arka plan deseni) `forced-colors` içinde gizlenir ya da sistem rengine döner.

## Metin tonu

- Kısa, açık, doğru Türkçe. Cümle başına tek bilgi. Sizli hitap (veli, öğretmen), senli hitap (öğrenci).
- Düğmeler eylem söyler: "Kaydet", "Kod gönder", "Ödevi kontrol et". "Tamam", "Gönder" gibi belirsizlerden kaçının.
- Hata: ne oldu + ne yapmalı. "Kod 6 rakam olmalı." "Bağlantı kurulamadı. İnternetinizi kontrol edin."
- Duyuru noktayla biter: "Kaydedildi." Emoji yalnızca öğrenci ekranında ve `aria-hidden` ile.
- Ekran okuyucu metni ekrandakiyle aynı anlamda olmalı; "buraya tıklayın" yok.

## Test

- Bileşen ve sayfa testleri dosyanın yanında: `Ad.test.tsx`. `src/test/utils.tsx`: `renderApp(<AppRoutes />, { route })` tüm sağlayıcılarla çizer; `mockApi({ 'GET /api/me': {...}, 'POST /api/x': (body, url) => [409, { error: '…' }] })` fetch'i taklit eder.
- Rolle sorgulayın (`getByRole('button', { name })`, `getByLabelText`); sınıf adıyla değil. En az: mutlu yol, sunucu hatası, odak/duyuru davranışı.
- Teslimden önce: `npm run lint && npm test && npm run build` (web) ve kökte `npm test`.
