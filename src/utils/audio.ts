import { AstraId } from '../types/world';
import { BRAHMASTRA_MANTRA_CONFIG } from '../engine/astraConfig';
import {
  NPC_VOICE_PERSONAS,
  type NpcVoiceLine,
} from '../shared/npcVoices';

// Procedural Web Audio API sound effects (zero external files)

interface AndroidNativeBridge {
  vibrate?: (durationMs: number, amplitude: number) => void;
  setGameMode?: (mode: string) => void;
  keepScreenAwake?: (enabled: boolean) => void;
  isNativeAndroid?: () => boolean;
}

export function pulseAndroidHaptic(durationMs: number, amplitude: number): void {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as unknown as { AndroidBridge?: AndroidNativeBridge }).AndroidBridge;
    bridge?.vibrate?.(durationMs, amplitude);
  } catch {
    // Ignore when running outside native Android WebView
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private muted: boolean = false;
  private ducked: boolean = false;
  private noiseBuffer: AudioBuffer | null = null;
  private brahmaVoiceRaw: Partial<Record<'summon' | 'release', ArrayBuffer>> = {};
  private brahmaVoiceBuffers: Partial<Record<'summon' | 'release', AudioBuffer>> = {};
  private brahmaVoiceInflight: Partial<Record<'summon' | 'release', Promise<AudioBuffer | null>>> = {};
  private brahmaVoiceRetryAt: Partial<Record<'summon' | 'release', number>> = {};
  private activeBrahmaVoiceSrc: AudioBufferSourceNode | null = null;
  private npcVoiceRaw = new Map<string, ArrayBuffer>();
  private npcVoiceBuffers = new Map<string, AudioBuffer>();
  private npcVoiceInflight = new Map<string, Promise<AudioBuffer | null>>();
  private npcVoiceRetryAt = new Map<string, number>();
  private ttsGlobalRetryAt = 0;
  private activeNpcVoiceSrc: AudioBufferSourceNode | null = null;
  private npcVoiceActiveUntilMs = 0;
  private brahmaVoiceActiveUntilMs = 0;
  private lastHorseCallMs = 0;
  private lastElephantCallMs = 0;
  private lastBirdCallMs = 0;
  private audioUnlocked = false;
  private speechUnlocked = false;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesListenerAttached = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('astras_muted');
      this.muted = saved === 'true';
      this.initVoiceCache();
    }
  }

  private initVoiceCache(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      const refresh = () => {
        try {
          const list = synth.getVoices();
          if (list && list.length > 0) {
            this.cachedVoices = list;
          }
        } catch {
          // Ignore voice list errors on restricted WebViews
        }
      };
      refresh();
      if (!this.voicesListenerAttached) {
        this.voicesListenerAttached = true;
        synth.addEventListener?.('voiceschanged', refresh);
      }
    } catch {
      // Ignore missing speechSynthesis API
    }
  }

  /**
   * Unlocks BOTH Web Audio API (SFX / Astras / thunder / river) AND SpeechSynthesis
   * (NPC & Astra voices) inside a synchronous user gesture (touchstart/pointerdown/click)
   * so Android Chrome, iOS Safari, and WebView never leave audio stuck suspended.
   */
  public unlockFromUserGesture(): void {
    if (typeof window === 'undefined' || this.muted) return;

    // 1. Hardware-unlock Web Audio API with a 1-sample silent buffer
    const ctx = this.getContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (!this.audioUnlocked) {
        try {
          const silent = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
          this.audioUnlocked = true;
        } catch {
          // Retry on next gesture
        }
      }
    }

    // 2. Unlock & resume mobile SpeechSynthesis
    if ('speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        this.initVoiceCache();
        if (synth.paused) {
          synth.resume();
        }
        if (!this.speechUnlocked) {
          const warm = new SpeechSynthesisUtterance(' ');
          warm.volume = 0;
          warm.rate = 2.0;
          synth.speak(warm);
          this.speechUnlocked = true;
        }
      } catch {
        // Ignore restricted WebView TTS errors
      }
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.ducked ? 0.22 : 1.0;
        this.sfxGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext, bypassDuck = false): AudioNode {
    if (bypassDuck || !this.sfxGain) return ctx.destination;
    return this.sfxGain;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('astras_muted', String(this.muted));
      if (this.muted) {
        this.stopActiveBrahmaVoice();
        this.stopActiveNpcVoice();
        if ('speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // Ignore speech cancellation error
          }
        }
      }
    }
    return this.muted;
  }

  private stopActiveBrahmaVoice(): void {
    this.brahmaVoiceActiveUntilMs = 0;
    if (this.activeBrahmaVoiceSrc) {
      try {
        this.activeBrahmaVoiceSrc.stop();
      } catch {
        // Ignore already-stopped source
      }
      this.activeBrahmaVoiceSrc.disconnect();
      this.activeBrahmaVoiceSrc = null;
    }
  }

  public stopActiveNpcVoice(): void {
    this.npcVoiceActiveUntilMs = 0;
    if (this.activeNpcVoiceSrc) {
      try {
        this.activeNpcVoiceSrc.stop();
      } catch {
        // Ignore already-stopped source
      }
      this.activeNpcVoiceSrc.disconnect();
      this.activeNpcVoiceSrc = null;
    }
  }

  public setAmbienceDuck(ducked: boolean): void {
    this.ducked = ducked;
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(ducked ? 0.22 : 1.0, this.ctx.currentTime, 0.14);
    }
  }

  public playBowShot(): void {
    pulseAndroidHaptic(16, 90);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playAstraBlast(): void {
    pulseAndroidHaptic(65, 220);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(220, now);
    osc1.frequency.exponentialRampToValueAtTime(60, now + 0.32);
    osc2.frequency.setValueAtTime(660, now);
    osc2.frequency.exponentialRampToValueAtTime(110, now + 0.32);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.35);
    osc2.stop(now + 0.35);
  }

  public playHit(): void {
    pulseAndroidHaptic(28, 165);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.09);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playMountChariot(): void {
    pulseAndroidHaptic(24, 120);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playMissionChime(): void {
    pulseAndroidHaptic(45, 150);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [330, 440, 660];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      gain.gain.setValueAtTime(0.06, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.07 + 0.65);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.68);
    });
  }

  public playWheelTick(): void {
    pulseAndroidHaptic(12, 75);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.035);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.getOutputNode(ctx, true));
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playAstraCollect(): void {
    pulseAndroidHaptic(75, 200);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [293.66, 392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.075;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.075, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.95);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx, true));
      osc.start(t0);
      osc.stop(t0 + 1.0);
    });
  }

  public playAstraRelease(astraId: AstraId): void {
    pulseAndroidHaptic(astraId === 'BRAHMASTRA' ? 95 : 42, 210);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const out = this.getOutputNode(ctx, astraId === 'BRAHMASTRA');

    if (astraId === 'AGNEYASTRA') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.25);
    } else if (astraId === 'VARUNASTRA') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.26);
    } else if (astraId === 'VAYAVYASTRA') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.24);
    } else if (astraId === 'NAGASTRA') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.28);
    } else {
      // Brahmastra divine release roar
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.72);
    }
    const dur = astraId === 'BRAHMASTRA' ? 0.75 : 0.28;
    gain.gain.setValueAtTime(astraId === 'BRAHMASTRA' ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playAstraImpact(astraId: AstraId): void {
    pulseAndroidHaptic(astraId === 'BRAHMASTRA' ? 140 : 60, 240);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, astraId === 'BRAHMASTRA');

    // Filtered noise burst for fire roar, ocean splash, tornado gust, or earth-shattering boom
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (astraId === 'AGNEYASTRA') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.55);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + 0.6);
    } else if (astraId === 'VARUNASTRA') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.65);
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + 0.7);
    } else if (astraId === 'VAYAVYASTRA') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.linearRampToValueAtTime(1150, now + 0.45);
      filter.frequency.exponentialRampToValueAtTime(220, now + 1.25);
      filter.Q.value = 2.6;
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.28);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + 1.3);
    } else if (astraId === 'NAGASTRA') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1800, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + 0.44);
    } else {
      // Brahmastra massive ground explosion + earth rumble
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(850, now);
      filter.frequency.exponentialRampToValueAtTime(55, now + 1.45);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.48);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + 1.5);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(110, now);
      subOsc.frequency.exponentialRampToValueAtTime(28, now + 1.1);
      subGain.gain.setValueAtTime(0.24, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      subOsc.connect(subGain);
      subGain.connect(out);
      subOsc.start(now);
      subOsc.stop(now + 1.18);
    }
  }

  public playCycloneWind(durationSec = 2.6): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(640, now + durationSec * 0.65);
    filter.frequency.exponentialRampToValueAtTime(210, now + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.002, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + durationSec + 0.05);
  }

  public playThunderClap(intensity = 1.0): void {
    pulseAndroidHaptic(Math.round(110 * intensity), 255);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    // Sharp lightning crack followed by deep rolling "dhadam" boom
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(85, now + 1.35);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    src.connect(lp);
    lp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 1.48);

    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(135, now);
    boom.frequency.exponentialRampToValueAtTime(32, now + 0.85);
    bg.gain.setValueAtTime(0.28 * intensity, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    boom.connect(bg);
    bg.connect(out);
    boom.start(now);
    boom.stop(now + 0.92);
  }

  private getStoredTtsRetryAt(): number {
    try {
      const raw = window.localStorage.getItem('ramayana_tts_retry_at');
      const val = raw ? Number(raw) : 0;
      if (Number.isFinite(val) && val > this.ttsGlobalRetryAt) {
        this.ttsGlobalRetryAt = val;
      }
    } catch {
      // Ignore storage access errors
    }
    return this.ttsGlobalRetryAt;
  }

  /**
   * Best-effort background preload of server-synthesized Hindi Brahmastra voice clips.
   */
  public preloadBrahmaVoices(): void {
    if (typeof window === 'undefined') return;
    if (Date.now() < this.getStoredTtsRetryAt()) return;
    // Fetch summon first; only fetch release if summon didn't trip the quota circuit breaker
    void this.fetchBrahmaVoiceRaw('summon').then((arr) => {
      if (arr && Date.now() >= this.getStoredTtsRetryAt()) {
        void this.fetchBrahmaVoiceRaw('release');
      }
    });
  }

  private noteTtsCooldownFromResponse(res: Response): boolean {
    const statusHeader = res.headers.get('X-TTS-Status');
    if (
      res.status === 204 ||
      res.status === 429 ||
      statusHeader === 'rate_limited' ||
      statusHeader === 'unavailable'
    ) {
      const retryHeader = Number(res.headers.get('Retry-After'));
      const waitSec =
        Number.isFinite(retryHeader) && retryHeader > 0
          ? Math.min(24 * 3600, Math.max(60, retryHeader))
          : 1800;
      const nextRetryAt = Date.now() + waitSec * 1000;
      this.ttsGlobalRetryAt = Math.max(this.ttsGlobalRetryAt, nextRetryAt);
      try {
        window.localStorage.setItem(
          'ramayana_tts_retry_at',
          String(this.ttsGlobalRetryAt)
        );
      } catch {
        // Ignore storage errors
      }
      return true;
    }
    return false;
  }

  private async fetchBrahmaVoiceRaw(
    cue: 'summon' | 'release'
  ): Promise<ArrayBuffer | null> {
    if (this.brahmaVoiceRaw[cue]) return this.brahmaVoiceRaw[cue]!;
    const now = Date.now();
    if (now < this.getStoredTtsRetryAt()) return null;
    const retryAt = this.brahmaVoiceRetryAt[cue] ?? 0;
    if (now < retryAt) return null;

    const url =
      cue === 'summon'
        ? BRAHMASTRA_MANTRA_CONFIG.summonAudioUrl
        : BRAHMASTRA_MANTRA_CONFIG.releaseAudioUrl;
    if (!url || typeof fetch !== 'function') return null;

    try {
      const res = await fetch(url);
      if (this.noteTtsCooldownFromResponse(res)) {
        return null;
      }
      if (!res.ok) {
        this.brahmaVoiceRetryAt[cue] = Date.now() + 60_000;
        return null;
      }
      const ct = res.headers.get('Content-Type') ?? '';
      if (ct && !ct.toLowerCase().startsWith('audio/')) {
        this.brahmaVoiceRetryAt[cue] = Date.now() + 60_000;
        return null;
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength < 64) {
        this.brahmaVoiceRetryAt[cue] = Date.now() + 60_000;
        return null;
      }
      this.brahmaVoiceRaw[cue] = arr;
      return arr;
    } catch {
      this.brahmaVoiceRetryAt[cue] = Date.now() + 60_000;
      return null;
    }
  }

  private loadBrahmaVoiceBuffer(
    cue: 'summon' | 'release',
    ctx: AudioContext
  ): Promise<AudioBuffer | null> {
    const cached = this.brahmaVoiceBuffers[cue];
    if (cached) return Promise.resolve(cached);
    const existing = this.brahmaVoiceInflight[cue];
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const raw = await this.fetchBrahmaVoiceRaw(cue);
        if (!raw) return null;
        // Clone buffer because decodeAudioData detaches the passed ArrayBuffer
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.brahmaVoiceBuffers[cue] = decoded;
        return decoded;
      } catch {
        this.brahmaVoiceRetryAt[cue] = Date.now() + 60_000;
        return null;
      } finally {
        delete this.brahmaVoiceInflight[cue];
      }
    })();

    this.brahmaVoiceInflight[cue] = promise;
    return promise;
  }

  private playBrahmaVoiceBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    volume: number,
    echoMix: number,
    playbackRate = 1.0
  ): void {
    this.stopActiveBrahmaVoice();
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    // Warm low-mid boost + gentle presence for commanding ancient Hindi resonance
    const bodyEq = ctx.createBiquadFilter();
    bodyEq.type = 'lowshelf';
    bodyEq.frequency.value = 185;
    bodyEq.gain.value = 4.5;

    const dryGain = ctx.createGain();
    dryGain.gain.value = volume;

    // Subtle temple/mountain echo
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.24;
    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 1600;
    const fbGain = ctx.createGain();
    fbGain.gain.value = 0.34;
    const wetGain = ctx.createGain();
    wetGain.gain.value = volume * echoMix;

    src.connect(bodyEq);
    bodyEq.connect(dryGain);
    dryGain.connect(out);

    bodyEq.connect(delay);
    delay.connect(fbFilter);
    fbFilter.connect(fbGain);
    fbGain.connect(delay);
    fbFilter.connect(wetGain);
    wetGain.connect(out);

    this.activeBrahmaVoiceSrc = src;
    src.onended = () => {
      if (this.activeBrahmaVoiceSrc === src) {
        this.activeBrahmaVoiceSrc = null;
      }
    };
    src.start(now);
  }

  private playConchShankhAndOmDrone(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    // Deep Vedic Om drone (Sa - Pa - Sa)
    const freqs = [98, 146.83, 196];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.09 : 0.036, now + 0.5);
      g.gain.exponentialRampToValueAtTime(0.001, now + 3.8);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 3.85);
    });

    // Brief sacred Shankh (conch) swell uniquely marking Brahmastra invocation
    const shankh = ctx.createOscillator();
    const shankhBp = ctx.createBiquadFilter();
    const shankhGain = ctx.createGain();
    shankh.type = 'sawtooth';
    shankh.frequency.setValueAtTime(220, now);
    shankh.frequency.linearRampToValueAtTime(246.94, now + 0.45);
    shankh.frequency.setValueAtTime(246.94, now + 1.35);
    shankh.frequency.exponentialRampToValueAtTime(212, now + 2.05);
    shankhBp.type = 'bandpass';
    shankhBp.frequency.value = 540;
    shankhBp.Q.value = 3.2;
    shankhGain.gain.setValueAtTime(0.001, now);
    shankhGain.gain.linearRampToValueAtTime(0.075, now + 0.35);
    shankhGain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
    shankh.connect(shankhBp);
    shankhBp.connect(shankhGain);
    shankhGain.connect(out);
    shankh.start(now);
    shankh.stop(now + 2.15);
  }

  /**
   * Plays the distinct deep Hindi warrior-sage Brahmastra summoning mantra.
   * Priority: optional customAudioUrl -> server Gemini Hindi TTS WAV -> Devanagari hi-IN SpeechSynthesis.
   */
  public playBrahmaMantraChant(): void {
    if (this.muted || typeof window === 'undefined') return;
    this.stopActiveNpcVoice();
    this.brahmaVoiceActiveUntilMs = Date.now() + 4500;
    const ctx = this.getContext();
    if (ctx) {
      this.playConchShankhAndOmDrone(ctx);
    }

    if (BRAHMASTRA_MANTRA_CONFIG.customAudioUrl) {
      try {
        const audio = new Audio(BRAHMASTRA_MANTRA_CONFIG.customAudioUrl);
        audio.volume = BRAHMASTRA_MANTRA_CONFIG.volume;
        void audio.play().catch(() => {
          this.speakHindiVoice(
            BRAHMASTRA_MANTRA_CONFIG.mantraText,
            BRAHMASTRA_MANTRA_CONFIG.pitch,
            BRAHMASTRA_MANTRA_CONFIG.rate,
            'summon'
          );
        });
        return;
      } catch {
        // Fall through to server Hindi TTS
      }
    }

    const cached = ctx ? this.brahmaVoiceBuffers.summon : undefined;
    if (ctx && cached) {
      this.playBrahmaVoiceBuffer(ctx, cached, 1.0, 0.34, 0.96);
      return;
    }

    if (ctx) {
      // Preload server-rendered Hindi mantra clip in background, but speak IMMEDIATELY
      // inside this user gesture so mobile browsers never drop the voice due to async delay.
      void this.loadBrahmaVoiceBuffer('summon', ctx);
    }

    this.speakHindiVoice(
      BRAHMASTRA_MANTRA_CONFIG.mantraText,
      BRAHMASTRA_MANTRA_CONFIG.pitch,
      BRAHMASTRA_MANTRA_CONFIG.rate,
      'summon'
    );
  }

  /**
   * Plays a fierce second Hindi warrior voice when unleashing the Brahmastra.
   */
  public playBrahmaReleaseVoice(): void {
    if (this.muted || typeof window === 'undefined') return;
    this.stopActiveNpcVoice();
    this.brahmaVoiceActiveUntilMs = Date.now() + 3600;
    const ctx = this.getContext();
    const cached = ctx ? this.brahmaVoiceBuffers.release : undefined;
    if (ctx && cached) {
      this.playBrahmaVoiceBuffer(ctx, cached, 1.05, 0.28, 1.0);
      return;
    }

    if (ctx) {
      // Preload server TTS in background; speak immediately inside user gesture for mobile reliability
      void this.loadBrahmaVoiceBuffer('release', ctx);
    }

    this.speakHindiVoice(
      BRAHMASTRA_MANTRA_CONFIG.releaseText,
      BRAHMASTRA_MANTRA_CONFIG.releasePitch,
      BRAHMASTRA_MANTRA_CONFIG.releaseRate,
      'release'
    );
  }

  private pickHindiVoice(
    voices: SpeechSynthesisVoice[],
    cue: 'summon' | 'release'
  ): SpeechSynthesisVoice | undefined {
    const hiVoices = voices.filter((v) => /^hi(-|_|$)/i.test(v.lang));
    if (hiVoices.length > 0) {
      const maleHi = hiVoices.filter((v) =>
        /male|madhur|hemant|prabhat|rishi|dev|surya|arjun|kalpana/i.test(v.name)
      );
      if (maleHi.length > 1) {
        return cue === 'summon' ? maleHi[0] : maleHi[1];
      }
      if (hiVoices.length > 1) {
        return cue === 'summon' ? hiVoices[0] : hiVoices[1];
      }
      return maleHi[0] ?? hiVoices[0];
    }

    const inVoices = voices.filter((v) => /en-IN|mr-IN|gu-IN|sa-IN/i.test(v.lang));
    if (inVoices.length > 0) {
      const maleIn = inVoices.find((v) =>
        /male|rishi|hemant|prabhat|madhur/i.test(v.name)
      );
      return maleIn ?? inVoices[0];
    }

    return (
      voices.find((v) => /male|daniel|david|alex/i.test(v.name)) || voices[0]
    );
  }

  private speakHindiVoice(
    text: string,
    pitch: number,
    rate: number,
    cue: 'summon' | 'release'
  ): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      synth.cancel();

      const speakNow = (voices: SpeechSynthesisVoice[]) => {
        if (this.muted) return;
        if (synth.paused) synth.resume();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = BRAHMASTRA_MANTRA_CONFIG.lang;
        utter.pitch = pitch;
        utter.rate = rate;
        utter.volume = BRAHMASTRA_MANTRA_CONFIG.volume;
        if (voices.length > 0) {
          const chosen = this.pickHindiVoice(voices, cue);
          if (chosen) {
            utter.voice = chosen;
            utter.lang = /^hi/i.test(chosen.lang) ? chosen.lang : 'hi-IN';
          }
        }
        utter.onerror = () => {
          this.brahmaVoiceActiveUntilMs = 0;
        };
        synth.speak(utter);
      };

      const initialVoices = synth.getVoices();
      const usableVoices = initialVoices && initialVoices.length > 0 ? initialVoices : this.cachedVoices;
      if (usableVoices.length > 0) {
        this.cachedVoices = usableVoices;
        speakNow(usableVoices);
        return;
      }

      // Some browsers load Hindi voices asynchronously on first access
      let handled = false;
      const onVoices = () => {
        if (handled) return;
        handled = true;
        synth.removeEventListener?.('voiceschanged', onVoices);
        speakNow(synth.getVoices());
      };
      synth.addEventListener?.('voiceschanged', onVoices);
      window.setTimeout(() => {
        if (!handled) {
          handled = true;
          synth.removeEventListener?.('voiceschanged', onVoices);
          speakNow(synth.getVoices());
        }
      }, 220);
    } catch {
      // Shankh + Vedic drone already plays if SpeechSynthesis is blocked
    }
  }

  private async fetchNpcVoiceRaw(lineId: string): Promise<ArrayBuffer | null> {
    const cached = this.npcVoiceRaw.get(lineId);
    if (cached) return cached;
    const now = Date.now();
    if (now < this.getStoredTtsRetryAt()) return null;
    const retryAt = this.npcVoiceRetryAt.get(lineId) ?? 0;
    if (now < retryAt) return null;
    if (typeof fetch !== 'function') return null;

    try {
      const res = await fetch(`/api/audio/npc/${encodeURIComponent(lineId)}`);
      if (this.noteTtsCooldownFromResponse(res)) {
        return null;
      }
      if (!res.ok) {
        this.npcVoiceRetryAt.set(lineId, Date.now() + 60_000);
        return null;
      }
      const ct = res.headers.get('Content-Type') ?? '';
      if (ct && !ct.toLowerCase().startsWith('audio/')) {
        this.npcVoiceRetryAt.set(lineId, Date.now() + 60_000);
        return null;
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength < 64) {
        this.npcVoiceRetryAt.set(lineId, Date.now() + 60_000);
        return null;
      }
      this.npcVoiceRaw.set(lineId, arr);
      return arr;
    } catch {
      this.npcVoiceRetryAt.set(lineId, Date.now() + 60_000);
      return null;
    }
  }

  private loadNpcVoiceBuffer(
    lineId: string,
    ctx: AudioContext
  ): Promise<AudioBuffer | null> {
    const cached = this.npcVoiceBuffers.get(lineId);
    if (cached) return Promise.resolve(cached);
    const existing = this.npcVoiceInflight.get(lineId);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const raw = await this.fetchNpcVoiceRaw(lineId);
        if (!raw) return null;
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.npcVoiceBuffers.set(lineId, decoded);
        return decoded;
      } catch {
        this.npcVoiceRetryAt.set(lineId, Date.now() + 60_000);
        return null;
      } finally {
        this.npcVoiceInflight.delete(lineId);
      }
    })();

    this.npcVoiceInflight.set(lineId, promise);
    return promise;
  }

  private pickNpcFallbackHindiVoice(
    voices: SpeechSynthesisVoice[],
    gender: 'female' | 'child' | 'male'
  ): SpeechSynthesisVoice | undefined {
    const hiVoices = voices.filter((v) => /^hi(-|_|$)/i.test(v.lang));
    const pool =
      hiVoices.length > 0
        ? hiVoices
        : voices.filter((v) => /en-IN|mr-IN|gu-IN|sa-IN/i.test(v.lang));
    if (pool.length === 0) return voices[0];

    if (gender === 'female' || gender === 'child') {
      const fem = pool.find((v) =>
        /female|swara|heera|kalpana|lekha|veena|neerja|priya|aditi|kavya|google.*हिन्दी/i.test(
          v.name
        )
      );
      return fem ?? pool[0];
    }

    const male = pool.find((v) =>
      /male|madhur|hemant|prabhat|rishi|dev|surya|arjun/i.test(v.name)
    );
    return male ?? pool[0];
  }

  private speakNpcHindiFallback(
    line: NpcVoiceLine,
    volume: number,
    onCaptionStart?: () => void
  ): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (this.muted || Date.now() < this.brahmaVoiceActiveUntilMs) return;

    const persona = NPC_VOICE_PERSONAS[line.role];
    this.npcVoiceActiveUntilMs = Date.now() + 3400;
    onCaptionStart?.();

    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      synth.cancel();

      const speakNow = (voices: SpeechSynthesisVoice[]) => {
        if (this.muted || Date.now() < this.brahmaVoiceActiveUntilMs) return;
        if (synth.paused) synth.resume();
        const utter = new SpeechSynthesisUtterance(line.hindiText);
        utter.lang = 'hi-IN';
        utter.pitch = persona.fallbackPitch;
        utter.rate = persona.fallbackRate;
        utter.volume = Math.max(0.25, Math.min(1.0, volume));
        if (voices.length > 0) {
          const chosen = this.pickNpcFallbackHindiVoice(
            voices,
            persona.fallbackGender
          );
          if (chosen) {
            utter.voice = chosen;
            utter.lang = /^hi/i.test(chosen.lang) ? chosen.lang : 'hi-IN';
          }
        }
        utter.onend = () => {
          this.npcVoiceActiveUntilMs = 0;
        };
        utter.onerror = () => {
          this.npcVoiceActiveUntilMs = 0;
        };
        synth.speak(utter);
      };

      const initialVoices = synth.getVoices();
      const usableVoices = initialVoices && initialVoices.length > 0 ? initialVoices : this.cachedVoices;
      if (usableVoices.length > 0) {
        this.cachedVoices = usableVoices;
        speakNow(usableVoices);
        return;
      }

      let handled = false;
      const onVoices = () => {
        if (handled) return;
        handled = true;
        synth.removeEventListener?.('voiceschanged', onVoices);
        speakNow(synth.getVoices());
      };
      synth.addEventListener?.('voiceschanged', onVoices);
      window.setTimeout(() => {
        if (!handled) {
          handled = true;
          synth.removeEventListener?.('voiceschanged', onVoices);
          speakNow(synth.getVoices());
        }
      }, 180);
    } catch {
      this.npcVoiceActiveUntilMs = 0;
    }
  }

  private playNpcVoiceBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    volume: number
  ): void {
    this.stopActiveNpcVoice();
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.18, Math.min(1.0, volume * 0.9));

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'highpass';
    airFilter.frequency.value = 110;

    src.connect(airFilter);
    airFilter.connect(gain);
    gain.connect(out);

    this.activeNpcVoiceSrc = src;
    this.npcVoiceActiveUntilMs = Date.now() + Math.ceil(buffer.duration * 1000) + 180;
    src.onended = () => {
      if (this.activeNpcVoiceSrc === src) {
        this.activeNpcVoiceSrc = null;
        this.npcVoiceActiveUntilMs = 0;
      }
    };
    src.start(now);
  }

  /**
   * Speaks any Ayodhya NPC line in natural Hindi via cached server Gemini TTS,
   * seamlessly falling back to role-tuned browser hi-IN SpeechSynthesis.
   */
  public playNpcHindiVoice(
    line: NpcVoiceLine,
    volume = 0.95,
    forceInterrupt = false,
    onCaptionStart?: () => void
  ): boolean {
    if (typeof window === 'undefined') return false;
    const nowMs = Date.now();
    if (nowMs < this.brahmaVoiceActiveUntilMs) return false;
    if (!forceInterrupt && nowMs < this.npcVoiceActiveUntilMs) return false;

    if (this.muted) {
      // Still show subtle Devanagari caption when muted so manual talk stays responsive
      if (forceInterrupt) {
        onCaptionStart?.();
      }
      return false;
    }

    const ctx = this.getContext();
    const cached = ctx ? this.npcVoiceBuffers.get(line.id) : undefined;
    if (ctx && cached) {
      this.playNpcVoiceBuffer(ctx, cached, volume);
      onCaptionStart?.();
      return true;
    }

    // Play a soft gentle greeting chime on manual Tap to Talk so stripped mobile WebViews
    // always produce crisp audible feedback even when no OS TTS pack is installed.
    if (ctx && forceInterrupt) {
      const now = ctx.currentTime;
      const persona = NPC_VOICE_PERSONAS[line.role];
      const baseFreq = persona.fallbackGender === 'female' ? 520 : persona.fallbackGender === 'child' ? 620 : 340;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.24, now + 0.14);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.getOutputNode(ctx, true));
      osc.start(now);
      osc.stop(now + 0.26);
    }

    if (ctx && forceInterrupt) {
      // On manual Tap to Talk, speak IMMEDIATELY inside the user gesture stack so
      // Android Chrome & iOS Safari never block speechSynthesis after an async fetch!
      this.speakNpcHindiFallback(line, volume, onCaptionStart);
      void this.loadNpcVoiceBuffer(line.id, ctx);
      return true;
    }

    if (ctx) {
      // Optimistically reserve channel briefly so overlapping auto-greets don't stack
      this.npcVoiceActiveUntilMs = nowMs + 2800;
      onCaptionStart?.();
      void this.loadNpcVoiceBuffer(line.id, ctx).then((decoded) => {
        if (this.muted || Date.now() < this.brahmaVoiceActiveUntilMs) return;
        if (decoded) {
          this.playNpcVoiceBuffer(ctx, decoded, volume);
        } else {
          this.speakNpcHindiFallback(line, volume);
        }
      });
      return true;
    }

    this.speakNpcHindiFallback(line, volume, onCaptionStart);
    return true;
  }

  /** Soft gentle cow moo (dual-formant rising/falling vocalization). */
  public playCowMoo(volume = 0.7): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0.02, Math.min(1.0, volume));
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(152, now + 0.35);
    osc.frequency.linearRampToValueAtTime(138, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(102, now + 1.45);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = 3.5;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(340, now);
    f1.frequency.linearRampToValueAtTime(480, now + 0.4);
    f1.frequency.linearRampToValueAtTime(290, now + 1.4);
    f1.Q.value = 3.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * vol, now + 0.16);
    gain.gain.setValueAtTime(0.16 * vol, now + 0.92);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

    osc.connect(f1);
    f1.connect(gain);
    gain.connect(out);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.54);
    lfo.stop(now + 1.54);
  }

  /** Deep resonant buffalo bellow/grunt. */
  public playBuffaloBellow(volume = 0.7): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0.02, Math.min(1.0, volume));
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(76, now);
    osc.frequency.linearRampToValueAtTime(98, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(64, now + 1.15);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, now);
    lp.frequency.linearRampToValueAtTime(420, now + 0.3);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.1);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24 * vol, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  /** Playful vibrato goat bleat ("meh-eh-eh"). */
  public playGoatBleat(volume = 0.65): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0.02, Math.min(1.0, volume));
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(395, now + 0.15);
    osc.frequency.linearRampToValueAtTime(310, now + 0.72);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 18.5;
    vibGain.gain.value = 26;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.value = 4.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.06);
    gain.gain.setValueAtTime(0.12 * vol, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    osc.start(now);
    vib.start(now);
    osc.stop(now + 0.8);
    vib.stop(now + 0.8);
  }

  /** Heavy metallic golden Gada mace slam for boss fights & Viradha KO. */
  public playGadaHeavySlam(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);
    pulseAndroidHaptic(65, 220);

    const boom = ctx.createOscillator();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(165, now);
    boom.frequency.exponentialRampToValueAtTime(36, now + 0.42);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.55, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    boom.connect(boomGain);
    boomGain.connect(out);
    boom.start(now);
    boom.stop(now + 0.48);

    const clang = ctx.createOscillator();
    clang.type = 'square';
    clang.frequency.setValueAtTime(420, now);
    clang.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 2.5;
    const clangGain = ctx.createGain();
    clangGain.gain.setValueAtTime(0.22, now);
    clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    clang.connect(bp);
    bp.connect(clangGain);
    clangGain.connect(out);
    clang.start(now);
    clang.stop(now + 0.26);
  }

  /** Heavy air-slicing whoosh when a colossal Gada or hero lunge swings. */
  public playGadaWhoosh(pitch = 1.0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);
    const buffer = this.getNoiseBuffer(ctx);
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(190 * pitch, now);
    bp.frequency.exponentialRampToValueAtTime(640 * pitch, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(140 * pitch, now + 0.34);
    bp.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.38);
  }

  /** Visceral bone-thud punch / shove impact for hand-to-hand Viradha combat. */
  public playHeavyPunchImpact(strength = 1.0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);
    pulseAndroidHaptic(Math.round(55 * strength), Math.min(255, Math.round(210 * strength)));

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.62 * Math.min(1.3, strength), now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.22);

    const buffer = this.getNoiseBuffer(ctx);
    if (buffer) {
      const slap = ctx.createBufferSource();
      slap.buffer = buffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, now);
      bp.Q.value = 1.1;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.38 * Math.min(1.2, strength), now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      slap.connect(bp);
      bp.connect(sg);
      sg.connect(out);
      slap.start(now);
      slap.stop(now + 0.12);
    }
  }

  /** Deep monstrous Rakshasa war roar / pain bellow synthesized via formant sawtooth + noise. */
  public playViradhaRoar(intensity = 1.0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);

    const dur = 0.72 + intensity * 0.35;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(98, now);
    osc1.frequency.linearRampToValueAtTime(126, now + 0.14);
    osc1.frequency.exponentialRampToValueAtTime(52, now + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(50, now);
    osc2.frequency.exponentialRampToValueAtTime(34, now + dur);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(380, now);
    formant.frequency.linearRampToValueAtTime(620, now + 0.2);
    formant.frequency.exponentialRampToValueAtTime(240, now + dur);
    formant.Q.value = 2.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.46 * Math.min(1.25, intensity), now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(formant);
    osc2.connect(formant);
    formant.connect(gain);
    gain.connect(out);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);

    // Growl grit noise layer
    const buffer = this.getNoiseBuffer(ctx);
    if (buffer) {
      const n = ctx.createBufferSource();
      n.buffer = buffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.08);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(out);
      n.start(now);
      n.stop(now + dur);
    }
  }

  /** Dramatic voiced battle argument / shout lines (Viradha, Lord Ram, Lakshman, Guards). */
  public playCombatDialogue(
    speaker: 'VIRADHA' | 'RAM' | 'LAKSHMAN' | 'GUARD',
    text: string
  ): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) {
        // Don't interrupt high-priority Brahma speech; only swap overlapping combat shouts
        if (Date.now() < this.brahmaVoiceActiveUntilMs) return;
        synth.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'hi-IN';
      if (speaker === 'VIRADHA') {
        utter.pitch = 0.42;
        utter.rate = 0.88;
        utter.volume = 0.95;
      } else if (speaker === 'GUARD') {
        utter.pitch = 0.62;
        utter.rate = 1.02;
        utter.volume = 0.85;
      } else if (speaker === 'LAKSHMAN') {
        utter.pitch = 1.04;
        utter.rate = 1.08;
        utter.volume = 0.92;
      } else {
        utter.pitch = 0.86;
        utter.rate = 0.96;
        utter.volume = 0.95;
      }
      const hiVoice = this.cachedVoices.find((v) => /hi[-_]IN/i.test(v.lang));
      if (hiVoice) utter.voice = hiVoice;
      synth.speak(utter);
    } catch {
      // Safe fallback when speechSynthesis is restricted on a device
    }
  }

  /** Thunderous earth-splitting crack & rumble when hero opens the pit. */
  public playGroundCrackImpact(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);
    pulseAndroidHaptic(110, 255);

    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 1.15);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(280, now);
    lp.frequency.exponentialRampToValueAtTime(65, now + 1.1);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.6, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    sub.connect(lp);
    lp.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 1.28);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nbp = ctx.createBiquadFilter();
    nbp.type = 'bandpass';
    nbp.frequency.setValueAtTime(520, now);
    nbp.frequency.exponentialRampToValueAtTime(140, now + 0.9);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.36, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    noise.connect(nbp);
    nbp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 1.05);
  }

  /** Massive sliding stone & soil thud when hero kicks the pit closed. */
  public playPitSealBoom(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx, true);
    pulseAndroidHaptic(90, 240);

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(118, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.65);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.65, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    thud.connect(tGain);
    tGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.74);

    const slide = ctx.createBufferSource();
    slide.buffer = this.getNoiseBuffer(ctx);
    const slp = ctx.createBiquadFilter();
    slp.type = 'lowpass';
    slp.frequency.setValueAtTime(640, now);
    slp.frequency.exponentialRampToValueAtTime(110, now + 0.58);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.32, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    slide.connect(slp);
    slp.connect(sGain);
    sGain.connect(out);
    slide.start(now);
    slide.stop(now + 0.65);
  }

  /** Speaks Lord Brahma's divine Hindi revelation (or urgent Rishi plea) with sacred chime drone. */
  public speakDivineHindiVoice(
    text: string,
    opts?: { divineDrone?: boolean; pitch?: number; rate?: number; onEnd?: () => void }
  ): void {
    if (typeof window === 'undefined') {
      opts?.onEnd?.();
      return;
    }
    const ctx = this.getContext();
    if (ctx && opts?.divineDrone) {
      this.playConchShankhAndOmDrone(ctx);
    }

    let ended = false;
    const finishOnce = () => {
      if (ended) return;
      ended = true;
      opts?.onEnd?.();
    };

    if (this.muted || !('speechSynthesis' in window)) {
      window.setTimeout(finishOnce, 4500);
      return;
    }

    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      synth.cancel();

      const speakNow = (voices: SpeechSynthesisVoice[]) => {
        if (this.muted) {
          finishOnce();
          return;
        }
        if (synth.paused) synth.resume();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'hi-IN';
        utter.pitch = opts?.pitch ?? 0.72;
        utter.rate = opts?.rate ?? 0.86;
        utter.volume = 1.0;
        if (voices.length > 0) {
          const chosen = this.pickHindiVoice(voices, 'summon');
          if (chosen) {
            utter.voice = chosen;
            utter.lang = /^hi/i.test(chosen.lang) ? chosen.lang : 'hi-IN';
          }
        }
        utter.onend = finishOnce;
        utter.onerror = finishOnce;
        synth.speak(utter);
      };

      const initialVoices = synth.getVoices();
      const usableVoices = initialVoices && initialVoices.length > 0 ? initialVoices : this.cachedVoices;
      if (usableVoices.length > 0) {
        this.cachedVoices = usableVoices;
        speakNow(usableVoices);
      } else {
        window.setTimeout(() => speakNow(synth.getVoices()), 180);
      }
      // Guarantee cinematic never hangs on silent devices without OS TTS packs
      window.setTimeout(finishOnce, 12500);
    } catch {
      window.setTimeout(finishOnce, 4500);
    }
  }

  /**
   * Expressive procedural horse neigh/whinny using dual formant bandpass filters,
   * vibrato-modulated equine vocal harmonics, and a soft breathy nostril tail.
   */
  public playHorseNeigh(volume = 1.0, haptic = false): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastHorseCallMs < 650) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastHorseCallMs = nowMs;
    const vol = Math.max(0.02, Math.min(1.2, volume));
    if (haptic && vol >= 0.5) {
      pulseAndroidHaptic(36, 130);
    }

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const dur = 1.18 + Math.random() * 0.22;

    // Master envelope
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.18 * vol, now + 0.09);
    master.gain.setValueAtTime(0.16 * vol, now + dur * 0.28);
    master.gain.exponentialRampToValueAtTime(0.095 * vol, now + dur * 0.62);
    master.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    master.connect(out);

    // Primary equine vocal oscillators (slightly detuned for organic richness)
    const carrier1 = ctx.createOscillator();
    carrier1.type = 'sawtooth';
    const carrier2 = ctx.createOscillator();
    carrier2.type = 'triangle';
    const pitchBase = 520 + Math.random() * 90;
    carrier1.frequency.setValueAtTime(pitchBase * 0.72, now);
    carrier1.frequency.exponentialRampToValueAtTime(pitchBase * 1.48, now + 0.14);
    carrier1.frequency.exponentialRampToValueAtTime(pitchBase * 1.12, now + dur * 0.45);
    carrier1.frequency.exponentialRampToValueAtTime(pitchBase * 0.58, now + dur * 0.92);

    carrier2.frequency.setValueAtTime(pitchBase * 1.44, now);
    carrier2.frequency.exponentialRampToValueAtTime(pitchBase * 2.94, now + 0.14);
    carrier2.frequency.exponentialRampToValueAtTime(pitchBase * 2.22, now + dur * 0.45);
    carrier2.frequency.exponentialRampToValueAtTime(pitchBase * 1.15, now + dur * 0.92);

    // Characteristic rapid whinny vibrato / vocal fold tremor (17-22 Hz)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(18 + Math.random() * 3.5, now);
    lfo.frequency.linearRampToValueAtTime(13.5, now + dur);
    lfoGain.gain.setValueAtTime(22, now);
    lfoGain.gain.linearRampToValueAtTime(52, now + 0.22);
    lfoGain.gain.exponentialRampToValueAtTime(18, now + dur);
    lfo.connect(lfoGain);
    lfoGain.connect(carrier1.frequency);
    lfoGain.connect(carrier2.frequency);

    // Dual nasal formant bandpass filters
    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.Q.value = 4.2;
    formant1.frequency.setValueAtTime(860, now);
    formant1.frequency.exponentialRampToValueAtTime(1720, now + 0.16);
    formant1.frequency.exponentialRampToValueAtTime(640, now + dur);

    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.Q.value = 5.0;
    formant2.frequency.setValueAtTime(2150, now);
    formant2.frequency.exponentialRampToValueAtTime(3250, now + 0.18);
    formant2.frequency.exponentialRampToValueAtTime(1280, now + dur);

    const mix2 = ctx.createGain();
    mix2.gain.value = 0.48;

    carrier1.connect(formant1);
    carrier2.connect(mix2);
    mix2.connect(formant2);
    carrier1.connect(formant2);

    formant1.connect(master);
    formant2.connect(master);

    // Breathy airy snort layer mixed into the upper harmonics
    const breathSrc = ctx.createBufferSource();
    breathSrc.buffer = this.getNoiseBuffer(ctx);
    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.Q.value = 2.0;
    breathFilter.frequency.setValueAtTime(1800, now);
    breathFilter.frequency.exponentialRampToValueAtTime(920, now + dur);
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.06 * vol, now);
    breathGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    breathSrc.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(out);

    carrier1.start(now);
    carrier2.start(now);
    lfo.start(now);
    breathSrc.start(now);
    carrier1.stop(now + dur + 0.04);
    carrier2.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);
    breathSrc.stop(now + dur + 0.04);
  }

  /**
   * Soft fluttering horse nostril snort / whicker for idle steeds or auto-drive cue.
   */
  public playHorseSnort(volume = 1.0): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastHorseCallMs < 480) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastHorseCallMs = nowMs;
    const vol = Math.max(0.02, Math.min(1.1, volume));
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const dur = 0.42;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + dur);

    // Lip-flutter amplitude modulation (~24 Hz)
    const flutterOsc = ctx.createOscillator();
    flutterOsc.type = 'sine';
    flutterOsc.frequency.value = 24;
    const flutterAmp = ctx.createGain();
    flutterAmp.gain.value = 0.048 * vol;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.095 * vol, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    flutterOsc.connect(flutterAmp);
    flutterAmp.connect(env.gain);

    src.connect(bp);
    bp.connect(env);
    env.connect(out);
    src.start(now);
    flutterOsc.start(now);
    src.stop(now + dur + 0.03);
    flutterOsc.stop(now + dur + 0.03);
  }

  /**
   * Rhythmic clip-clop horse hoof impact scaled by movement speed.
   */
  public playHorseHoofStep(speedNorm = 0.5, volume = 1.0): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spd = Math.max(0.15, Math.min(1.25, speedNorm));
    const vol = Math.max(0.02, Math.min(1.1, volume)) * (0.55 + spd * 0.45);
    const pitchJitter = 0.9 + Math.random() * 0.22;

    // Hollow cup-like hoof knock
    const pop = ctx.createOscillator();
    const popFilter = ctx.createBiquadFilter();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime((240 + spd * 90) * pitchJitter, now);
    pop.frequency.exponentialRampToValueAtTime(88 * pitchJitter, now + 0.055);
    popFilter.type = 'bandpass';
    popFilter.frequency.value = (760 + spd * 260) * pitchJitter;
    popFilter.Q.value = 3.2;
    popGain.gain.setValueAtTime(0.11 * vol, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    pop.connect(popFilter);
    popFilter.connect(popGain);
    popGain.connect(out);
    pop.start(now);
    pop.stop(now + 0.075);

    // Grit/earth slap transient
    const grit = ctx.createBufferSource();
    grit.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (1350 + spd * 450) * pitchJitter;
    bp.Q.value = 1.4;
    const gritGain = ctx.createGain();
    gritGain.gain.setValueAtTime(0.07 * vol, now);
    gritGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    grit.connect(bp);
    bp.connect(gritGain);
    gritGain.connect(out);
    grit.start(now, Math.random() * 0.8, 0.06);
  }

  /**
   * Commanding royal war-elephant trumpet with brassy trunk harmonics,
   * rising-falling pitch arc, warble vibrato, sub chest resonance, and courtyard echo.
   */
  public playElephantTrumpet(volume = 1.0, haptic = false): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastElephantCallMs < 900) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastElephantCallMs = nowMs;
    const vol = Math.max(0.02, Math.min(1.2, volume));
    if (haptic && vol >= 0.5) {
      pulseAndroidHaptic(65, 195);
    }

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const dur = 1.48 + Math.random() * 0.25;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.001, now);
    bus.gain.linearRampToValueAtTime(0.24 * vol, now + 0.14);
    bus.gain.setValueAtTime(0.22 * vol, now + dur * 0.36);
    bus.gain.exponentialRampToValueAtTime(0.11 * vol, now + dur * 0.72);
    bus.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    // Subtle open-courtyard echo
    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = 0.22;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 1400;
    const echoWet = ctx.createGain();
    echoWet.gain.value = 0.24;
    bus.connect(out);
    bus.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(echoWet);
    echoWet.connect(out);

    // Detuned brassy trunk oscillators
    const base = 265 + Math.random() * 35;
    const horn1 = ctx.createOscillator();
    horn1.type = 'sawtooth';
    const horn2 = ctx.createOscillator();
    horn2.type = 'sawtooth';
    horn2.detune.value = 16;

    horn1.frequency.setValueAtTime(base * 0.88, now);
    horn1.frequency.exponentialRampToValueAtTime(base * 2.28, now + 0.24);
    horn1.frequency.exponentialRampToValueAtTime(base * 1.92, now + dur * 0.56);
    horn1.frequency.exponentialRampToValueAtTime(base * 1.24, now + dur);

    horn2.frequency.setValueAtTime(base * 0.88, now);
    horn2.frequency.exponentialRampToValueAtTime(base * 2.28, now + 0.24);
    horn2.frequency.exponentialRampToValueAtTime(base * 1.92, now + dur * 0.56);
    horn2.frequency.exponentialRampToValueAtTime(base * 1.24, now + dur);

    // Expressive trunk warble vibrato
    const vibrato = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vibrato.type = 'sine';
    vibrato.frequency.setValueAtTime(11.5, now);
    vibrato.frequency.linearRampToValueAtTime(7.5, now + dur);
    vibGain.gain.setValueAtTime(10, now);
    vibGain.gain.linearRampToValueAtTime(28, now + 0.35);
    vibGain.gain.exponentialRampToValueAtTime(9, now + dur);
    vibrato.connect(vibGain);
    vibGain.connect(horn1.frequency);
    vibGain.connect(horn2.frequency);

    // Nasal horn resonant filter sweep
    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = 'bandpass';
    hornFilter.Q.value = 3.4;
    hornFilter.frequency.setValueAtTime(640, now);
    hornFilter.frequency.exponentialRampToValueAtTime(1620, now + 0.26);
    hornFilter.frequency.exponentialRampToValueAtTime(840, now + dur);

    const hornBright = ctx.createBiquadFilter();
    hornBright.type = 'peaking';
    hornBright.frequency.value = 1150;
    hornBright.gain.value = 6.5;

    horn1.connect(hornFilter);
    horn2.connect(hornFilter);
    hornFilter.connect(hornBright);
    hornBright.connect(bus);

    // Massive chest/sub layer grounding the trumpet
    const chest = ctx.createOscillator();
    const chestGain = ctx.createGain();
    chest.type = 'triangle';
    chest.frequency.setValueAtTime(92, now);
    chest.frequency.exponentialRampToValueAtTime(142, now + 0.24);
    chest.frequency.exponentialRampToValueAtTime(76, now + dur);
    chestGain.gain.setValueAtTime(0.001, now);
    chestGain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.14);
    chestGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    chest.connect(chestGain);
    chestGain.connect(out);

    // Trunk air blast noise
    const air = ctx.createBufferSource();
    air.buffer = this.getNoiseBuffer(ctx);
    const airBp = ctx.createBiquadFilter();
    airBp.type = 'bandpass';
    airBp.Q.value = 1.8;
    airBp.frequency.setValueAtTime(980, now);
    airBp.frequency.exponentialRampToValueAtTime(1480, now + 0.28);
    airBp.frequency.exponentialRampToValueAtTime(680, now + dur);
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.001, now);
    airGain.gain.linearRampToValueAtTime(0.095 * vol, now + 0.12);
    airGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    air.connect(airBp);
    airBp.connect(airGain);
    airGain.connect(out);

    horn1.start(now);
    horn2.start(now);
    vibrato.start(now);
    chest.start(now);
    air.start(now);
    horn1.stop(now + dur + 0.05);
    horn2.stop(now + dur + 0.05);
    vibrato.stop(now + dur + 0.05);
    chest.stop(now + dur + 0.05);
    air.stop(now + dur + 0.05);
  }

  /**
   * Deep warm elephant chest rumble for idle elephants nearby or calm motion cues.
   */
  public playElephantRumble(volume = 1.0): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastElephantCallMs < 850) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastElephantCallMs = nowMs;
    const vol = Math.max(0.02, Math.min(1.1, volume));
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const dur = 1.05;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.linearRampToValueAtTime(42, now + dur);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(34, now);
    sub.frequency.linearRampToValueAtTime(28, now + dur);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 145;

    const am = ctx.createOscillator();
    am.type = 'sine';
    am.frequency.value = 14;
    const amGain = ctx.createGain();
    amGain.gain.value = 0.05 * vol;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.18 * vol, now + 0.16);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);
    am.connect(amGain);
    amGain.connect(env.gain);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(env);
    env.connect(out);
    osc.start(now);
    sub.start(now);
    am.start(now);
    osc.stop(now + dur + 0.04);
    sub.stop(now + dur + 0.04);
    am.stop(now + dur + 0.04);
  }

  /**
   * Heavy earth-shaking elephant footstep thump.
   */
  public playElephantFootstep(speedNorm = 0.5, volume = 1.0, haptic = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const spd = Math.max(0.2, Math.min(1.2, speedNorm));
    const vol = Math.max(0.02, Math.min(1.2, volume)) * (0.68 + spd * 0.32);
    if (haptic && vol >= 0.45) {
      pulseAndroidHaptic(18, 85);
    }

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(92, now);
    thud.frequency.exponentialRampToValueAtTime(30, now + 0.19);
    thudGain.gain.setValueAtTime(0.22 * vol, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.24);

    const earth = ctx.createBufferSource();
    earth.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    const earthGain = ctx.createGain();
    earthGain.gain.setValueAtTime(0.11 * vol, now);
    earthGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    earth.connect(lp);
    lp.connect(earthGain);
    earthGain.connect(out);
    earth.start(now, Math.random() * 0.6, 0.19);
  }

  public playBirdChirp(volume = 0.6): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastBirdCallMs < 2400) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastBirdCallMs = nowMs;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const vol = Math.max(0.02, Math.min(0.9, volume)) * 0.045;
    const notes = [2450, 3180, 2720, 3550];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t0 + 0.055);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.075);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.082);
    });
  }

  public playDoveCoo(volume = 0.55): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastBirdCallMs < 2800) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastBirdCallMs = nowMs;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const vol = Math.max(0.02, Math.min(0.9, volume)) * 0.06;
    [0, 0.34, 0.72].forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const base = idx === 1 ? 515 : 465;
      osc.frequency.setValueAtTime(base * 0.92, t0);
      osc.frequency.exponentialRampToValueAtTime(base, t0 + 0.08);
      osc.frequency.exponentialRampToValueAtTime(base * 0.85, t0 + 0.28);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.3);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.32);
    });
  }

  public playPeacockCall(volume = 0.55): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastBirdCallMs < 3500) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastBirdCallMs = nowMs;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const vol = Math.max(0.02, Math.min(0.9, volume)) * 0.055;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.72);
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    bp.Q.value = 3.6;
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.76);
    osc.connect(bp);
    bp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playEagleCry(volume = 0.45): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastBirdCallMs < 3500) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastBirdCallMs = nowMs;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const vol = Math.max(0.02, Math.min(0.85, volume)) * 0.04;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(2650, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(1580, now + 0.65);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.68);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  private blizzardWindSource: AudioBufferSourceNode | null = null;
  private blizzardWindGain: GainNode | null = null;
  private blizzardWindFilter: BiquadFilterNode | null = null;
  private lastThunderMs = 0;

  /**
   * Smooth procedural blizzard wind rush that fades gently in and out as the hero enters/exits the Southern Himalayas.
   */
  public setBlizzardWind(intensity: number): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (clamped < 0.01) {
      if (this.blizzardWindGain) {
        const ctx = this.getContext();
        if (ctx) {
          this.blizzardWindGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35);
        }
      }
      return;
    }

    const ctx = this.getContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);

    if (!this.blizzardWindSource || !this.blizzardWindGain || !this.blizzardWindFilter) {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 380;
      bp.Q.value = 1.6;

      const g = ctx.createGain();
      g.gain.value = 0.0001;

      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start();

      this.blizzardWindSource = src;
      this.blizzardWindFilter = bp;
      this.blizzardWindGain = g;
    }

    const t = ctx.currentTime;
    const targetGain = 0.0001 + clamped * 0.14;
    const howlFreq = 260 + clamped * 280 + Math.sin(t * 0.85) * 110;
    this.blizzardWindGain.gain.setTargetAtTime(targetGain, t, 0.25);
    this.blizzardWindFilter.frequency.setTargetAtTime(Math.max(140, howlFreq), t, 0.2);
  }

  /**
   * Loud crackling Himalayan lightning bolt followed by a rolling booming thunderclap.
   */
  public playThunderCrack(volume = 0.9): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastThunderMs < 1100) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.lastThunderMs = nowMs;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const vol = Math.max(0.08, Math.min(1.0, volume));
    if (vol >= 0.45) {
      pulseAndroidHaptic(45, 160);
    }

    // 1. Sharp overhead lightning snap / crack
    const crack = ctx.createBufferSource();
    crack.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1650, now);
    hp.frequency.exponentialRampToValueAtTime(320, now + 0.28);
    hp.Q.value = 0.7;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, now);
    crackGain.gain.linearRampToValueAtTime(0.38 * vol, now + 0.012);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    crack.connect(hp);
    hp.connect(crackGain);
    crackGain.connect(out);
    crack.start(now, Math.random() * 0.3, 0.38);

    // 2. Deep roaring sub-bass rumble echoing across the mountain valleys
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(62, now + 2.8);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, now);
    rumbleGain.gain.linearRampToValueAtTime(0.46 * vol, now + 0.09);
    rumbleGain.gain.exponentialRampToValueAtTime(0.18 * vol, now + 0.85);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 3.1);
    rumble.connect(lp);
    lp.connect(rumbleGain);
    rumbleGain.connect(out);
    rumble.start(now, Math.random() * 0.4, 3.2);

    // 3. Sub-bass chest thump
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(68, now + 0.03);
    sub.frequency.exponentialRampToValueAtTime(26, now + 1.1);
    subGain.gain.setValueAtTime(0.001, now + 0.03);
    subGain.gain.linearRampToValueAtTime(0.28 * vol, now + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now + 0.03);
    sub.stop(now + 1.3);
  }

  private mantraOscs: OscillatorNode[] | null = null;
  private mantraGain: GainNode | null = null;

  /**
   * Gentle divine Om / Vedic mantra chanting resonance fading in near meditating Rishimuni sages.
   */
  public setMantraChant(intensity: number): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (clamped < 0.01) {
      if (this.mantraGain) {
        const ctx = this.getContext();
        if (ctx) this.mantraGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.45);
      }
      return;
    }

    const ctx = this.getContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);

    if (!this.mantraOscs || !this.mantraGain) {
      const master = ctx.createGain();
      master.gain.value = 0.0001;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      lp.Q.value = 2.2;

      master.connect(lp);
      lp.connect(out);

      // Sacred 136.1 Hz Om fundamental + fifth + octave gentle chorus
      const freqs = [136.1, 136.9, 204.15, 272.2];
      const types: OscillatorType[] = ['sine', 'triangle', 'sine', 'sine'];
      const gains = [0.42, 0.16, 0.22, 0.14];
      this.mantraOscs = freqs.map((f, i) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = types[i];
        osc.frequency.value = f;
        og.gain.value = gains[i];
        osc.connect(og);
        og.connect(master);
        osc.start();
        return osc;
      });
      this.mantraGain = master;
    }

    const t = ctx.currentTime;
    const breath = 0.72 + 0.28 * Math.sin(t * 0.9);
    this.mantraGain.gain.setTargetAtTime(0.0001 + clamped * 0.11 * breath, t, 0.35);
  }

  /**
   * Bright metallic Gold Mudra coin clink when buying or selling at Ayodhya bazaar shops.
   */
  public playCoinClink(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    [1980, 2640].forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t0 + 0.14);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }
}

export const soundEngine = new SoundEngine();

