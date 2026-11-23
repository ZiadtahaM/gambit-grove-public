import { apiPost, apiUpload } from "./api";
import type { SpeakOut, TranscribeOut } from "./types";

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    return ctx;
  } catch {
    return null;
  }
}

/** Tiny Web Audio synth for board feedback. */
export function playSound(kind: "move" | "capture" | "check" | "win" | "error") {
  const a = ac();
  if (!a) return;
  const tones: Record<string, [number, number][]> = {
    move: [[520, 0.05]],
    capture: [[300, 0.06], [220, 0.06]],
    check: [[880, 0.08], [660, 0.08]],
    win: [[523, 0.12], [659, 0.12], [784, 0.2]],
    error: [[180, 0.12]],
  };
  let t = a.currentTime;
  for (const [freq, dur] of tones[kind]) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = kind === "move" ? "triangle" : "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur);
    t += dur;
  }
}

let currentAudio: HTMLAudioElement | null = null;

export async function speak(text: string, voice: string): Promise<void> {
  const clean = text.replace(/[*_#`]/g, "").slice(0, 1400);
  const { audio_b64 } = await apiPost<SpeakOut>("/voice/speak", { text: clean, voice });
  currentAudio?.pause();
  currentAudio = new Audio(`data:audio/mp3;base64,${audio_b64}`);
  await currentAudio.play();
}

/** Speak and resolve when playback ends (or is stopped / fails). */
export async function speakAndWait(text: string, voice: string): Promise<boolean> {
  const clean = text.replace(/[*_#`]/g, "").slice(0, 1400);
  try {
    const { audio_b64 } = await apiPost<SpeakOut>("/voice/speak", { text: clean, voice });
    currentAudio?.pause();
    const a = new Audio(`data:audio/mp3;base64,${audio_b64}`);
    currentAudio = a;
    await new Promise<void>((resolve) => {
      a.onended = () => resolve();
      a.onpause = () => resolve();
      a.onerror = () => resolve();
      a.play().catch(() => resolve());
    });
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  currentAudio?.pause();
  currentAudio = null;
}

export class Recorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.rec = new MediaRecorder(this.stream);
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start();
  }

  async stop(): Promise<string> {
    const rec = this.rec;
    if (!rec) return "";
    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });
    this.stream?.getTracks().forEach((t) => t.stop());
    const type = rec.mimeType || "audio/webm";
    const ext = type.includes("mp4") ? "mp4" : "webm";
    const blob = new Blob(this.chunks, { type });
    const form = new FormData();
    form.append("file", blob, `speech.${ext}`);
    const { text } = await apiUpload<TranscribeOut>("/voice/transcribe", form);
    return text;
  }
}
