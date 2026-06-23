import { createHash, randomUUID } from 'node:crypto';
import * as tencentcloud from 'tencentcloud-sdk-nodejs';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { StorageService } from '../storage/storage.service';

interface TencentTtsStorageLike {
  isConfigured(): boolean;
  headObject(key: string): Promise<boolean>;
  putObject(key: string, body: Buffer, contentType?: string): Promise<void>;
  getPublicObjectUrl(key: string): string;
}

interface TencentTtsRequest {
  text: string;
  voice: string;
  speed?: number;
}

interface TencentTtsDependencies {
  secretId?: string;
  secretKey?: string;
  region?: string;
  storageService?: TencentTtsStorageLike;
  synthesize?: (request: Record<string, unknown>) => Promise<{ Audio?: string }>;
  voices?: TencentTtsVoiceOption[];
}

export interface TencentTtsVoiceOption {
  value: string;
  label: string;
}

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

export function parseTencentTtsVoices(raw: string): TencentTtsVoiceOption[] {
  if (!raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const value = String((item as Record<string, unknown>).value || '').trim();
        const label = String((item as Record<string, unknown>).label || value).trim();
        if (!/^\d+$/.test(value) || !label || seen.has(value)) return null;
        seen.add(value);
        return { value, label };
      })
      .filter((item): item is TencentTtsVoiceOption => item !== null);
  } catch {
    return [];
  }
}

export function buildTencentTtsCacheKey(text: string, voice: string) {
  const textHash = createHash('sha256').update(normalizeTextForCache(text)).digest('hex');
  return `tts/v1/t/${normalizeVoiceForKey(voice)}/${textHash}.mp3`;
}

export class TencentTtsService {
  private readonly secretId: string;
  private readonly secretKey: string;
  private readonly region: string;
  private readonly storageService: TencentTtsStorageLike;
  private readonly synthesizeImpl: TencentTtsDependencies['synthesize'];
  private readonly voices: TencentTtsVoiceOption[];

  constructor(dependencies: TencentTtsDependencies = {}) {
    this.secretId = dependencies.secretId ?? env.tencentSmsSecretId;
    this.secretKey = dependencies.secretKey ?? env.tencentSmsSecretKey;
    this.region = dependencies.region ?? env.tencentSmsRegion;
    this.storageService = dependencies.storageService ?? new StorageService();
    this.synthesizeImpl = dependencies.synthesize;
    this.voices = dependencies.voices ?? parseTencentTtsVoices(env.tencentTtsVoices);
  }

  listVoices() {
    return this.voices;
  }

  resolveVoice(requestedVoice?: string) {
    const voice = String(requestedVoice || '').trim();
    if (voice && this.voices.some((item) => item.value === voice)) return voice;
    const defaultVoice = this.voices[0]?.value;
    if (!defaultVoice) {
      throw new HttpError(500, '腾讯云 TTS 音色未配置');
    }
    return defaultVoice;
  }

  async fetchAudioUrl(input: TencentTtsRequest) {
    if (!this.storageService.isConfigured()) {
      throw new HttpError(500, '腾讯云 TTS 需要先配置 COS');
    }
    if (!this.secretId || !this.secretKey) {
      throw new HttpError(500, '腾讯云 TTS 密钥未配置，请设置腾讯短信密钥');
    }

    const text = input.text.trim();
    if (!text) throw new HttpError(400, '文本不能为空');
    if (text.length > 500) throw new HttpError(400, '腾讯云英文语音合成单次最多支持500个字符');

    const voice = input.voice.trim();
    if (!/^\d+$/.test(voice)) throw new HttpError(400, '腾讯云音色ID不正确');
    if (!this.voices.some((item) => item.value === voice)) {
      throw new HttpError(400, '腾讯云音色不在允许列表中');
    }

    const speed = Math.max(-2, Math.min(2, Number(input.speed ?? 0)));
    const key = buildTencentTtsCacheKey(text, voice);
    const exists = await this.storageService.headObject(key);
    if (!exists) {
      const response = await this.synthesize({
        Text: text,
        SessionId: randomUUID(),
        Volume: 10,
        Speed: speed,
        ProjectId: 0,
        ModelType: 1,
        VoiceType: Number(voice),
        PrimaryLanguage: 2,
        SampleRate: 16000,
        Codec: 'mp3',
        EnableSubtitle: false,
      });
      if (!response.Audio) {
        throw new HttpError(502, '腾讯云 TTS 未返回音频数据');
      }
      const buffer = Buffer.from(response.Audio, 'base64');
      if (!buffer.length) {
        throw new HttpError(502, '腾讯云 TTS 返回的音频数据为空');
      }
      await this.storageService.putObject(key, buffer, 'audio/mpeg');
    }

    return {
      url: this.storageService.getPublicObjectUrl(key),
      cacheStatus: (exists ? 'HIT' : 'MISS') as 'HIT' | 'MISS',
      cacheKey: key,
      contentType: 'audio/mpeg',
    };
  }

  private async synthesize(request: Record<string, unknown>) {
    if (this.synthesizeImpl) return this.synthesizeImpl(request);

    const TtsClient = tencentcloud.tts.v20190823.Client;
    const client = new TtsClient({
      credential: {
        secretId: this.secretId,
        secretKey: this.secretKey,
      },
      region: this.region,
      profile: {
        httpProfile: {
          endpoint: 'tts.tencentcloudapi.com',
        },
      },
    });

    try {
      return await client.TextToVoice(request as never);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      throw new HttpError(502, `腾讯云 TTS 调用失败：${message}`);
    }
  }
}
