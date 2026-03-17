import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import type { TtsQuery } from '@english/schemas';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { StorageService } from '../storage/storage.service';

export type RawTtsRequest = TtsQuery;

export type NormalizedTtsRequest = {
  text: string;
  accent: 'us' | 'uk';
  voice: string;
  rate: string;
  volume: string;
  pitch: string;
  rateValue: number;
  volumeValue: number;
  pitchValue: number;
};

type RateLimitResult = {
  allowed: boolean;
  retryAfterMs?: number;
};

type RateLimiterOptions = {
  maxRequests: number;
  windowMs: number;
  now?: () => number;
};

type VoiceListItem = {
  ShortName: string;
  Locale?: string;
  FriendlyName?: string;
  Gender?: string;
};

type PythonResult = {
  stdout: string;
  stderr: string;
};

type TtsStorageLike = Pick<StorageService, 'isConfigured' | 'headObject' | 'getObjectBuffer' | 'putObject'>;

type TtsServiceDependencies = {
  storageService?: TtsStorageLike;
  generateAudioBuffer?: (normalized: NormalizedTtsRequest) => Promise<Buffer>;
};

const SPEAK_SCRIPT_PATH = resolve(process.cwd(), 'scripts/edge_tts_speak.py');
const LIST_VOICES_SCRIPT_PATH = resolve(process.cwd(), 'scripts/edge_tts_list_voices.py');

function toSignedPercent(value: number) {
  const delta = Math.round(value - 100);
  return `${delta >= 0 ? '+' : ''}${delta}%`;
}

function toSignedRate(value: number) {
  const delta = Math.round((value - 1) * 100);
  return `${delta >= 0 ? '+' : ''}${delta}%`;
}

