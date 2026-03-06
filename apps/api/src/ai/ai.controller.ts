import { Body, Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { z } from '@english/schemas';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AiService } from './ai.service';

const generateWordMetaSchema = z.object({
  englishText: z.string().trim().min(1, { message: '英文句子不能为空' }).max(500),
});

const generateBySentenceSchema = z.object({
  save: z.boolean().optional(),
});

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('word-meta')
  generateWordMeta(
    @Body(new ZodValidationPipe(generateWordMetaSchema))
    dto: z.infer<typeof generateWordMetaSchema>,
  ) {
    return this.aiService.generateWordMeta(dto.englishText);
  }

  @Post('sentences/:id/word-meta')
  generateBySentence(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(generateBySentenceSchema))
    dto: z.infer<typeof generateBySentenceSchema>,
  ) {
    return this.aiService.generateWordMetaForSentence(id, dto.save ?? true);
  }
}
