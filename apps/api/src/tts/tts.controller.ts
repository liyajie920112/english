import { BadGatewayException, Controller, Get, Query, StreamableFile } from '@nestjs/common';
import { ttsQuerySchema, type TtsQuery } from '@english/schemas';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { TtsService } from './tts.service';

@Controller('tts')
export class TtsController {
  constructor(private readonly ttsService: TtsService) {}

  @Get()
  async read(@Query(new ZodValidationPipe(ttsQuerySchema)) query: TtsQuery) {
    try {
      const { buffer, contentType } = await this.ttsService.fetchAudio(query.text);
      return new StreamableFile(buffer, {
        type: contentType,
        disposition: 'inline; filename="tts.mp3"',
      });
    } catch (error) {
      throw new BadGatewayException('TTS service unavailable');
    }
  }
}
