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
  chapterListQuerySchema,
  createChapterSchema,
  updateChapterSchema,
  type ChapterListQuery,
  type CreateChapterInput,
  type UpdateChapterInput,
} from '@english/schemas';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ChaptersService } from './chapters.service';

@Controller('chapters')
export class ChaptersController {
  constructor(private readonly chaptersService: ChaptersService) {}

  @Post()
  create(@Body(new ZodValidationPipe(createChapterSchema)) dto: CreateChapterInput) {
    return this.chaptersService.create(dto);
  }

  @Get()
  findAll(@Query(new ZodValidationPipe(chapterListQuerySchema)) query: ChapterListQuery) {
    return this.chaptersService.findAll(query.courseId);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.chaptersService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodValidationPipe(updateChapterSchema)) dto: UpdateChapterInput) {
    return this.chaptersService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.chaptersService.remove(id);
  }
}
