import { gradeDictation } from './dictationGrading';
import { mandarinPhrases, type SpeechPhrase } from './mandarinPhrasing';
import { recordingFor } from './recordingCatalog';

export const LESSON_VOICES = [
  { id: 'xiaoxiao', label: 'Xiaoxiao · Nữ' },
  { id: 'yunxi', label: 'Yunxi · Nam' },
] as const;
export type LessonVoice = (typeof LESSON_VOICES)[number]['id'];
const PACK_KEY = 'hanu_lesson_voice_v1';
const RATE_KEY = 'hanu_voice_speed_v1';
const STROKE_KEY = 'hanu_stroke_speed_ms_v1';
const VOICE_KEY = 'hanu_tts_voice_v1';

function readSetting(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

let pack: LessonVoice = readSetting(PACK_KEY) === 'yunxi' ? 'yunxi' : 'xiaoxiao';
export function getLessonVoice(): LessonVoice { return pack; }
export function setLessonVoice(value: LessonVoice): void {
  pack = value;
  try { localStorage.setItem(PACK_KEY, value); } catch { /* session only */ }
  setPreferredChineseVoice(null);
}

// Only match an exact built-in phrase. A teacher's edited sentence must never play old audio.
export function lessonRecording(text: string, voice: LessonVoice = pack, reading?: string): string | null {
  return recordingFor(text, voice, reading);
}

function readSpeechRate() {
  const rate = Number(readSetting(RATE_KEY));
  return rate >= 0.5 && rate <= 1.5 ? rate : 1;
}

function readStrokeSpeed() {
  const ms = Number(readSetting(STROKE_KEY));
  return Number.isInteger(ms) && ms >= 300 && ms <= 1200 ? ms : 660;
}

let preferredSpeechRate = readSpeechRate();
let preferredStrokeSpeedMs = readStrokeSpeed();
let isCurrentlySpeakingState = false;
let stopActiveAudio: (() => void) | null = null;
const settingsListeners = new Set<() => void>();
const speakingListeners = new Set<(speaking: boolean) => void>();
let sharedAudioCtx: AudioContext | null = null;

function notifySpeakingState(nextState: boolean): void {
  if (isCurrentlySpeakingState === nextState) return;
  isCurrentlySpeakingState = nextState;
  speakingListeners.forEach((fn) => fn(isCurrentlySpeakingState));
}

export function getIsSpeaking(): boolean {
  return isCurrentlySpeakingState;
}

export function subscribeSpeakingState(
  listener: (speaking: boolean) => void
): () => void {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

function isMandarin(voice: SpeechSynthesisVoice): boolean {
  // Avoid regional variants that are not Mandarin, even if the OS labels them "zh".
  return /^(?:zh|cmn)(?:[-_](?:cmn|#?Hans|#?Hant|CN|SG|TW|MY|[0-9]{3}))*$/i.test(voice.lang) &&
    !/cantonese|[粤粵][语語]|廣東話|广东话|sin[- ]?ji\b|hokkien|閩南|闽南/i.test(voice.name);
}

function mandarinPriority(voice: SpeechSynthesisVoice): number {
  const tag = voice.lang.replaceAll('_', '-').replace('#', '');
  const mainland = /-CN\b/i.test(tag) || (/-Hans\b/i.test(tag) && !/-(SG|MY|TW)\b/i.test(tag));
  const quality = /natural|neural|premium|enhanced|自然|神经|神經/i.test(voice.name) ? 4 : 0;
  const familiar = /xiaoxiao|yunxi|xiaoyi|yunjian|ting[- ]?ting|google 普通话/i.test(voice.name) ? 2 : 0;
  // Respect the selected pack's timbre for otherwise equivalent device voices.
  const matching = guessVoiceGender(voice.name) === (pack === 'yunxi' ? 'male' : 'female');
  return (mainland ? 16 : 0) + quality * 2 + familiar + (matching ? 3 : 0);
}

export function selectBestChineseVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!Array.isArray(voices)) return null;
  const available = voices.filter(isMandarin);
  const chosen = getPreferredChineseVoiceName();
  const explicit = available.find(v => v.name === chosen);
  if (explicit) return explicit;
  return available.sort((a, b) => mandarinPriority(b) - mandarinPriority(a))[0] ?? null;
}

/* ---------------------------- voice preference ---------------------------- */
let preferredVoiceName: string | null | undefined;

export function getPreferredChineseVoiceName(): string | null {
  if (preferredVoiceName !== undefined) return preferredVoiceName;
  try {
    preferredVoiceName = typeof localStorage !== 'undefined' ? localStorage.getItem(VOICE_KEY) : null;
  } catch {
    preferredVoiceName = null;
  }
  return preferredVoiceName;
}

export function setPreferredChineseVoice(name: string | null): void {
  preferredVoiceName = name;
  try {
    if (name) localStorage.setItem(VOICE_KEY, name);
    else localStorage.removeItem(VOICE_KEY);
  } catch {
    // ignore
  }
  settingsListeners.forEach((fn) => fn());
}

export type VoiceGender = 'female' | 'male' | 'unknown';

const FEMALE_HINTS = ['xiaoxiao', 'xiaoyi', 'xiaohan', 'xiaomo', 'xiaorui', 'xiaoshuang', 'xiaoxuan', 'xiaoyan', 'huihui', 'yaoyao', 'tingting', 'ting-ting', 'meijia', 'sin-ji', 'lili', 'female', '女', 'google 普通话', 'google 國語', 'google 粤語'];
const MALE_HINTS = ['yunxi', 'yunyang', 'yunjian', 'yunye', 'yunfeng', 'yunhao', 'kangkang', 'liang', 'male', '男'];

export function guessVoiceGender(name: string): VoiceGender {
  const n = (name || '').toLowerCase();
  if (FEMALE_HINTS.some((h) => n.includes(h))) return 'female';
  if (MALE_HINTS.some((h) => n.includes(h))) return 'male';
  return 'unknown';
}

export interface ChineseVoiceOption {
  name: string;
  lang: string;
  gender: VoiceGender;
  local: boolean;
}

function readBrowserVoices(): SpeechSynthesisVoice[] {
  try { return window.speechSynthesis?.getVoices?.() ?? []; }
  catch { return []; }
}

/** Mandarin voices this browser offers (zh-CN first). */
export function listChineseVoices(): ChineseVoiceOption[] {
  return readBrowserVoices()
    .filter(isMandarin)
    .sort((a, b) => mandarinPriority(b) - mandarinPriority(a))
    .map((v) => ({ name: v.name, lang: v.lang, gender: guessVoiceGender(v.name), local: v.localService }));
}

/** Voices load asynchronously in Chrome; call back when the list changes. */
export function subscribeVoicesChanged(cb: () => void): () => void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return () => {};
  const synth = window.speechSynthesis as SpeechSynthesis & { onvoiceschanged: unknown };
  synth.addEventListener?.('voiceschanged', cb);
  return () => synth.removeEventListener?.('voiceschanged', cb);
}

export function getPreferredSpeechRate(): number {
  return preferredSpeechRate;
}

/** A second, slower model must stay below the learner's chosen pace. */
export function getSlowSpeechRate(rate = preferredSpeechRate): number {
  return Math.max(0.45, Math.min(0.8, rate * 0.75));
}

export function setPreferredSpeechRate(rate: number): void {
  if (!Number.isFinite(rate)) return;
  const clamped = Math.max(0.5, Math.min(1.5, Math.round(rate * 100) / 100));
  preferredSpeechRate = clamped;
  try { localStorage.setItem(RATE_KEY, String(clamped)); } catch { /* session only */ }
  settingsListeners.forEach((fn) => fn());
}

export function getPreferredStrokeSpeedMs(): number {
  return preferredStrokeSpeedMs;
}

export function setPreferredStrokeSpeedMs(ms: number): void {
  if (!Number.isFinite(ms)) return;
  const clamped = Math.max(300, Math.min(1200, Math.round(ms)));
  preferredStrokeSpeedMs = clamped;
  try { localStorage.setItem(STROKE_KEY, String(clamped)); } catch { /* session only */ }
  settingsListeners.forEach((fn) => fn());
}

// Read the latest value instead of replaying an older change from another tab.
function refreshSlideSettings(event: StorageEvent) {
  const { key } = event;
  if (key !== null && ![PACK_KEY, VOICE_KEY, RATE_KEY, STROKE_KEY].includes(key)) return;
  try { if (event.storageArea !== localStorage) return; } catch { return; }
  if (key === null || key === STROKE_KEY) preferredStrokeSpeedMs = readStrokeSpeed();
  if (key === null || key === RATE_KEY) preferredSpeechRate = readSpeechRate();
  if (key === null || key === PACK_KEY) pack = readSetting(PACK_KEY) === 'yunxi' ? 'yunxi' : 'xiaoxiao';
  if (key === null || key === VOICE_KEY) preferredVoiceName = readSetting(VOICE_KEY);
  settingsListeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', refreshSlideSettings);
  import.meta.hot?.dispose(() => window.removeEventListener('storage', refreshSlideSettings));
}

export function subscribeSlideSettings(listener: () => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

/**
 * Each call to speakChinese / speakChineseAsync / cancelChineseSpeech starts a
 * new "generation". Callbacks from an older utterance (Chrome fires `onerror`
 * with "interrupted" after cancel) are ignored, so a stale callback can never
 * switch off the speaking indicator of the sentence that replaced it.
 */
let speechGeneration = 0;

export function getSpeechGeneration(): number {
  return speechGeneration;
}

export function speakChinese(text: string, customRate?: number, reading?: string): void {
  void speakChineseAsync(text, customRate, { reading });
}

/** Rough duration of a Chinese utterance, used for shadowing pauses and fallbacks. */
export function estimateChineseSpeechMs(text: string, rate = 1): number {
  const chars = Array.from(text || '').filter((ch) => /[\u3400-\u9fff]/.test(ch)).length;
  return Math.round((Math.max(1, chars) * 260) / Math.max(0.4, rate)) + 350;
}

/** Stop any sentence that is being read aloud. */
export function cancelChineseSpeech(): void {
  speechGeneration++;
  stopActiveAudio?.();
  stopActiveAudio = null;
  try { window.speechSynthesis?.cancel(); } catch { /* unavailable */ }
  notifySpeakingState(false);
}

const playbackErrors = new Set<() => void>();
export function subscribeSpeechUnavailable(listener: () => void) {
  playbackErrors.add(listener);
  return () => { playbackErrors.delete(listener); };
}

export interface SpeakProgressOptions {
  /** Optional pinyin to select the reading of a single character. */
  reading?: string;
  /** Actual play time at the chosen speed, if known. */
  onStart?: (durationMs?: number) => void;
  onBoundary?: (charIndex: number) => void;
  onUnavailable?: () => void;
}

/** Shared playback for single words, sentences and interruptible dialogue. */
export function speakChineseAsync(
  text: string,
  rate = preferredSpeechRate,
  opts: SpeakProgressOptions = {}
): Promise<void> {
  if (typeof window === 'undefined' || !text.trim()) return Promise.resolve();
  cancelChineseSpeech();
  const generation = speechGeneration;
  const speed = Number.isFinite(rate) ? Math.max(0.45, Math.min(1.5, rate)) : preferredSpeechRate;
  const recording = lessonRecording(text, pack, opts.reading);
  const phrases = mandarinPhrases(text, speed, { keepTogether: !!recording });
  if (!phrases.length) return Promise.resolve();

  // Keep a full-length recording intact. Otherwise play complete sentences
  // sequentially under one cancellation token and one speaking indicator.
  if (phrases.length === 1) {
    return playPhrase(phrases[0], recording, speed, opts, generation, true);
  }
  return playPassage(phrases, speed, opts, generation);
}

async function playPassage(phrases: SpeechPhrase[], speed: number, opts: SpeakProgressOptions, generation: number) {
  let failed = false;
  for (let i = 0; i < phrases.length; i++) {
    if (failed || generation !== speechGeneration) break;
    const phrase = phrases[i];
    await playPhrase(phrase, lessonRecording(phrase.text), speed, {
      onStart: () => {
        if (i === 0) opts.onStart?.();
        else opts.onBoundary?.(phrase.offsets[0]);
      },
      onBoundary: opts.onBoundary,
      onUnavailable: () => {
        failed = true;
        opts.onUnavailable?.();
      },
    }, generation, i === phrases.length - 1);
  }
}

function playPhrase(phrase: SpeechPhrase, url: string | null, speed: number,
  opts: SpeakProgressOptions, generation: number, last: boolean): Promise<void> {
  const { text, offsets } = phrase;
  const synth = window.speechSynthesis;
  const preference = getPreferredChineseVoiceName();

  return new Promise<void>((resolve) => {
    let done = false;
    let started = false;
    let player: HTMLAudioElement | null = null;
    let cancelWait: (() => void) | undefined;
    const live = () => !done && generation === speechGeneration;
    const timer = setTimeout(() => {
      if (!live()) return;
      unavailable();
      if (generation === speechGeneration) synth?.cancel();
    }, Math.max(10000, estimateChineseSpeechMs(text, speed) * 3 + 3500));

    function stopClip() {
      if (!player) return;
      player.onended = player.onplaying = player.onerror = null;
      player.pause();
      player = null;
    }
    function settle(stop: boolean) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cancelWait?.();
      stopClip();
      if (generation === speechGeneration) {
        stopActiveAudio = null;
        if (stop) notifySpeakingState(false);
      }
      resolve();
    }
    function finish() { settle(last); }
    function unavailable() {
      if (!live()) return;
      settle(true);
      opts.onUnavailable?.();
      playbackErrors.forEach((listener) => listener());
    }
    function device(voice: SpeechSynthesisVoice, fallback: () => void) {
      if (!live()) return;
      function retry() {
        if (!live()) return;
        if (started) return unavailable();
        fallback();
      }
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = voice.lang.includes('#') ? 'zh-CN' : voice.lang.replaceAll('_', '-');
        utterance.rate = speed;
        utterance.voice = voice;
        utterance.onstart = () => {
          if (!live()) return;
          started = true;
          opts.onStart?.();
        };
        utterance.onboundary = (event) => { if (live()) opts.onBoundary?.(offsets[event.charIndex] ?? event.charIndex); };
        utterance.onend = finish;
        utterance.onerror = () => {
          // A late end event must not interrupt the fallback recording.
          utterance.onend = utterance.onerror = utterance.onstart = utterance.onboundary = null;
          retry();
        };
        synth.speak(utterance);
      } catch { retry(); }
    }
    function clip(fallback: () => void) {
      if (!live()) return;
      if (!url || typeof Audio === 'undefined') return fallback();
      const failed = () => {
        if (!player || !live()) return;
        stopClip();
        if (started) return unavailable();
        fallback();
      };
      try {
        player = new Audio(url);
        player.preservesPitch = true;
        player.playbackRate = speed;
        player.onended = finish;
        player.onplaying = () => {
          if (!live() || !player) return;
          started = true;
          player.onplaying = null;
          const ms = player.duration * 1000 / speed;
          opts.onStart?.(Number.isFinite(ms) && ms > 0 ? Math.round(ms) : undefined);
        };
        player.onerror = failed;
        void player.play().catch(failed);
      } catch { if (player) failed(); else fallback(); }
    }

    // Chrome may expose an empty list at first. Never let the OS substitute
    // its default language before the Mandarin voices have loaded.
    function withVoice(next: (voice: SpeechSynthesisVoice | null) => void, clipAvailable = false) {
      if (!synth?.getVoices) return next(null);
      const voices = readBrowserVoices();
      const choose = (list: SpeechSynthesisVoice[]) => selectBestChineseVoice(
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? list.filter(v => v.localService) : list
      );
      // Some WebViews announce English voices first, then Mandarin.
      const voice = choose(voices);
      if (voice || (clipAvailable && voices.length)) return next(voice);
      const ready = (final = false) => {
        if (!live() || !cancelWait) return;
        const voice = choose(readBrowserVoices());
        if (!final && !voice) return;
        cancelWait();
        next(voice);
      };
      const off = subscribeVoicesChanged(() => ready());
      const timeout = setTimeout(() => ready(true), 850);
      cancelWait = () => {
        clearTimeout(timeout);
        off();
        cancelWait = undefined;
      };
    }

    // Try each eligible source at most once. A failed network voice
    // may use a local Mandarin voice, never a second cloud provider.
    function localFallback() {
      const local = selectBestChineseVoice(readBrowserVoices().filter(v => v.localService));
      if (local) device(local, unavailable);
      else unavailable();
    }
    function voiceAfterClip(voice: SpeechSynthesisVoice | null) {
      if (voice) device(voice, voice.localService ? unavailable : localFallback);
      else unavailable();
    }

    stopActiveAudio = finish;
    notifySpeakingState(true);
    if (!preference && url) {
      clip(() => withVoice(voiceAfterClip));
    } else {
      withVoice(voice => {
        if (voice && voice.name === preference) {
          device(voice, () => clip(voice.localService ? unavailable : localFallback));
        } else if (url) clip(() => voice ? voiceAfterClip(voice) : withVoice(voiceAfterClip));
        else voiceAfterClip(voice);
      }, !!url);
    }
  });
}

