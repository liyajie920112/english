import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  createSentenceSchema,
  sentenceListQuerySchema,
  updateSentenceSchema,
  type CreateSentenceInput,
  type SentenceListQuery,
  type UpdateSentenceInput,
} from '@english/schemas';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SentencesService } from './sentences.service';

@Controller('sentences')
export class SentencesController {
  constructor(private readonly sentencesService: SentencesService) {}

  @Post()
  create(@Body(new ZodValidationPipe(createSentenceSchema)) dto: CreateSentenceInput) {
    return this.sentencesService.create(dto);
  }

  @Get()
  findAll(@Query(new ZodValidationPipe(sentenceListQuerySchema)) query: SentenceListQuery) {
    return this.sentencesService.findAll(query.chapterId);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.sentencesService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodValidationPipe(updateSentenceSchema)) dto: UpdateSentenceInput) {
    return this.sentencesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.sentencesService.remove(id);
  }
}
