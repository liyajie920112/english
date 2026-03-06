import { Injectable } from '@nestjs/common';

@Injectable()
export class TtsService {
  private readonly upstreamBase = 'http://tts.liyajie.cn/tts';

  async fetchAudio(text: string) {
    const url = `${this.upstreamBase}?text=${encodeURIComponent(text)}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`TTS upstream failed: ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') || 'audio/mpeg';
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType,
    };
  }
}
