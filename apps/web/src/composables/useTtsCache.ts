import { http } from '../api/http';

type TtsAudioOptions = {
  provider?: 'edge' | 'tencent' | `t_${string}`;
  accent?: 'us' | 'uk';
  voice?: string;
  volume?: number;
  rate?: number;
  pitch?: number;
};

type TtsAudioResponse = {
  url: string;
  path?: string;
  contentType?: string;
  cacheStatus?: 'HIT' | 'MISS';
};

export type TencentTtsVoiceOption = {
  value: string;
  label: string;
};

const resolvedUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

function normalizeTextForCache(text: string) {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?。！？,，;；:：]+$/u, '')
    .trim()
    .toLowerCase();
}

function buildCacheKey(text: string, options?: TtsAudioOptions) {
  const normalizedText = normalizeTextForCache(text);
  const voice = String(options?.voice || '').trim().toLowerCase();
  const accent = String(options?.accent || '').trim().toLowerCase();
  const provider = String(options?.provider || 'edge').trim().toLowerCase();
  const rate = Number.isFinite(options?.rate) ? options?.rate : '';
  const volume = Number.isFinite(options?.volume) ? options?.volume : '';
  const pitch = Number.isFinite(options?.pitch) ? options?.pitch : '';
  return `${normalizedText}|${provider}|${voice}|${accent}|${rate}|${volume}|${pitch}`;
}

async function requestTtsAudioUrl(apiBase: string, text: string, noStore: boolean, options?: TtsAudioOptions) {
  const params = new URLSearchParams({ text });

  if (options?.provider) {
    params.set('provider', options.provider);
  }
  if (options?.voice && !options.provider?.startsWith('t_')) {
    params.set('voice', options.voice);
  }
  if (options?.accent) {
    params.set('accent', options.accent);
  }
  if (Number.isFinite(options?.rate)) {
    params.set('rate', String(options?.rate));
  }
  if (Number.isFinite(options?.volume)) {
    params.set('volume', String(options?.volume));
  }
  if (Number.isFinite(options?.pitch)) {
    params.set('pitch', String(options?.pitch));
  }

  const response = await http.get<TtsAudioResponse>('/tts', {
    params: Object.fromEntries(params.entries()),
    headers: noStore ? { 'Cache-Control': 'no-cache' } : undefined,
  });
  const payload = response.data;
  if (!payload?.url) {
    throw new Error('tts response missing url');
  }

  try {
    return new URL(payload.url).toString();
  } catch {
    return new URL(payload.url, `${apiBase}/`).toString();
  }
}

export async function getTtsAudioUrl(apiBase: string, text: string, options?: TtsAudioOptions) {
  const key = buildCacheKey(text, options);
  const cached = resolvedUrlCache.get(key);
  if (cached) {
    return cached;
  }

  const inflight = inflightRequests.get(key);
  if (inflight) {
    return await inflight;
  }

  const request = requestTtsAudioUrl(apiBase, text, false, options)
    .then((url) => {
      resolvedUrlCache.set(key, url);
      return url;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, request);
  return await request;
}

export async function getTtsAudioUrlNoCache(apiBase: string, text: string, options?: TtsAudioOptions) {
  return await requestTtsAudioUrl(apiBase, text, true, options);
}

export async function getTencentTtsVoices() {
  const response = await http.get<TencentTtsVoiceOption[]>('/tts/voices', {
    params: { provider: 'tencent' },
  });
  return response.data;
}

export function disposeTtsAudioUrls() {
  resolvedUrlCache.clear();
  inflightRequests.clear();
}
