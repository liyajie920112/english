import { z } from 'zod';
export { z } from 'zod';

const FIELD_LABELS: Record<string, string> = {
  id: 'ID',
  name: '名称',
  email: '邮箱',
  password: '密码',
  avatarUrl: '头像链接',
  coverKey: '封面对象键',
  title: '标题',
  description: '描述',
  courseId: '课程',
  userId: '用户',
  chapterId: '章节',
  englishText: '英文句子',
  chineseText: '中文释义',
  audioUrl: '音频链接',
  order: '排序',
  parentId: '父级分类',
  categoryId: '课程分类',
  text: '文本',
  wordMeta: '单词元数据',
  word: '单词',
  usPhonetic: '美式音标',
  ukPhonetic: '英式音标',
  pos: '词性',
  meaning: '词义',
  posTag: '词性枚举',
  analysis: '学习解析',
  learningUnits: '学习单元',
  teachingNotes: '教研备注',
  ignoreCase: '忽略大小写',
  ignorePersonNames: '忽略人名',
  autoShowAnswerAfter: '自动显示答案',
  autoAddReviewAfter: '记录到复习本',
  sentenceId: '句子',
  wrongCount: '错误次数',
  type: '类型',
  meta: '扩展信息',
  currentPracticeItemIndex: '当前练习项序号',
  practiceMode: '练习模式',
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

const optionalAvatarUrl = z.preprocess(
  (v) => {
    if (typeof v !== 'string') return v;
    const t = v.trim();
    return t === '' ? undefined : t;
  },
  z
    .string()
    .url({ message: '头像链接格式不正确' })
    .max(500, { message: '头像链接长度不能超过500个字符' })
    .optional(),
);

const passwordSchema = z
  .string({ error: '密码不能为空' })
  .min(6, { message: '密码长度不能少于6个字符' })
  .max(100, { message: '密码长度不能超过100个字符' });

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

const optionalCoverKey = z.preprocess(
  (v) => {
    if (typeof v !== 'string') return v;
    const t = v.trim();
    return t === '' ? undefined : t;
  },
  z
    .string()
    .max(500, { message: '封面对象键长度不能超过500个字符' })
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

const optionalPracticeThreshold = (label: string) =>
  z.preprocess(
    (v) => {
      if (v === '' || v === undefined) return undefined;
      if (v === null) return null;
      return Number(v);
    },
    z
      .number({ error: `${label}取值不合法` })
      .int({ message: `${label}取值不合法` })
      .min(1, { message: `${label}取值不合法` })
      .max(5, { message: `${label}取值不合法` })
      .nullable()
      .optional(),
  );

export const practiceModeSchema = z.enum(['translate', 'dictation', 'listening'], {
  error: '练习模式取值不合法',
});

export const learningUnitStageSchema = z.enum(['word', 'phrase', 'sentence'], {
  error: '学习单元阶段取值不合法',
});

export const wordPosTagSchema = z.enum(
  [
    'noun',
    'verb',
    'adjective',
    'adverb',
    'pronoun',
    'preposition',
    'article',
    'modal',
    'conjunction',
    'interjection',
    'phrase',
    'person_name',
  ],
  {
    error: '词性枚举取值不合法',
  },
);

export const learningUnitSchema = z
  .object({
    id: requiredString('ID', 120),
    stage: learningUnitStageSchema,
    text: requiredString('文本', 500),
    chineseText: optionalTrimmedString('中文释义', 500),
    usPhonetic: optionalTrimmedString('美式音标', 120),
    ukPhonetic: optionalTrimmedString('英式音标', 120),
    order: nonNegativeInt('排序'),
    source: optionalTrimmedString('来源', 80),
    role: optionalTrimmedString('角色', 120),
  })
  .strict();

export const idParamSchema = z.object({
  id: positiveInt('ID'),
});

export const courseIdParamSchema = z.object({
  courseId: positiveInt('课程ID'),
});

export const chapterIdParamSchema = z.object({
  chapterId: positiveInt('章节ID'),
});

export const userIdParamSchema = z.object({
  userId: positiveInt('用户ID'),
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
    accent: z.enum(['us', 'uk'], { message: '发音类型必须是 us 或 uk' }).optional(),
    voice: z
      .string({ error: '音色不能为空' })
      .trim()
      .min(1, { message: '音色不能为空' })
      .max(120, { message: '音色长度不能超过120个字符' })
      .optional(),
    volume: z
      .preprocess((value) => (value === undefined || value === '' ? undefined : Number(value)), z.number().optional())
      .refine((value) => value === undefined || (Number.isFinite(value) && value >= 0 && value <= 200), {
        message: '音量必须是 0 到 200 之间的数字',
      })
      .optional(),
    rate: z
      .preprocess((value) => (value === undefined || value === '' ? undefined : Number(value)), z.number().optional())
      .refine((value) => value === undefined || (Number.isFinite(value) && value >= 0.5 && value <= 2), {
        message: '语速必须是 0.5 到 2 之间的数字',
      })
      .optional(),
    pitch: z
      .preprocess((value) => (value === undefined || value === '' ? undefined : Number(value)), z.number().optional())
      .refine((value) => value === undefined || (Number.isFinite(value) && value >= -100 && value <= 100), {
        message: '音高必须是 -100 到 100 之间的数字',
      })
      .optional(),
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

export const registerSchema = z.object({
  name: requiredString('用户名', 80),
  email: z
    .string({ error: '邮箱不能为空' })
    .email({ message: '邮箱格式不正确' })
    .max(255, { message: '邮箱长度不能超过255个字符' }),
  password: passwordSchema,
  avatarUrl: optionalAvatarUrl,
});

export const loginSchema = z.object({
  email: z
    .string({ error: '邮箱不能为空' })
    .email({ message: '邮箱格式不正确' })
    .max(255, { message: '邮箱长度不能超过255个字符' }),
  password: passwordSchema,
});

export const updateProfileSchema = z
  .object({
    name: requiredString('用户名', 80).optional(),
    avatarUrl: optionalAvatarUrl,
    ignoreCase: z.boolean().optional(),
    ignorePersonNames: z.boolean().optional(),
    autoShowAnswerAfter: optionalPracticeThreshold('自动显示答案'),
    autoAddReviewAfter: optionalPracticeThreshold('记录到复习本'),
    ttsVoice: z
      .string({ error: '发音人不能为空' })
      .trim()
      .min(1, { message: '发音人不能为空' })
      .max(120, { message: '发音人长度不能超过120个字符' })
      .optional(),
    ttsRate: z
      .preprocess((value) => (value === undefined || value === '' ? undefined : Number(value)), z.number().optional())
      .refine((value) => value === undefined || (Number.isFinite(value) && value >= 0.5 && value <= 2), {
        message: '发音人语速必须是 0.5 到 2 之间的数字',
      })
      .optional(),
    ttsVolume: z
      .preprocess((value) => (value === undefined || value === '' ? undefined : Number(value)), z.number().optional())
      .refine((value) => value === undefined || (Number.isFinite(value) && value >= 0 && value <= 100), {
        message: '发音人音量必须是 0 到 100 之间的数字',
      })
      .optional(),
  })
  .strict();

export const createCourseSchema = z.object({
  title: requiredString('课程标题', 120),
  description: optionalTrimmedString('课程描述', 500),
  categoryId: optionalCategoryId,
  coverKey: optionalCoverKey,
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
  analysis: optionalTrimmedString('学习解析', 4000),
  wordMeta: z
    .array(
      z.object({
        word: requiredString('单词', 80),
        usPhonetic: optionalTrimmedString('美式音标', 120),
        ukPhonetic: optionalTrimmedString('英式音标', 120),
        pos: optionalTrimmedString('词性', 50),
        posTag: wordPosTagSchema.optional(),
        meaning: optionalTrimmedString('词义', 200),
      }),
    )
    .optional(),
  learningUnits: z.array(learningUnitSchema).optional(),
  teachingNotes: z.record(z.string(), z.unknown()).optional(),
  order: nonNegativeInt('排序').optional(),
  chapterId: positiveInt('所属章节'),
});

export const updateSentenceSchema = createSentenceSchema.partial();

export const createLearnedCourseSchema = z.object({
  courseId: positiveInt('课程'),
});

export const completeChapterPracticeSchema = z.object({
  chapterId: positiveInt('章节'),
  practiceMode: practiceModeSchema,
  segmented: z.boolean().optional(),
  durationSeconds: nonNegativeInt('练习时长').optional(),
  currentSentenceIndex: nonNegativeInt('当前句序').optional(),
  currentPracticeItemIndex: nonNegativeInt('当前练习项序号').optional(),
});

export const touchChapterPracticeSchema = z.object({
  chapterId: positiveInt('章节'),
  practiceMode: practiceModeSchema,
  segmented: z.boolean().optional(),
  durationSeconds: nonNegativeInt('练习时长').optional(),
  currentSentenceIndex: nonNegativeInt('当前句序').optional(),
  currentPracticeItemIndex: nonNegativeInt('当前练习项序号').optional(),
});

export const resetChapterPracticeSchema = z.object({
  chapterId: positiveInt('章节'),
  practiceMode: practiceModeSchema,
  segmented: z.boolean().optional(),
});

export const recordReviewSentenceSchema = z.object({
  sentenceId: positiveInt('句子'),
  wrongCount: nonNegativeInt('错误次数').optional(),
});

export const chapterProgressQuerySchema = z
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

export type IdParam = z.infer<typeof idParamSchema>;
export type CourseIdParam = z.infer<typeof courseIdParamSchema>;
export type ChapterIdParam = z.infer<typeof chapterIdParamSchema>;
export type UserIdParam = z.infer<typeof userIdParamSchema>;
export type ChapterListQuery = z.infer<typeof chapterListQuerySchema>;
export type SentenceListQuery = z.infer<typeof sentenceListQuerySchema>;
export type TtsQuery = z.infer<typeof ttsQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type PracticeMode = z.infer<typeof practiceModeSchema>;
export type LearningUnitStage = z.infer<typeof learningUnitStageSchema>;
export type LearningUnit = z.infer<typeof learningUnitSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateCourseCategoryInput = z.infer<typeof createCourseCategorySchema>;
export type UpdateCourseCategoryInput = z.infer<typeof updateCourseCategorySchema>;
export type CreateChapterInput = z.infer<typeof createChapterSchema>;
export type UpdateChapterInput = z.infer<typeof updateChapterSchema>;
export type CreateSentenceInput = z.infer<typeof createSentenceSchema>;
export type UpdateSentenceInput = z.infer<typeof updateSentenceSchema>;
export type CreateLearnedCourseInput = z.infer<typeof createLearnedCourseSchema>;
export type CompleteChapterPracticeInput = z.infer<typeof completeChapterPracticeSchema>;
export type TouchChapterPracticeInput = z.infer<typeof touchChapterPracticeSchema>;
export type RecordReviewSentenceInput = z.infer<typeof recordReviewSentenceSchema>;
export type ChapterProgressQuery = z.infer<typeof chapterProgressQuerySchema>;
export type ResetChapterPracticeInput = z.infer<typeof resetChapterPracticeSchema>;