export function playGentleChime(freq = 587.33, durationSec = 0.16): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const ctx = sharedAudioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
  } catch {
    // Ignore audio context errors when autoplay blocked
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  );
}

export type PronunciationFeedbackTier = 'excellent' | 'good' | 'retry';

export interface PronunciationEvaluationResult {
  targetPinyin?: string;
  transcript: string;
  targetText: string;
  score: number;
  tier: PronunciationFeedbackTier;
  badgeLabel: 'Chuẩn xác' | 'Gần đúng' | 'Cần thử lại';
  feedback: string;
  charMatches: Array<{ char: string; isMatched: boolean; isPunctuation: boolean }>;
}

export function stripPinyinTones(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/u\u0308/gi, 'v')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluateChinesePronunciation(
  spokenTranscript: string,
  targetHanzi: string,
  targetPinyin = ''
): PronunciationEvaluationResult {
  const cleanTargetText = (targetHanzi || '').trim();
  const cleanSpokenText = (spokenTranscript || '').trim();
  const targetChars = Array.from(cleanTargetText).filter((ch) => /[\u4e00-\u9fa5]/.test(ch));
  const spokenChars = Array.from(cleanSpokenText).filter((ch) => /[\u4e00-\u9fa5]/.test(ch));
  const cleanTargetHanziOnly = targetChars.join('');
  const cleanSpokenHanziOnly = spokenChars.join('');

  // Match in order, once per occurrence. Reuse the dictation alignment for
  // lesson-sized texts and avoid a quadratic table for very long imports.
  const exact = cleanTargetHanziOnly.length > 0 && cleanSpokenHanziOnly === cleanTargetHanziOnly;
  const aligned = !exact && targetChars.length * spokenChars.length <= 250_000
    ? gradeDictation(cleanTargetHanziOnly, cleanSpokenHanziOnly).expected : null;
  let cursor = 0;
  const charMatches = Array.from(cleanTargetText).map((char) => {
    if (!/[\u4e00-\u9fa5]/.test(char)) {
      return { char, isMatched: true, isPunctuation: true };
    }
    const i = cursor++;
    return { char, isMatched: aligned ? aligned[i].ok : spokenChars[i] === char, isPunctuation: false };
  });

  if (!cleanSpokenText) {
    return {
      transcript: '—',
      targetText: cleanTargetText,
      score: 0,
      tier: 'retry',
      badgeLabel: 'Cần thử lại',
      feedback: `Chưa thu được giọng đọc rõ ràng. Hãy bấm "Đọc thử" và phát âm to, rõ chữ "${cleanTargetText}" (${targetPinyin}).`,
      charMatches: charMatches.map((c) => (c.isPunctuation ? c : { ...c, isMatched: false })),
    };
  }

  const matchedCount = charMatches.filter(c => !c.isPunctuation && c.isMatched).length;
  let matchRatio = matchedCount / Math.max(1, targetChars.length, spokenChars.length);
  let pinyinMatch = false;

  // Check Pinyin fallback if SpeechRecognition returned romanized text
  if (!spokenChars.length && targetPinyin) {
    const normSpoken = stripPinyinTones(cleanSpokenText).replace(/\s+/g, '');
    const normPinyin = stripPinyinTones(targetPinyin).replace(/\s+/g, '');
    if (normPinyin && normSpoken === normPinyin) {
      pinyinMatch = true;
      matchRatio = 0.92;
    } else if (normPinyin && normSpoken) {
      const syls = stripPinyinTones(targetPinyin).split(' ').filter(Boolean);
      const heard = stripPinyinTones(cleanSpokenText).split(' ');
      const hitSyls = syls.filter((s, i) => heard[i] === s).length;
      matchRatio = hitSyls / Math.max(syls.length, heard.length);
    }
  }

  let score: number;
  if (exact) {
    score = 98;
  } else if (matchRatio >= 0.85) {
    score = Math.round(85 + (matchRatio - 0.85) * 80);
  } else if (matchRatio >= 0.5) {
    score = Math.round(62 + (matchRatio - 0.5) * 62);
  } else if (matchRatio > 0) {
    score = Math.max(30, Math.round(matchRatio * 110));
  } else {
    score = 25;
  }

  score = Math.max(0, Math.min(exact || pinyinMatch ? 100 : 84, score));

  if (score >= 85) {
    return {
      transcript: cleanSpokenText,
      targetText: cleanTargetText,
      score,
      tier: 'excellent',
      badgeLabel: 'Chuẩn xác',
      feedback: `Máy nhận ra đúng “${cleanTargetText}”. Hãy nghe lại mẫu để so sánh thanh điệu.`,
      charMatches: charMatches.map((c) => ({ ...c, isMatched: true })),
    };
  }

  if (score >= 60) {
    const missed = charMatches
      .filter((c) => !c.isPunctuation && !c.isMatched)
      .map((c) => c.char);
    return {
      transcript: cleanSpokenText,
      targetText: cleanTargetText,
      score,
      tier: 'good',
      badgeLabel: 'Gần đúng',
      feedback:
        missed.length > 0
          ? `Gần đúng! Hãy chú ý phát âm rõ hơn âm của chữ "${missed.join(', ')}" (${targetPinyin}).`
          : `Gần đúng! Hãy nghe lại và đọc rõ từng tiếng trong "${cleanTargetText}" (${targetPinyin}).`,
      charMatches,
    };
  }

  return {
    transcript: cleanSpokenText,
    targetText: cleanTargetText,
    score,
    tier: 'retry',
    badgeLabel: 'Cần thử lại',
    feedback: `Hệ thống nhận diện được "${cleanSpokenText}". Hãy nghe mẫu "${cleanTargetText}" (${targetPinyin}) rồi đọc thử lại nhé!`,
    charMatches,
  };
}

