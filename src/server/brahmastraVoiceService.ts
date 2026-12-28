import { GoogleGenAI } from '@google/genai';
import {
  getTtsRetryAfterSec,
  isRateLimitError,
  isTtsRateLimited,
  markTtsRateLimited,
  readCachedTtsWav,
  writeCachedTtsWav,
} from './ttsQuotaGuard.ts';

export type BrahmaVoiceCue = 'summon' | 'release';

type VoiceFetchResult =
  | { ok: true; wav: Buffer }
  | { ok: false; status: number; error: string; retryAfterSec?: number };

interface BrahmaCueSpec {
  text: string;
  voice: string;
  style: string;
  language: string;
}

const BRAHMA_VOICE_CUES: Record<BrahmaVoiceCue, BrahmaCueSpec> = {
  summon: {
    text: 'ॐ ब्रह्मास्त्राय नमः। हे ब्रह्मा देव के दिव्य अस्त्र, प्रकट हो।',
    voice: 'Charon',
    style:
      'Deep, resonant, commanding ancient Indian warrior-sage voice speaking pure Hindi with sacred gravity, slow deliberate cadence, and epic temple power.',
    language: 'hi-IN',
  },
  release: {
    text: 'ब्रह्मास्त्र! जागो, और अंधकार का नाश करो!',
    voice: 'Fenrir',
    style:
      'Thunderous, heroic Indian warrior commander shouting in clear authentic Hindi with fierce conviction and dramatic power.',
    language: 'hi-IN',
  },
};

// Module-scope v1beta client for Gemini TTS (per gemini-api speech_and_audio guidelines).
let audioAiClient: GoogleGenAI | null = null;
function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!audioAiClient) {
    audioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return audioAiClient;
}

const wavCache = new Map<BrahmaVoiceCue, Buffer>();
const inflightRequests = new Map<BrahmaVoiceCue, Promise<VoiceFetchResult>>();

export function isBrahmaVoiceCue(value: string): value is BrahmaVoiceCue {
  return value === 'summon' || value === 'release';
}

export async function getBrahmaVoiceWav(
  cue: BrahmaVoiceCue
): Promise<VoiceFetchResult> {
  const cached = wavCache.get(cue);
  if (cached) {
    return { ok: true, wav: cached };
  }

  const diskCached = readCachedTtsWav(`brahma_${cue}`);
  if (diskCached) {
    wavCache.set(cue, diskCached);
    return { ok: true, wav: diskCached };
  }

  if (isTtsRateLimited()) {
    return {
      ok: false,
      status: 429,
      error: 'TTS_RATE_LIMITED',
      retryAfterSec: getTtsRetryAfterSec(),
    };
  }

  const ai = getAudioAiClient();
  if (!ai) {
    return {
      ok: false,
      status: 503,
      error: 'TTS_KEY_UNAVAILABLE',
    };
  }

  let pending = inflightRequests.get(cue);
  if (!pending) {
    const spec = BRAHMA_VOICE_CUES[cue];
    pending = (async (): Promise<VoiceFetchResult> => {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: spec.text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: spec.style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: spec.language,
                voice: spec.voice,
              },
            ],
          },
          store: false,
        });

        const audio = interaction.output_audio;
        if (!audio?.data) {
          return {
            ok: false,
            status: 502,
            error: 'TTS_GENERATION_FAILED',
          };
        }
        const wavBuffer = Buffer.from(audio.data, 'base64');
        wavCache.set(cue, wavBuffer);
        writeCachedTtsWav(`brahma_${cue}`, wavBuffer);
        return { ok: true, wav: wavBuffer };
      } catch (err) {
        if (isRateLimitError(err)) {
          const retryAfterSec = markTtsRateLimited(err, 'brahmastraVoiceService');
          return {
            ok: false,
            status: 429,
            error: 'TTS_RATE_LIMITED',
            retryAfterSec,
          };
        }
        const msg = err instanceof Error ? err.message : 'TTS_GENERATION_FAILED';
        console.warn(`[brahmastraVoiceService] Failed to synthesize "${cue}": ${msg}`);
        return {
          ok: false,
          status: 502,
          error: 'TTS_GENERATION_FAILED',
        };
      }
    })();

    inflightRequests.set(cue, pending);
    pending.finally(() => {
      inflightRequests.delete(cue);
    });
  }

  return pending;
}
