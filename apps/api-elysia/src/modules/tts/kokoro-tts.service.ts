import { createHash } from 'node:crypto';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { StorageService } from '../storage/storage.service';

const KOKORO_DEFAULT_LANG_CODE = 'a';
const KOKORO_DEFAULT_FORMAT = 'mp3';

type KokoroSynthesizeRequest = {
  text: string;
  voice: string;
  langCode?: string;
  format?: string;
};

type KokoroSynthesizeResponse = {
  voice: string;
  format: string;
  audioBase64?: string;
  audio?: string;
  audio_base64?: string;
  download_url?: string;
  output_path?: string;
};

type KokoroVoicesResponse = {
  voices?: string[];
};

function normalizeTextForCache(text: string) {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?。！？,，;；:：]+$/u, '')
    .trim()
    .toLowerCase();
}

function normalizeVoiceForKey(voice: string) {
  return voice.trim().replace(/[^a-zA-Z0-9-_.]/g, '_');
}

function normalizeBaseUrl(baseUrl: string) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) throw new HttpError(400, 'TTS服务地址不能为空');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new HttpError(400, 'TTS服务地址格式不正确');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new HttpError(400, 'TTS服务地址协议不正确');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function decodeAudioBase64(payload: KokoroSynthesizeResponse) {
  const base64 = payload.audioBase64 || payload.audio_base64 || payload.audio;
  if (!base64) return null;
  try {
    return Buffer.from(base64, 'base64');
  } catch {
    throw new HttpError(502, 'Kokoro 返回的音频数据格式不正确');
  }
}

function normalizeFormat(format?: string) {
  const normalized = String(format || KOKORO_DEFAULT_FORMAT).trim().toLowerCase();
  if (['wav', 'mp3', 'flac', 'ogg', 'm4a'].includes(normalized)) return normalized;
  return KOKORO_DEFAULT_FORMAT;
}

export class KokoroTtsService {
  private readonly storageService: StorageService;

  constructor() {
    this.storageService = new StorageService();
  }

  async listVoices(baseUrl: string) {
    const url = `${normalizeBaseUrl(baseUrl)}/voices`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    }).catch((error) => {
      const message = error instanceof Error ? error.message : 'unknown error';
      throw new HttpError(502, `请求 Kokoro voices 失败：${message}`);
    });

    if (!response.ok) {
      throw new HttpError(502, `Kokoro voices 请求失败：HTTP ${response.status}`);
    }

    const json = (await response.json()) as KokoroVoicesResponse;
    const voices = Array.isArray(json?.voices) ? json.voices : [];
    return voices
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }

  async fetchAudioUrl(input: KokoroSynthesizeRequest & { baseUrl: string }) {
    if (!this.storageService.isConfigured()) {
      throw new HttpError(500, 'TTS URL 模式需要先配置 COS（COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION）');
    }

    const text = String(input.text || '').trim();
    if (!text) throw new HttpError(400, '文本不能为空');

    const voice = String(input.voice || '').trim();
    if (!voice) throw new HttpError(400, '发音人不能为空');

    const normalizedBaseUrl = normalizeBaseUrl(input.baseUrl);
    const format = normalizeFormat(input.format);
    const langCode = String(input.langCode || KOKORO_DEFAULT_LANG_CODE).trim() || KOKORO_DEFAULT_LANG_CODE;

    const textHash = createHash('sha256').update(normalizeTextForCache(text)).digest('hex');
    const key = `tts/v1/${normalizeVoiceForKey(voice)}/${textHash}.${format}`;

    const exists = await this.storageService.headObject(key);
    if (!exists) {
      const response = await fetch(`${normalizedBaseUrl}/synthesize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          text,
          voice,
          lang_code: langCode,
          format,
          return_audio: true,
          save_to_file: false,
        }),
      }).catch((error) => {
        const message = error instanceof Error ? error.message : 'unknown error';
        throw new HttpError(502, `请求 Kokoro synthesize 失败：${message}`);
      });

      if (!response.ok) {
        throw new HttpError(502, `Kokoro synthesize 请求失败：HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      let buffer: Buffer | null = null;
      if (contentType.includes('audio/')) {
        const arrayBuffer = await response.arrayBuffer();
        buffer = Buffer.from(arrayBuffer);
      } else {
        const payload = (await response.json()) as KokoroSynthesizeResponse;
        buffer = decodeAudioBase64(payload);
        if (!buffer && payload.download_url) {
          const downloadResponse = await fetch(payload.download_url, {
            method: 'GET',
          }).catch((error) => {
            const message = error instanceof Error ? error.message : 'unknown error';
            throw new HttpError(502, `下载 Kokoro 音频失败：${message}`);
          });
          if (!downloadResponse.ok) {
            throw new HttpError(502, `下载 Kokoro 音频失败：HTTP ${downloadResponse.status}`);
          }
          const arrayBuffer = await downloadResponse.arrayBuffer();
          buffer = Buffer.from(arrayBuffer);
        }
      }
      if (!buffer) throw new HttpError(502, 'Kokoro 返回缺少音频数据');
      await this.storageService.putObject(key, buffer, 'audio/mpeg');
    }

    return {
      url: this.storageService.getPublicObjectUrl(key),
      cacheStatus: (exists ? 'HIT' : 'MISS') as 'HIT' | 'MISS',
      cacheKey: key,
      contentType: 'audio/mpeg',
    };
  }
}