/**
 * Why speech recognition produced no transcript. Mirrors the Web Speech API
 * error codes plus our own 'unsupported' / 'no-result' / 'timeout'.
 */
export type SpeechFailureReason =
  | 'unsupported'
  | 'not-allowed'
  | 'audio-capture'
  | 'no-speech'
  | 'network'
  | 'aborted'
  | 'no-result'
  | 'timeout';

export function describeSpeechFailure(reason: SpeechFailureReason): string {
  switch (reason) {
    case 'unsupported':
      return 'Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome hoặc Edge để luyện phát âm.';
    case 'not-allowed':
      return 'Micro đang bị chặn. Cho phép trang dùng micro (biểu tượng ổ khóa cạnh địa chỉ web) rồi thử lại.';
    case 'audio-capture':
      return 'Không tìm thấy micro. Kiểm tra micro đã cắm và đang bật rồi thử lại.';
    case 'network':
      return 'Nhận diện giọng nói cần kết nối mạng. Kiểm tra mạng rồi thử lại.';
    case 'no-speech':
    case 'timeout':
      return 'Chưa nghe thấy bạn đọc. Bấm "Đọc thử" rồi đọc rõ từ, gần micro hơn một chút.';
    case 'aborted':
      return 'Đã dừng thu âm.';
    default:
      return 'Chưa nhận được kết quả. Hãy thử đọc lại.';
  }
}

