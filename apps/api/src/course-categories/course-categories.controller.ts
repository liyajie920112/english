import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  createCourseCategorySchema,
  updateCourseCategorySchema,
  type CreateCourseCategoryInput,
  type UpdateCourseCategoryInput,
} from '@english/schemas';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CourseCategoriesService } from './course-categories.service';

@Controller('course-categories')
export class CourseCategoriesController {
  constructor(private readonly service: CourseCategoriesService) {}

  @Post()
  create(@Body(new ZodValidationPipe(createCourseCategorySchema)) dto: CreateCourseCategoryInput) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get('tree')
  findTree() {
    return this.service.findTree();
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateCourseCategorySchema)) dto: UpdateCourseCategoryInput,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