function toSignedPitch(value: number) {
  const rounded = Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded}Hz`;
}

export function normalizeTtsRequest(input: RawTtsRequest): NormalizedTtsRequest {
  const rateValue = input.rate ?? 1;
  const volumeValue = input.volume ?? 100;
  const pitchValue = input.pitch ?? 0;
  const accent = input.accent ?? 'us';
  return {
    text: input.text.trim(),
    accent,
    voice:
      input.voice?.trim() ||
      (accent === 'uk' ? env.edgeTtsDefaultUkVoice : env.edgeTtsDefaultUsVoice),
    rate: toSignedRate(rateValue),
    volume: toSignedPercent(volumeValue),
    pitch: toSignedPitch(pitchValue),
    rateValue,
    volumeValue,
    pitchValue,
  };
}

function normalizeVoiceForKey(voice: string) {
  return voice.trim().replace(/[^a-zA-Z0-9-_.]/g, '_');
}

function normalizeDecimalForKey(value: number) {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1).replace(/\.0$/, '');
}

function normalizeTextForCache(text: string) {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?。！？,，;；:：]+$/u, '')
    .trim()
    .toLowerCase();
}

export function buildTtsCacheKey(input: NormalizedTtsRequest) {
  const textHash = createHash('sha256').update(normalizeTextForCache(input.text)).digest('hex');
  return [
    'tts',
    'v1',
    normalizeVoiceForKey(input.voice),
    `rate-${normalizeDecimalForKey(input.rateValue)}`,
    `volume-${normalizeDecimalForKey(input.volumeValue)}`,
    `pitch-${normalizeDecimalForKey(input.pitchValue)}`,
    `${textHash}.mp3`,
  ].join('/');
}

export class InMemoryTtsRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly now: () => number;

  constructor(private readonly options: RateLimiterOptions) {
    this.now = options.now ?? (() => Date.now());
  }

  check(key: string): RateLimitResult {
    const now = this.now();
    const cutoff = now - this.options.windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((value) => value > cutoff);
    if (timestamps.length >= this.options.maxRequests) {
      const retryAfterMs = Math.max(1, this.options.windowMs - (now - timestamps[0]));
      this.buckets.set(key, timestamps);
      return { allowed: false, retryAfterMs };
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return { allowed: true };
  }
}

export class TtsService {
  private readonly storageService: TtsStorageLike;
  private readonly generateAudioBufferImpl: (normalized: NormalizedTtsRequest) => Promise<Buffer>;
  private readonly limiter = new InMemoryTtsRateLimiter({
    maxRequests: 180,
    windowMs: 60_000,
  });

  constructor(dependencies: TtsServiceDependencies = {}) {
    this.storageService = dependencies.storageService ?? new StorageService();
    this.generateAudioBufferImpl = dependencies.generateAudioBuffer ?? ((normalized) => this.generateAudioBuffer(normalized));
  }

  assertCanSpeak(userId: number) {
    const result = this.limiter.check(`tts:${userId}`);
    if (!result.allowed) {
      throw new HttpError(429, '朗读请求过于频繁，请稍后再试', {
        retryAfterMs: result.retryAfterMs,
      });
    }
  }

  async fetchAudio(input: RawTtsRequest) {
    const normalized = normalizeTtsRequest(input);
    const cacheKey = buildTtsCacheKey(normalized);

    if (this.storageService.isConfigured()) {
      const exists = await this.storageService.headObject(cacheKey);
      if (exists) {
        const buffer = await this.storageService.getObjectBuffer(cacheKey);
        return {
          buffer,
          contentType: 'audio/mpeg',
          cacheStatus: 'HIT' as const,
          cacheKey,
        };
      }
    }

    const buffer = await this.generateAudioBufferImpl(normalized);

    if (this.storageService.isConfigured()) {
      await this.storageService.putObject(cacheKey, buffer, 'audio/mpeg');
    }

    return {
      buffer,
      contentType: 'audio/mpeg',
      cacheStatus: 'MISS' as const,
      cacheKey,
    };
  }

  private async generateAudioBuffer(normalized: NormalizedTtsRequest) {
    const tempFile = join(tmpdir(), `edge-tts-${randomUUID()}.mp3`);

    try {
      await this.runPython(
        [
          SPEAK_SCRIPT_PATH,
          '--text',
          normalized.text,
          '--voice',
          normalized.voice,
          '--rate',
          normalized.rate,
          '--volume',
          normalized.volume,
          '--pitch',
          normalized.pitch,
          '--output',
          tempFile,
        ],
        90_000,
      );

      return await fs.readFile(tempFile);
    } finally {
      await fs.rm(tempFile, { force: true }).catch(() => undefined);
    }
  }

  async listVoices(accent?: 'us' | 'uk') {
    const { stdout } = await this.runPython([LIST_VOICES_SCRIPT_PATH], 30_000);
    const voices = JSON.parse(stdout) as VoiceListItem[];
    const filtered = voices.filter((voice) => {
      if (accent === 'us') return voice.Locale?.startsWith('en-US');
      if (accent === 'uk') return voice.Locale?.startsWith('en-GB');
      return voice.Locale?.startsWith('en-');
    });

    return filtered
      .sort((left, right) => left.ShortName.localeCompare(right.ShortName))
      .map((voice) => ({
        shortName: voice.ShortName,
        locale: voice.Locale ?? '',
        gender: voice.Gender ?? '',
        friendlyName: voice.FriendlyName ?? voice.ShortName,
      }));
  }

  private async runPython(args: string[], timeoutMs: number): Promise<PythonResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(env.edgeTtsPythonBin, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new HttpError(504, 'TTS 生成超时'));
      }, timeoutMs);

      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk;
      });

      child.on('error', (error) => {
        clearTimeout(timer);
        reject(this.mapPythonError(error, stderr));
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) {
          resolve({ stdout, stderr });
          return;
        }
        reject(this.mapPythonExit(code, stderr));
      });
    });
  }

  private mapPythonError(error: Error, stderr: string) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return new HttpError(503, `未找到 Python 运行时：${env.edgeTtsPythonBin}`);
    }

    if (stderr.includes('ModuleNotFoundError') && stderr.includes('edge_tts')) {
      return new HttpError(503, '服务器未安装 edge-tts，请先执行 python3 -m pip install edge-tts');
    }

    return new HttpError(502, 'TTS 服务调用失败', { cause: error.message, stderr: stderr.trim() || undefined });
  }

  private mapPythonExit(code: number | null, stderr: string) {
    if (stderr.includes('ModuleNotFoundError') && stderr.includes('edge_tts')) {
      return new HttpError(503, '服务器未安装 edge-tts，请先执行 python3 -m pip install edge-tts');
    }

    return new HttpError(502, 'TTS 服务调用失败', {
      exitCode: code,
      stderr: stderr.trim() || undefined,
    });
  }
}