function toFailureReason(code: unknown): SpeechFailureReason {
  const c = String(code || '');
  if (c === 'not-allowed' || c === 'service-not-allowed') return 'not-allowed';
  if (c === 'audio-capture' || c === 'no-speech' || c === 'network' || c === 'aborted') return c;
  return 'no-result';
}

export function startChineseSpeechRecognition(
  onResult: (result: { transcript: string; alternatives?: string[] }) => void,
  onErrorOrEnd: (reason?: SpeechFailureReason) => void,
  options?: {
    continuousUntilStop?: boolean;
    maxDurationSeconds?: number;
    onInterim?: (transcript: string) => void;
  }
): () => void {
  if (typeof window === 'undefined') {
    onErrorOrEnd('unsupported');
    return () => {};
  }

  // Support deterministic test hook if set in browser tests
  const mockTranscript = (window as any).__HANU_MOCK_SPEECH_TRANSCRIPT;
  if (typeof mockTranscript === 'string' && mockTranscript.trim()) {
    const timer = window.setTimeout(() => {
      options?.onInterim?.(mockTranscript.trim());
      onResult({ transcript: mockTranscript.trim(), alternatives: [mockTranscript.trim()] });
    }, 180);
    return () => window.clearTimeout(timer);
  }

  const SpeechRecognitionAPI =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRecognitionAPI) {
    onErrorOrEnd('unsupported');
    return () => {};
  }

  let settled = false;
  let manualStopped = false;
  const continuousMode = Boolean(options?.continuousUntilStop);
  const maxMs = Math.min(MAX_RECORDING_SECONDS, options?.maxDurationSeconds || MAX_RECORDING_SECONDS) * 1000;
  const startedAt = Date.now();
  let accumulatedSegments: string[] = [];

  try {
    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'zh-CN';
    recognition.continuous = continuousMode;
    // Safari (macOS/iOS) often ends without a "final" result; interim results
    // let us keep what was heard so far and grade that instead of failing.
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    let lastInterim: string[] = [];

    const collect = (event: any): { alternatives: string[]; isFinal: boolean } => {
      const results = event?.results;
      if (!results || typeof results.length !== 'number' || results.length === 0) return { alternatives: [], isFinal: false };
      // Join every result segment; alternatives come from the last one.
      let prefix = accumulatedSegments.join('');
      for (let i = 0; i < results.length - 1; i++) prefix += String(results[i]?.[0]?.transcript || '');
      const last = results[results.length - 1];
      const alternatives: string[] = [];
      for (let i = 0; i < (last?.length || 0); i++) {
        const t = (prefix + String(last[i]?.transcript || '')).trim();
        if (t && !alternatives.includes(t)) alternatives.push(t);
      }
      return { alternatives, isFinal: Boolean(last?.isFinal) };
    };

    recognition.onresult = (event: any) => {
      if (settled) return;
      const { alternatives, isFinal } = collect(event);
      if (alternatives.length) {
        lastInterim = alternatives;
        options?.onInterim?.(alternatives[0]);
      }
      if (!isFinal) {
        return;
      }
      // In non-continuous mode, or if manual stop was already requested, settle immediately
      if (!continuousMode || manualStopped) {
        settled = true;
        onResult({ transcript: alternatives[0] || '', alternatives });
      }
    };

    recognition.onerror = (event: any) => {
      if (settled) return;
      const reason = toFailureReason(event?.error);
      // In continuous 58s mode, ignore transient no-speech mid-breath pauses if time remains
      if (continuousMode && !manualStopped && reason === 'no-speech' && Date.now() - startedAt < maxMs - 1000) {
        return;
      }
      // "no-speech"/"aborted" after something was heard: grade what we have.
      if (lastInterim.length && reason !== 'not-allowed' && reason !== 'audio-capture') {
        settled = true;
        onResult({ transcript: lastInterim[0], alternatives: lastInterim });
        return;
      }
      settled = true;
      onErrorOrEnd(reason);
    };

    recognition.onend = () => {
      if (settled) return;
      // If continuous 58s mode is active and user hasn't clicked Stop yet, auto-restart to survive breath pauses
      if (continuousMode && !manualStopped && Date.now() - startedAt < maxMs - 1000) {
        if (lastInterim.length) {
          accumulatedSegments = [lastInterim[0]];
        }
        try {
          recognition.start();
          return;
        } catch {
          // Fall through if browser disallows immediate restart
        }
      }
      settled = true;
      if (lastInterim.length) onResult({ transcript: lastInterim[0], alternatives: lastInterim });
      else onErrorOrEnd('no-result');
    };

    recognition.start();
    return () => {
      manualStopped = true;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
      if (!settled && lastInterim.length) {
        settled = true;
        onResult({ transcript: lastInterim[0], alternatives: lastInterim });
      }
    };
  } catch {
    onErrorOrEnd('unsupported');
    return () => {};
  }
}

