import { HttpError } from '../../lib/http';

export class TtsService {
  private readonly upstreamBase = 'http://tts.liyajie.cn/tts';

  async fetchAudio(text: string) {
    const url = `${this.upstreamBase}?text=${encodeURIComponent(text)}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new HttpError(502, 'TTS service unavailable');
    }
    const arrayBuffer = await response.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: response.headers.get('content-type') || 'audio/mpeg',
    };
  }
}
