import { getStrings, type Lang } from '../i18n';

/** Recorded clips: <phrase id>.mp3. */
const VOICE_CLIP_DIR = '/voices/pqpnavi-ko';

/** IDs of the clips in that folder, listed by vite.config.ts at build time. */
declare const __VOICE_CLIPS__: number[];
const recordedClips = new Set(__VOICE_CLIPS__);

/** IDs from this one up are sound effects and have no words. */
const FIRST_EFFECT_ID = 61440;

/** A voice's other takes of a phrase are numbered this far apart. */
const TAKE_STEP = 10000;

export function utteranceText(ids: number[], lang: Lang): string {
  const phrases = getStrings(lang).phrases;
  const line = ids
    .filter((id) => id < FIRST_EFFECT_ID)
    .map((id) => {
      const text = phrases[id % TAKE_STEP];
      if (!text) console.warn(`[pqpnavi] no words for phrase ${id}`);
      return text ?? '';
    })
    .filter(Boolean)
    .join(' ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function clipPathForId(id: number): string {
  return `${VOICE_CLIP_DIR}/${id}.mp3`;
}

export type VoiceMode = 'recorded' | 'tts' | 'dlc' | 'muted';

export interface CueOutput {
  event: string;
  utterance_ids: number[];
  text: string;
}

export interface VoiceBackend {
  speak(cue: CueOutput): Promise<VoiceMode>;
  stop(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  setDlcProvider(provider: ((id: number) => Uint8Array | undefined) | null): void;
  getMode(): VoiceMode;
}

export function createVoiceBackend(): VoiceBackend {
  let muted = false;
  let mode: VoiceMode = 'recorded';
  let dlcProvider: ((id: number) => Uint8Array | undefined) | null = null;
  let activeAudio: HTMLAudioElement | null = null;
  let activeUrls: string[] = [];
  let seq = 0;
  const clipCache = new Map<number, Promise<Blob | null>>();

  function fetchClip(id: number): Promise<Blob | null> {
    let p = clipCache.get(id);
    if (!p) {
      p = fetch(clipPathForId(id))
        .then((res) => (res.ok ? res.blob() : null))
        .catch(() => null);
      p.then((blob) => {
        if (!blob) clipCache.delete(id);
      });
      clipCache.set(id, p);
    }
    return p;
  }

  function preloadRecorded(): void {
    if (muted || dlcProvider) return;
    for (const id of recordedClips) void fetchClip(id);
  }

  function cleanupUrls(): void {
    for (const url of activeUrls) {
      URL.revokeObjectURL(url);
    }
    activeUrls = [];
  }

  function stop(): void {
    seq += 1;
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    cleanupUrls();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  async function playBlobSequence(buffers: Blob[], mySeq: number): Promise<boolean> {
    if (buffers.length === 0 || mySeq !== seq) return false;
    const audios = buffers.map((blob) => {
      const url = URL.createObjectURL(blob);
      activeUrls.push(url);
      const audio = new Audio(url);
      audio.preload = 'auto';
      return audio;
    });
    for (const audio of audios) {
      if (mySeq !== seq) return false;
      const ok = await new Promise<boolean>((resolve) => {
        activeAudio = audio;
        audio.onended = () => resolve(true);
        audio.onerror = () => resolve(false);
        audio.play().catch(() => resolve(false));
      });
      if (!ok) return false;
    }
    return true;
  }

  async function tryRecordedClips(ids: number[], mySeq: number): Promise<boolean> {
    if (!ids.length || !ids.every((id) => recordedClips.has(id))) return false;
    const blobs = await Promise.all(ids.map((id) => fetchClip(id)));
    if (mySeq !== seq || blobs.some((b) => !b)) return false;
    return playBlobSequence(blobs as Blob[], mySeq);
  }

  async function tryDlcClips(ids: number[], mySeq: number): Promise<boolean> {
    if (!dlcProvider) return false;
    const blobs: Blob[] = [];
    for (const id of ids) {
      const bytes = dlcProvider(id);
      if (bytes && bytes.byteLength > 0) {
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        blobs.push(new Blob([copy], { type: 'audio/mpeg' }));
      }
    }
    return playBlobSequence(blobs, mySeq);
  }

  function speakTts(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ko-KR';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }

  return {
    async speak(cue: CueOutput): Promise<VoiceMode> {
      stop();
      const mySeq = seq;
      if (muted) {
        mode = 'muted';
        return mode;
      }
      if (dlcProvider) {
        const played = await tryDlcClips(cue.utterance_ids, mySeq);
        if (mySeq !== seq) return mode;
        if (played) {
          mode = 'dlc';
          return mode;
        }
      }
      const recorded = await tryRecordedClips(cue.utterance_ids, mySeq);
      if (mySeq !== seq) return mode;
      if (recorded) {
        mode = 'recorded';
        return mode;
      }
      mode = 'tts';
      speakTts(cue.text);
      return mode;
    },
    stop,
    setMuted(next: boolean) {
      muted = next;
      if (muted) {
        stop();
        mode = 'muted';
      } else {
        mode = dlcProvider ? 'dlc' : 'recorded';
        preloadRecorded();
      }
    },
    isMuted() {
      return muted;
    },
    setDlcProvider(provider) {
      dlcProvider = provider;
      mode = muted ? 'muted' : provider ? 'dlc' : 'recorded';
    },
    getMode() {
      return mode;
    },
  };
}
