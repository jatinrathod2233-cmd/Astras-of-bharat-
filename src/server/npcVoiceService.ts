import { GoogleGenAI } from '@google/genai';
import {
  getNpcVoiceLineById,
  NPC_VOICE_PERSONAS,
} from '../shared/npcVoices.ts';

import {
  getTtsRetryAfterSec,
  isRateLimitError,
  isTtsRateLimited,
  markTtsRateLimited,
  readCachedTtsWav,
  writeCachedTtsWav,
} from './ttsQuotaGuard.ts';

type VoiceFetchResult =
  | { ok: true; wav: Buffer }
  | { ok: false; status: number; error: string; retryAfterSec?: number };

// Module-scope v1beta client for Gemini TTS (per gemini-api speech_and_audio guidelines).
let npcAudioClient: GoogleGenAI | null = null;
function getNpcAudioClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!npcAudioClient) {
    npcAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return npcAudioClient;
}

const wavCache = new Map<string, Buffer>();
const inflightRequests = new Map<string, Promise<VoiceFetchResult>>();

export function isValidNpcVoiceLineId(lineId: string): boolean {
  return Boolean(getNpcVoiceLineById(lineId));
}

export async function getNpcVoiceWav(lineId: string): Promise<VoiceFetchResult> {
  const line = getNpcVoiceLineById(lineId);
  if (!line) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_NPC_LINE_ID',
    };
  }

  const cached = wavCache.get(line.id);
  if (cached) {
    return { ok: true, wav: cached };
  }

  const diskCached = readCachedTtsWav(`npc_${line.id}`);
  if (diskCached) {
    wavCache.set(line.id, diskCached);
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

  const ai = getNpcAudioClient();
  if (!ai) {
    return {
      ok: false,
      status: 503,
      error: 'TTS_KEY_UNAVAILABLE',
    };
  }

  let pending = inflightRequests.get(line.id);
  if (!pending) {
    const persona = NPC_VOICE_PERSONAS[line.role];
    pending = (async (): Promise<VoiceFetchResult> => {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: line.hindiText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: persona.style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'hi-IN',
                voice: persona.geminiVoice,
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
        wavCache.set(line.id, wavBuffer);
        writeCachedTtsWav(`npc_${line.id}`, wavBuffer);
        return { ok: true, wav: wavBuffer };
      } catch (err) {
        if (isRateLimitError(err)) {
          const retryAfterSec = markTtsRateLimited(err, 'npcVoiceService');
          return {
            ok: false,
            status: 429,
            error: 'TTS_RATE_LIMITED',
            retryAfterSec,
          };
        }
        const msg = err instanceof Error ? err.message : 'TTS_GENERATION_FAILED';
        console.warn(`[npcVoiceService] Failed to synthesize "${line.id}": ${msg}`);
        return {
          ok: false,
          status: 502,
          error: 'TTS_GENERATION_FAILED',
        };
      }
    })();

    inflightRequests.set(line.id, pending);
    pending.finally(() => {
      inflightRequests.delete(line.id);
    });
  }

  return pending;
}
