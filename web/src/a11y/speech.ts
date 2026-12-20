// Free browser voice (Web Speech API). Screen readers stay the primary voice; the app voice is used when the
// parent turns it on in Settings (tts) or presses an explicit "Dinle" button (force).
//
// Browser quirks handled here (see speech.test.ts):
// - Voice: only u.lang = 'tr-TR' makes desktop Chrome read Turkish with an English voice, so a Turkish voice is
//   picked explicitly. getVoices() is often empty until 'voiceschanged'. When the voice list is known and has no
//   Turkish voice, speak() returns null and callers fall back to the live region (screen reader / text).
// - Chrome cuts or never ends utterances longer than ~15 s: text is spoken in short chunks, one after another.
//   Word boundaries (onboundary) are shifted by the chunk's offset; browsers without boundaries just get no highlight.
// - speak() right after cancel() is sometimes dropped (Chrome, Safari): when something was playing we wait a moment.
// - Safari may not fire onend after cancel(), Chrome sometimes loses onend: we end superseded speech ourselves and a
//   watchdog ends a chunk the engine has silently dropped. Callers' "playing" state can never stay stuck.
// - Chrome sometimes gets stuck: speak() is accepted, speaking stays true, but nothing plays and onstart never comes
//   (often after the tab sat idle). Once the browser has shown it fires onstart, a chunk that has not started within
//   STUCK_MS is cancelled and tried once more; if it still does not start, the speech ends with 'error' so callers
//   can fall back. A paused engine is resumed before speaking.
// - iOS: the first utterance must start inside a user gesture; unlockSpeech() speaks a silent one on the first touch.
import { useEffect, useSyncExternalStore } from 'react';

export type SpeechPrefs = { tts: boolean; rate: number };
export const speechPrefs: SpeechPrefs = { tts: false, rate: 1 };

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

// ---------- voices ----------
let listenedOn: SpeechSynthesis | null = null;
const voiceSubs = new Set<() => void>();
const isTr = (v: SpeechSynthesisVoice) => /^tr([-_]|$)/i.test(v.lang);
const score = (v: SpeechSynthesisVoice) =>
  (/natural|neural|enhanced|premium|yüksek/i.test(v.name) ? 4 : 0) + (v.localService ? 2 : 0) + (v.default ? 1 : 0);

function loadVoices(): SpeechSynthesisVoice[] {
  if (!canSpeak()) return [];
  const s = window.speechSynthesis;
  if (listenedOn !== s) { listenedOn = s; s.addEventListener?.('voiceschanged', () => voiceSubs.forEach(f => f())); }
  return s.getVoices() ?? [];
}

/** The best Turkish voice: natural/enhanced first, then on-device (works offline, no Chrome 15 s cut), then default. */
export function turkishVoice(): SpeechSynthesisVoice | null {
  return loadVoices().filter(isTr).sort((a, b) => score(b) - score(a))[0] ?? null;
}
/** true / false once the browser has listed its voices; null while unknown (list empty, may still load). */
export function hasTurkishVoice(): boolean | null {
  if (!canSpeak()) return false;
  return loadVoices().length ? !!turkishVoice() : null;
}
const subscribeVoices = (f: () => void) => { loadVoices(); voiceSubs.add(f); return () => { voiceSubs.delete(f); }; };
/** For Settings: { supported, turkish: true|false|null (unknown yet), name } — re-renders when voices load. */
export function useTurkishVoice() {
  const turkish = useSyncExternalStore(subscribeVoices, hasTurkishVoice, () => null);
  return { supported: canSpeak(), turkish, name: turkish ? turkishVoice()?.name ?? '' : '' };
}

// ---------- chunking ----------
const MAX_CHUNK = 140; // ~10 s of Turkish at rate 1; stays under Chrome's ~15 s limit at rate 0.7
/** Splits text into sentence-sized chunks (≤ MAX_CHUNK where possible) with their offset in the original text. */
export function chunkText(text: string, max = MAX_CHUNK): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  // Sentence ends: . ! ? … followed by a space (not 10.30 or 3.5), or a line break. Colons stay ("Doğru cevap: 12").
  const re = /[^]+?(?:[.!?…]+(?=\s|$)|\n|$)/g;
  for (let m; (m = re.exec(text));) {
    let s = m[0], at = m.index;
    while (s.length > max) {
      // Cut at the last comma, then the last space, before max; a single huge word is cut hard.
      let cut = s.lastIndexOf(',', max);
      if (cut < max / 3) cut = s.lastIndexOf(' ', max);
      if (cut < 1) cut = max - 1;
      out.push({ text: s.slice(0, cut + 1), start: at });
      at += cut + 1; s = s.slice(cut + 1);
    }
    out.push({ text: s, start: at });
  }
  return out.filter(c => /\S/.test(c.text));
}

