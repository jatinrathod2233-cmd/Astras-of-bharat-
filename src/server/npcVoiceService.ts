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
} from './ttsQuotaGuard.ts';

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
const inflightRequests = new Map<string, Promise<Buffer>>();

export function isValidNpcVoiceLineId(lineId: string): boolean {
  return Boolean(getNpcVoiceLineById(lineId));
}

export async function getNpcVoiceWav(
  lineId: string
): Promise<
  | { ok: true; wav: Buffer }
  | { ok: false; status: number; error: string; retryAfterSec?: number }
> {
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
    pending = (async (): Promise<Buffer> => {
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
        throw new Error('EMPTY_AUDIO_RESPONSE');
      }
      const wavBuffer = Buffer.from(audio.data, 'base64');
      wavCache.set(line.id, wavBuffer);
      return wavBuffer;
    })();

    inflightRequests.set(line.id, pending);
    pending.finally(() => {
      inflightRequests.delete(line.id);
    });
  }

  try {
    const wav = await pending;
    return { ok: true, wav };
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
}
