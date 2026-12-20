// SMS sağlayıcısı: SMS_PROVIDER=netgsm|twilio|none (HTTP + fetch, SDK yok). Ayarlar her çağrıda okunur.
const env = k => process.env[k] || '';
export const provider = () => {
  const p = env('SMS_PROVIDER').toLowerCase();
  if (p === 'netgsm' && env('NETGSM_USER') && env('NETGSM_PASS') && env('NETGSM_HEADER')) return 'netgsm';
  if (p === 'twilio' && env('TWILIO_SID') && env('TWILIO_TOKEN') && env('TWILIO_FROM')) return 'twilio';
  return 'none';
};
export const demo = () => provider() === 'none' && env('SMS_DEMO') === '1';

export function warnIfDemo() {
  const p = env('SMS_PROVIDER').toLowerCase();
  if (p && p !== 'none' && provider() === 'none') console.warn('[sms] SMS_PROVIDER=' + p + ' için gerekli ayarlar eksik.');
  if (demo()) console.warn('[sms] DEMO MODU: doğrulama kodu SMS yerine ekranda gösteriliyor. Canlıda SMS_PROVIDER ayarlayın, SMS_DEMO=0 yapın.');
  else if (provider() === 'none') console.warn('[sms] SMS sağlayıcısı yok ve SMS_DEMO=1 değil: giriş kodu istenemez.');
}

// phone: 10 hane, 5 ile başlar (index.js normPhone). Hata olursa fırlatır.
export async function send(phone, text) {
  const p = provider();
  if (p === 'netgsm') {
    const r = await fetch('https://api.netgsm.com.tr/sms/send/get/', { method: 'POST', body: new URLSearchParams({
      usercode: env('NETGSM_USER'), password: env('NETGSM_PASS'), gsmno: phone, message: text, msgheader: env('NETGSM_HEADER'), dil: 'TR' }) });
    const out = (await r.text()).trim();
    if (!r.ok || !/^0[0-2]\b/.test(out)) throw new Error('Netgsm hata kodu: ' + out.slice(0, 20)); // 00/01/02 = kabul edildi
  } else if (p === 'twilio') {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env('TWILIO_SID'))}/Messages.json`, { method: 'POST',
      headers: { authorization: 'Basic ' + Buffer.from(env('TWILIO_SID') + ':' + env('TWILIO_TOKEN')).toString('base64') },
      body: new URLSearchParams({ To: '+90' + phone, From: env('TWILIO_FROM'), Body: text }) });
    if (!r.ok) throw new Error('Twilio HTTP ' + r.status);
  } else throw new Error('SMS sağlayıcısı yok');
}
