import { z } from 'zod';

const FIELD_LABELS: Record<string, string> = {
  id: 'ID',
  name: '名称',
  email: '邮箱',
  title: '标题',
  description: '描述',
  courseId: '课程',
  chapterId: '章节',
  englishText: '英文句子',
  chineseText: '中文释义',
  audioUrl: '音频链接',
  order: '排序',
  parentId: '父级分类',
  categoryId: '课程分类',
  text: '朗读文本',
  wordMeta: '单词元数据',
  word: '单词',
  usPhonetic: '美式音标',
  ukPhonetic: '英式音标',
  pos: '词性',
  meaning: '词义',
};

function labelOf(issue: { path?: unknown[] }) {
  const key = issue.path && issue.path.length ? String(issue.path[issue.path.length - 1]) : '';
  return FIELD_LABELS[key] || '该字段';
}

z.setErrorMap(((issue: any, ctx: any) => {
  const label = labelOf(issue);
  const anyIssue = issue as any;

  if (issue.code === 'invalid_type') {
    if (anyIssue.received === 'undefined') return { message: `${label}不能为空` };
    return { message: `${label}类型不正确` };
  }

  if (issue.code === 'too_small') {
    if (anyIssue.type === 'string') return { message: `${label}长度不能少于${anyIssue.minimum}个字符` };
    if (anyIssue.type === 'number') return { message: `${label}不能小于${anyIssue.minimum}` };
    if (anyIssue.type === 'array') return { message: `${label}至少需要${anyIssue.minimum}项` };
  }

  if (issue.code === 'too_big') {
    if (anyIssue.type === 'string') return { message: `${label}长度不能超过${anyIssue.maximum}个字符` };
    if (anyIssue.type === 'number') return { message: `${label}不能大于${anyIssue.maximum}` };
    if (anyIssue.type === 'array') return { message: `${label}最多允许${anyIssue.maximum}项` };
  }

  if (issue.code === 'invalid_format') {
    if (anyIssue.format === 'email') return { message: `${label}格式不正确` };
    if (anyIssue.format === 'url') return { message: `${label}格式不正确` };
  }

  if (issue.code === 'invalid_string') {
    if (anyIssue.validation === 'email') return { message: `${label}格式不正确` };
    if (anyIssue.validation === 'url') return { message: `${label}格式不正确` };
  }

  if (issue.code === 'invalid_union') {
    return { message: `${label}格式不正确` };
  }

  if (issue.code === 'invalid_value') {
    return { message: `${label}取值不合法` };
  }

  if (issue.code === 'unrecognized_keys') {
    return { message: '包含未定义字段' };
  }

  if (issue.code === 'custom') {
    return { message: issue.message || `${label}校验失败` };
  }

  return { message: (ctx && ctx.defaultError) || issue.message || `${label}校验失败` };
}) as any);

const requiredString = (label: string, max: number) =>
  z
    .string({ error: `${label}不能为空` })
    .trim()
    .min(1, { message: `${label}不能为空` })
    .max(max, { message: `${label}长度不能超过${max}个字符` });

const optionalTrimmedString = (label: string, max: number) =>
  z.preprocess(
    (v) => {
      if (typeof v !== 'string') return v;
      const t = v.trim();
      return t === '' ? undefined : t;
    },
    z.string().max(max, { message: `${label}长度不能超过${max}个字符` }).optional(),
  );

const optionalAudioUrl = z.preprocess(
  (v) => {
    if (typeof v !== 'string') return v;
    const t = v.trim();
    return t === '' ? undefined : t;
  },
  z
    .string()
    .url({ message: '音频链接格式不正确' })
    .max(500, { message: '音频链接长度不能超过500个字符' })
    .optional(),
);

const positiveInt = (label: string) =>
  z
    .coerce.number({ error: `${label}不能为空` })
    .int({ message: `${label}必须为整数` })
    .positive({ message: `${label}必须为正整数` });

const nonNegativeInt = (label: string) =>
  z
    .coerce.number({ error: `${label}不能为空` })
    .int({ message: `${label}必须为整数` })
    .min(0, { message: `${label}不能小于0` });

