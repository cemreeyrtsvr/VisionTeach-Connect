// Mode, voice, look & feel, camera guidance and automatic Braille — one form, one save.
// PUT /api/parent/profile replaces the whole `settings` object, so the save always merges into the latest me.parent.settings.
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Camera, Eye, Headphones, Volume2 } from 'lucide-react';
import { api } from '@/api/client';
import type { Ok, ParentMode, ParentSettingsX } from '@/api/types';
import { DEFAULT_SETTINGS, useMe, useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { testVoice, useTurkishVoice } from '@/a11y/speech';
import { Button, Callout, Card, FormError, RadioCards, Select, Switch } from '@/components';

const RATES = [['0.8', 'Yavaş'], ['1', 'Normal'], ['1.3', 'Hızlı'], ['1.6', 'Çok hızlı']];
const FONTS = [['atkinson', 'Atkinson Hyperlegible'], ['lexend', 'Lexend'], ['verdana', 'Verdana']];
const SIZES = [['m', 'Normal'], ['l', 'Büyük'], ['xl', 'Çok büyük']];
const BGS = [['cream', 'Krem'], ['blue', 'Açık mavi'], ['yellow', 'Açık sarı'], ['dark', 'Koyu']];
const NO_SPEECH = 'Bu tarayıcı sesli okumayı desteklemiyor. Metinleri ekran okuyucunuz okur.';
const NO_TURKISH = 'Bu cihazda Türkçe ses yok, uygulama sesi konuşamaz. Metinleri ekran okuyucunuz okur. Cihaz ayarlarından Türkçe konuşma sesi ekleyebilirsiniz.';
const opts = (l: string[][]) => l.map(([value, label]) => ({ value: value!, label: label! }));

export function UseForm() {
  const me = useMe('parent');
  const { settings, refresh } = useSession();
  const announce = useAnnounce();
  const raw = me.parent.settings as Partial<ParentSettingsX>;
  const [mode, setMode] = useState<ParentMode>(me.parent.mode ?? 'voice');
  const [tts, setTts] = useState(!!settings.tts);
  const [rate, setRate] = useState(RATES.some(r => r[0] === String(settings.rate)) ? String(settings.rate) : String(DEFAULT_SETTINGS.rate));
  const [font, setFont] = useState<string>(settings.font);
  const [size, setSize] = useState<string>(settings.size);
  const [bg, setBg] = useState<string>(settings.bg);
  const [autoBraille, setAutoBraille] = useState(!!raw.autoBraille);
  const [cameraGuide, setCameraGuide] = useState(raw.cameraGuide !== false);
  const [autoCapture, setAutoCapture] = useState(raw.autoCapture !== false);
  const voice = useTurkishVoice();
  // Says the sample at the chosen (not yet saved) speed; explains when this device cannot.
  const tryVoice = () => {
    const r = testVoice(Number(rate));
    if (r !== 'ok') announce(r === 'no-turkish' ? NO_TURKISH : NO_SPEECH);
  };

  const save = useMutation({
    mutationFn: () => api<Ok>('/parent/profile', {
      method: 'PUT',
      body: { mode, settings: { ...raw, tts, rate: Number(rate), font, size, bg, autoBraille, cameraGuide, autoCapture } },
    }),
    onSuccess: async () => { await refresh(); announce('Ayarlar kaydedildi.'); },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <form onSubmit={submit} noValidate>
      <Card title="Kullanım" icon={<Headphones />}>
        <RadioCards label="Mod" value={mode} onChange={v => setMode(v as ParentMode)} options={[
          { value: 'voice', label: 'Sesli mod', description: 'Ekran okuyucuyla ve sesle, görme engelli veliler için.' },
          { value: 'easy', label: 'Kolay okuma modu', description: 'Rahat yazı tipi, sade metin ve renk ayarı.' },
        ]} />
        <Switch isSelected={tts} onChange={setTts} label="Uygulama kendi sesiyle de okusun" description="Ekran okuyucu kullanmıyorsanız açın." />
        <Select label="Okuma hızı" name="rate" value={rate} onChange={e => setRate(e.currentTarget.value)} options={opts(RATES)} />
        <div className="actions tight">
          <Button variant="secondary" icon={<Volume2 aria-hidden="true" />} onClick={tryVoice}>Sesi dene</Button>
        </div>
        {!voice.supported ? <Callout tone="warn">{NO_SPEECH}</Callout>
          : voice.turkish === false ? <Callout tone="warn">{NO_TURKISH}</Callout>
            : voice.turkish && <p className="small muted">Kullanılan ses: {voice.name}</p>}
      </Card>
      {mode === 'easy' && (
        <Card title="Görünüm" icon={<Eye />}>
          <Select label="Yazı tipi" name="font" value={font} onChange={e => setFont(e.currentTarget.value)} options={opts(FONTS)} />
          <Select label="Yazı boyutu" name="size" value={size} onChange={e => setSize(e.currentTarget.value)} options={opts(SIZES)} />
          <Select label="Arka plan" name="bg" value={bg} onChange={e => setBg(e.currentTarget.value)} options={opts(BGS)} hint="Dinle düğmesi kelimeleri okurken vurgular." />
        </Card>
      )}
      <Card title="Fotoğraf ve Braille" icon={<Camera />}>
        <Switch isSelected={cameraGuide} onChange={setCameraGuide} label="Kamera yönlendirme" description="Fotoğraf çekerken sesli ve yazılı yönlendirme verir. Görüntü cihazınızdan çıkmaz." />
        <Switch isSelected={autoCapture && cameraGuide} onChange={setAutoCapture} isDisabled={!cameraGuide} label="Otomatik çekim" description="Kadraj uygun olunca fotoğrafı kendisi çeker." />
        <Switch isSelected={autoBraille} onChange={setAutoBraille} label="Yeni ödevleri otomatik Braille'e hazırla" description="Yeni ödev gelince Braille dosyası hazırlanır ve Bugün sayfasında listelenir." />
      </Card>
      <FormError message={save.error?.message} />
      <Button type="submit" size="lg" block loading={save.isPending}>Kaydet</Button>
    </form>
  );
}
