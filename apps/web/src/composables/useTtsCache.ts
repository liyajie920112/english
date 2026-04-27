import { http } from '../api/http';

type TtsAudioOptions = {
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
  return `${normalizedText}|${voice}|${accent}`;
}

async function requestTtsAudioUrl(apiBase: string, text: string, noStore: boolean, options?: TtsAudioOptions) {
  const params = new URLSearchParams({ text });

  if (options?.voice) {
    params.set('voice', options.voice);
  }
  if (options?.accent) {
    params.set('accent', options.accent);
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

export function disposeTtsAudioUrls() {
  resolvedUrlCache.clear();
  inflightRequests.clear();
}