const optionalCategoryId = z.preprocess(
  (v) => {
    if (v === '' || v === undefined) return undefined;
    if (v === null) return null;
    return Number(v);
  },
  z
    .number()
    .int({ message: '课程分类必须为整数' })
    .positive({ message: '课程分类必须为正整数' })
    .nullable()
    .optional(),
);

export const idParamSchema = z.object({
  id: positiveInt('ID'),
});

export const courseIdParamSchema = z.object({
  courseId: positiveInt('课程ID'),
});

export const chapterIdParamSchema = z.object({
  chapterId: positiveInt('章节ID'),
});

export const chapterListQuerySchema = z
  .object({
    courseId: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === undefined || v === '' ? undefined : Number(v)))
      .refine((v) => v === undefined || (Number.isInteger(v) && v > 0), {
        message: '课程ID必须为正整数',
      }),
  })
  .strict();

export const sentenceListQuerySchema = z
  .object({
    chapterId: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === undefined || v === '' ? undefined : Number(v)))
      .refine((v) => v === undefined || (Number.isInteger(v) && v > 0), {
        message: '章节ID必须为正整数',
      }),
  })
  .strict();

export const ttsQuerySchema = z
  .object({
    text: requiredString('朗读文本', 500),
  })
  .strict();

export const createUserSchema = z.object({
  name: requiredString('用户名', 80),
  email: z
    .string({ error: '邮箱不能为空' })
    .email({ message: '邮箱格式不正确' })
    .max(255, { message: '邮箱长度不能超过255个字符' }),
});

export const updateUserSchema = createUserSchema.partial();

export const createCourseSchema = z.object({
  title: requiredString('课程标题', 120),
  description: optionalTrimmedString('课程描述', 500),
  categoryId: optionalCategoryId,
});

export const updateCourseSchema = createCourseSchema.partial();

export const createCourseCategorySchema = z.object({
  name: requiredString('分类名称', 120),
  order: nonNegativeInt('排序').optional(),
  parentId: optionalCategoryId,
});

export const updateCourseCategorySchema = createCourseCategorySchema.partial();

export const createChapterSchema = z.object({
  title: requiredString('章节标题', 120),
  description: optionalTrimmedString('章节描述', 500),
  order: nonNegativeInt('排序').optional(),
  courseId: positiveInt('所属课程'),
});

export const updateChapterSchema = createChapterSchema.partial();

export const createSentenceSchema = z.object({
  englishText: requiredString('英文句子', 500),
  chineseText: optionalTrimmedString('中文释义', 500),
  audioUrl: optionalAudioUrl,
  wordMeta: z
    .array(
      z.object({
        word: requiredString('单词', 80),
        usPhonetic: optionalTrimmedString('美式音标', 120),
        ukPhonetic: optionalTrimmedString('英式音标', 120),
        pos: optionalTrimmedString('词性', 50),
        meaning: optionalTrimmedString('词义', 200),
      }),
    )
    .optional(),
  order: nonNegativeInt('排序').optional(),
  chapterId: positiveInt('所属章节'),
});

export const updateSentenceSchema = createSentenceSchema.partial();

export type IdParam = z.infer<typeof idParamSchema>;
export type CourseIdParam = z.infer<typeof courseIdParamSchema>;
export type ChapterIdParam = z.infer<typeof chapterIdParamSchema>;
export type ChapterListQuery = z.infer<typeof chapterListQuerySchema>;
export type SentenceListQuery = z.infer<typeof sentenceListQuerySchema>;
export type TtsQuery = z.infer<typeof ttsQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateCourseCategoryInput = z.infer<typeof createCourseCategorySchema>;
export type UpdateCourseCategoryInput = z.infer<typeof updateCourseCategorySchema>;
export type CreateChapterInput = z.infer<typeof createChapterSchema>;
export type UpdateChapterInput = z.infer<typeof updateChapterSchema>;
export type CreateSentenceInput = z.infer<typeof createSentenceSchema>;
export type UpdateSentenceInput = z.infer<typeof updateSentenceSchema>;

export { z };