// ---------- speaking ----------
export type SpeechEnd = 'done' | 'stopped' | 'error';
export type SpeakOptions = {
  /** Speak even when the app voice is off in Settings (explicit "Dinle" button). */
  force?: boolean;
  /** Overrides speechPrefs.rate ("Sesi dene" in Settings). */
  rate?: number;
  /** Char index (in the whole text) of the word being spoken. Never called where the browser has no boundaries. */
  onWord?: (charIndex: number) => void;
  /** Wait for the current speech instead of replacing it. */
  queue?: boolean;
  /** Called exactly once: finished, stopped/superseded, or failed. */
  onEnd?: (why: SpeechEnd) => void;
};
export type SpeechHandle = { stop(): void; readonly active: boolean };

const RESTART_MS = 120; // gap after cancel() so the next speak() is not swallowed
const WATCH_MS = 700;
const STUCK_MS = 4000; // no onstart this long after speak() → the engine is stuck
let startEvents = false; // this browser fires onstart (seen at least once), so a missing onstart means "stuck"
type Job = { id: number; text: string; o: SpeakOptions; ended: boolean };
let gen = 0;
// current.u keeps a live reference to the playing utterance, or Chrome may GC it and drop its events.
let current: (Job & { u?: SpeechSynthesisUtterance }) | null = null;
let waiting: Job[] = []; // queued speech (announce/whisper), started one by one after current ends
let startTimer = 0;
let watch = 0;

const end = (j: Job, why: SpeechEnd) => { if (!j.ended) { j.ended = true; j.o.onEnd?.(why); } };

function finish(why: SpeechEnd) {
  const c = current;
  current = null;
  clearTimeout(startTimer);
  clearInterval(watch);
  if (c) end(c, why);
  // A natural end lets the queue go on; a stop/replace already emptied it.
  const next = waiting.shift();
  if (next) start(next, false);
}

function dropQueue() {
  const q = waiting;
  waiting = [];
  q.forEach(j => end(j, 'stopped'));
}

function start(job: Job, busy: boolean) {
  const synth = window.speechSynthesis;
  current = job;
  const { id, o } = job;
  const chunks = chunkText(job.text);
  const voice = turkishVoice();
  const rate = Math.min(2, Math.max(0.5, o.rate ?? speechPrefs.rate ?? 1));

  const say = (i: number, retried = false) => {
    if (current?.id !== id) return;
    const c = chunks[i];
    if (!c) { finish('done'); return; }
    const u = new SpeechSynthesisUtterance(c.text);
    u.lang = voice?.lang.replace('_', '-') ?? 'tr-TR';
    if (voice) u.voice = voice;
    u.rate = rate;
    let next = false;
    let begun = false;
    u.onstart = () => { begun = true; startEvents = true; };
    const go = () => { if (!next && current?.id === id) { next = true; clearInterval(watch); say(i + 1); } };
    u.onend = go;
    u.onerror = e => {
      if (current?.id !== id || next) return;
      // 'interrupted'/'canceled' come from our own cancel(); anything else is a real failure.
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      finish(i === 0 ? 'error' : 'done');
    };
    u.onboundary = e => {
      begun = true;
      if (o.onWord && current?.id === id && (e.name ?? 'word') === 'word') o.onWord(c.start + e.charIndex);
    };
    current.u = u;
    if (synth.paused) synth.resume();
    synth.speak(u);
    // Watchdog: the engine is idle twice in a row but this chunk never ended → move on.
    // Stuck engine (never started): cancel and try this chunk once more, then give up with 'error'.
    let idle = 0;
    let waited = 0;
    clearInterval(watch);
    watch = window.setInterval(() => {
      if (current?.id !== id) { clearInterval(watch); return; }
      waited += WATCH_MS;
      if (startEvents && !begun && waited >= STUCK_MS) {
        next = true;
        clearInterval(watch);
        synth.cancel();
        if (retried) finish(i === 0 ? 'error' : 'done');
        else startTimer = window.setTimeout(() => say(i, true), RESTART_MS);
        return;
      }
      idle = synth.speaking || synth.pending ? 0 : idle + 1;
      if (idle >= 2) go();
    }, WATCH_MS);
  };
  if (busy) startTimer = window.setTimeout(() => say(0), RESTART_MS);
  else say(0);
}