export const MAX_RECORDING_SECONDS = 58;

/**
 * Listen continuously up to 58 seconds (or custom `timeoutMs`, default 58000ms in continuous mode)
 * and grade the learner's pronunciation. When `continuousUntilStop` is enabled, mid-sentence
 * silence / breath pauses automatically restart the underlying Web Speech session and accumulate
 * transcripts until the learner clicks "Dừng" or the 58-second cap is reached.
 */
export function practiceChinesePronunciationWithMic(options: {
  targetHanzi: string;
  targetPinyin?: string;
  timeoutMs?: number;
  continuousUntilStop?: boolean;
  onInterimTranscript?: (liveText: string, elapsedSeconds: number) => void;
  onResult: (evaluation: PronunciationEvaluationResult) => void;
  onUnavailable?: (reason: SpeechFailureReason) => void;
}): () => void {
  const {
    targetHanzi,
    targetPinyin = '',
    continuousUntilStop = false,
    timeoutMs = continuousUntilStop ? MAX_RECORDING_SECONDS * 1000 : 12000,
    onInterimTranscript,
    onResult,
    onUnavailable,
  } = options;
  let finished = false;
  let lastTranscript = '';
  let timer: number | undefined;
  if (getIsSpeaking()) cancelChineseSpeech();
  const startedAtMs = Date.now();

  const finishUnavailable = (reason: SpeechFailureReason) => {
    if (finished) return;
    finished = true;
    if (timer !== undefined) window.clearTimeout(timer);
    onUnavailable?.(reason);
  };

  const evaluateAndFinish = (candidates: string[]) => {
    if (finished) return;
    const valid = candidates.map((c) => c.trim()).filter(Boolean);
    if (valid.length === 0) {
      finishUnavailable('no-speech');
      return;
    }
    let bestEval = evaluateChinesePronunciation(valid[0], targetHanzi, targetPinyin);
    for (let i = 1; i < valid.length; i++) {
      const candidateEval = evaluateChinesePronunciation(valid[i], targetHanzi, targetPinyin);
      if (candidateEval.score > bestEval.score) {
        bestEval = candidateEval;
      }
    }
    finished = true;
    if (timer !== undefined) window.clearTimeout(timer);
    playGentleChime(
      bestEval.tier === 'excellent' ? 783.99 : bestEval.tier === 'good' ? 659.25 : 440,
      0.2
    );
    onResult({ ...bestEval, targetPinyin });
  };

  // The recognition service already accumulates earlier segments on restart.
  // Interim results replace one another, they must not be appended twice.
  const updateTranscript = (transcript: string) => {
    if (finished || !transcript || transcript === lastTranscript) return;
    lastTranscript = transcript;
    onInterimTranscript?.(
      transcript,
      Math.min(MAX_RECORDING_SECONDS, Math.round((Date.now() - startedAtMs) / 1000))
    );
  };
  const stopRec = startChineseSpeechRecognition(
    ({ transcript, alternatives = [] }) => {
      updateTranscript(transcript);
      evaluateAndFinish([transcript, ...alternatives]);
    },
    reason => finishUnavailable(reason || 'no-result'),
    { continuousUntilStop, maxDurationSeconds: timeoutMs / 1000, onInterim: updateTranscript }
  );

  function stopAndGrade() {
    if (finished) return;
    if (timer !== undefined) window.clearTimeout(timer);
    stopRec();
    // Some mobile engines emit only a final event, shortly after stop().
    if (!finished) timer = window.setTimeout(() => {
      if (lastTranscript) evaluateAndFinish([lastTranscript]);
      else finishUnavailable('timeout');
    }, 900);
  }
  if (!finished && typeof window !== 'undefined') {
    timer = window.setTimeout(stopAndGrade, Math.min(MAX_RECORDING_SECONDS * 1000, timeoutMs));
  }
  return stopAndGrade;
}