/**
 * Speaks text in Turkish. Returns a handle, or null when speech is off (tts setting, unless force), unsupported,
 * or this device has no Turkish voice — then show/announce the text instead.
 * Default: replaces whatever the app voice was saying (and drops the queue). queue: waits for the current speech
 * (announce/whisper use it, so a whisper never cuts "Kulaklığınızı takın" and an announcement never cuts a whisper).
 */
export function speak(text: string, opts: SpeakOptions | boolean = {}): SpeechHandle | null {
  const o: SpeakOptions = typeof opts === 'boolean' ? { force: opts } : opts;
  if (!canSpeak() || !(o.force || speechPrefs.tts) || !text.trim()) return null;
  if (hasTurkishVoice() === false) return null;
  const job: Job = { id: ++gen, text, o, ended: false };
  const handle: SpeechHandle = {
    stop: () => {
      if (current?.id === job.id) stopSpeaking();
      else if (waiting.includes(job)) { waiting = waiting.filter(j => j !== job); end(job, 'stopped'); }
    },
    get active() { return !job.ended; },
  };
  // Only announce/whisper wait for each other; they still cut a long "Dinle" reading (the user moved on).
  if (o.queue && current?.o.queue) { waiting.push(job); return handle; }
  const synth = window.speechSynthesis;
  const busy = !!current || synth.speaking || synth.pending;
  dropQueue();
  if (current) { const c = current; current = null; clearTimeout(startTimer); clearInterval(watch); end(c, 'stopped'); }
  if (busy) synth.cancel();
  document.querySelectorAll('audio').forEach(a => a.pause()); // one sound at a time: a playing voice message stops
  start(job, busy);
  return handle;
}

/** Stops the app voice and its queue; running speech gets onEnd('stopped') even where the browser fires no onend. */
export function stopSpeaking() {
  if (!canSpeak()) return;
  dropQueue();
  finish('stopped');
  window.speechSynthesis.cancel();
}
export const isSpeaking = () => !!current;

/**
 * App voice only (tts on, no screen reader): says the text when it appears or changes, after delayMs.
 * Errors (role=alert), field errors, slow loads and page titles reach a screen reader by themselves; this lets
 * a parent who relies on the app voice hear them too. Does nothing when tts is off.
 */
export function useSpeakOnChange(text: string | null | undefined, delayMs = 0) {
  useEffect(() => {
    if (!text) return;
    const t = window.setTimeout(() => speak(text, { queue: true }), delayMs);
    return () => clearTimeout(t);
  }, [text, delayMs]);
}

/** iOS/Safari: speech must first start inside a user gesture. Speaks a silent utterance on the first touch/key. */
export function unlockSpeech() {
  if (!canSpeak()) return () => {};
  const evs = ['touchend', 'click', 'keydown'] as const; // user-activation events (pointerdown is not, for touch)
  const once = () => {
    evs.forEach(e => document.removeEventListener(e, once, true));
    loadVoices();
    if (current) return; // something is already speaking: unlocked
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    u.onstart = () => { startEvents = true; };
    window.speechSynthesis.speak(u);
  };
  evs.forEach(e => document.addEventListener(e, once, true));
  return () => evs.forEach(e => document.removeEventListener(e, once, true));
}

export const TEST_SENTENCE = 'Merhaba. Uygulama sesi bu hızda konuşur.';
/**
 * "Sesi dene" in Settings: speaks a sample at the given rate. Returns what happened so the page can say it:
 * 'ok', 'no-turkish' (device has no Turkish voice), 'unsupported' (no speech in this browser).
 */
export function testVoice(rate = speechPrefs.rate, onEnd?: (why: SpeechEnd) => void): 'ok' | 'no-turkish' | 'unsupported' {
  if (!canSpeak()) return 'unsupported';
  if (hasTurkishVoice() === false) return 'no-turkish';
  return speak(TEST_SENTENCE, { force: true, rate, onEnd }) ? 'ok' : 'unsupported';
}
