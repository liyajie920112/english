import { z } from 'zod';
export { z } from 'zod';

export type ApiSuccess<T> = {
  code: 0;
  message: 'ok';
  data: T;
  requestId: string;
};

export type ApiFailure = {
  code: number;
  message: string;
  data: null;
  details?: unknown;
  requestId: string;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
export type ApiErrorPayload = ApiFailure;

export const COURSE_PUBLISH_STATUS = {
  DRAFT: 0,
  PUBLISHED: 1,
} as const;

export type CoursePublishStatus = (typeof COURSE_PUBLISH_STATUS)[keyof typeof COURSE_PUBLISH_STATUS];

export const ABNORMAL_BEHAVIOR_TYPE = {
  DEVTOOLS: 'DEVTOOLS',
} as const;
export type AbnormalBehaviorType = (typeof ABNORMAL_BEHAVIOR_TYPE)[keyof typeof ABNORMAL_BEHAVIOR_TYPE];

export const ABNORMAL_ACTION = {
  TERMINATE_SESSION: 'TERMINATE_SESSION',
} as const;
export type AbnormalAction = (typeof ABNORMAL_ACTION)[keyof typeof ABNORMAL_ACTION];

export const LEGAL_DOC_TYPE = {
  TERMS: 'terms',
  PRIVACY: 'privacy',
} as const;
export type LegalDocType = (typeof LEGAL_DOC_TYPE)[keyof typeof LEGAL_DOC_TYPE];

export const LEGAL_DOC_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
} as const;
export type LegalDocStatus = (typeof LEGAL_DOC_STATUS)[keyof typeof LEGAL_DOC_STATUS];

const FIELD_LABELS: Record<string, string> = {
  id: 'ID',
  name: '名称',
  phone: '手机号',
  account: '手机号/邮箱',
  code: '编码',
  resetToken: '重置令牌',
  confirmPassword: '确认密码',
  password: '密码',
  avatarUrl: '头像链接',
  coverKey: '封面对象键',
  publicId: '公开标识',
  coursePublicId: '课程',
  categoryPublicId: '课程分类',
  chapterPublicId: '章节',
  sentencePublicId: '句子',
  title: '标题',
  description: '描述',
  courseName: '课程名称',
  quoteDate: '金句日期',
  resourceLink: '课程资料网盘链接',
  courseSummary: '课程简介',
  learningGoals: '学习目标',
  targetAudience: '适合人群',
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
  tag: '词法标签',
  entType: '实体类型',
  meaning: '词义',
  analysis: '学习解析',
  learningUnits: '学习单元',
  grammarUnits: '语法结构单元',
  role: '语法角色',
  explanation: '说明',
  teachingNotes: '教研备注',
  ignoreCase: '忽略大小写',
  ignorePersonNames: '忽略人名',
  autoShowAnswerAfter: '自动显示答案',
  autoAddReviewAfter: '记录到复习本',
  sentenceId: '句子',
  targetChapterId: '目标章节',
  sourceChapterIds: '源章节',
  wrongCount: '错误次数',
  type: '类型',
  source: '来源',
  status: '状态',
  meta: '扩展信息',
  currentPracticeItemIndex: '当前练习项序号',
  completedSentencePublicId: '已完成句子',
  completedSentencePublicIds: '已完成句子',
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
    .max(500, { message: '头像链接长度不能超过500个字符' })
    .refine((value) => /^https?:\/\/\S+$/i.test(value) || /^\/avatars\/presets\/(?:boy|girl)-\d{2}\.webp$/.test(value), {
      message: '头像链接格式不正确',
    })
    .optional(),
);

const passwordSchema = z
  .string({ error: '密码不能为空' })
  .min(6, { message: '密码长度不能少于6个字符' })
  .max(100, { message: '密码长度不能超过100个字符' });

const phoneSchema = z
  .string({ error: '手机号不能为空' })
  .trim()
  .regex(/^1\d{10}$/, { message: '手机号格式不正确' });

const emailSchema = z
  .string({ error: '邮箱不能为空' })
  .trim()
  .email({ message: '邮箱格式不正确' });

const accountSchema = z
  .string({ error: '手机号/邮箱不能为空' })
  .trim()
  .min(1, { message: '手机号/邮箱不能为空' })
  .refine((value) => /^1\d{10}$/.test(value) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
    message: '请输入正确的手机号或邮箱',
  });

const categoryCodeSchema = z
  .string({ error: '分类编码不能为空' })
  .trim()
  .toLowerCase()
  .min(2, { message: '分类编码长度不能少于2个字符' })
  .max(64, { message: '分类编码长度不能超过64个字符' })
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, {
    message: '分类编码仅支持小写字母、数字、中划线和下划线，且不能以分隔符开头或结尾',
  });

const codeSchema = z
  .string({ error: '验证码不能为空' })
  .trim()
  .regex(/^\d{4,8}$/, { message: '验证码格式不正确' });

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

const publicId = (label: string, prefix: 'crs' | 'cat' | 'chp' | 'sen') =>
  z
    .string({ error: `${label}不能为空` })
    .trim()
    .regex(new RegExp(`^${prefix}_[A-Za-z0-9_-]{12}$`), { message: `${label}不存在` });

export const coursePublicIdSchema = publicId('课程', 'crs');
export const categoryPublicIdSchema = publicId('课程分类', 'cat');
export const chapterPublicIdSchema = publicId('章节', 'chp');
export const sentencePublicIdSchema = publicId('句子', 'sen');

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

export const practiceModeSchema = z.enum(['translate', 'dictation', 'listening', 'puzzle'], {
  error: '练习模式取值不合法',
});

export const TTS_VOICE_CODE_MAP = {
  us_female: 'en-US-JennyNeural',
  us_male: 'en-US-GuyNeural',
  us_child: 'en-US-AnaNeural',
  uk_female: 'en-GB-SoniaNeural',
  uk_male: 'en-GB-RyanNeural',
  uk_child: 'en-GB-MaisieNeural',
} as const;

export const ttsVoiceCodeSchema = z.enum(
  Object.keys(TTS_VOICE_CODE_MAP) as [
    keyof typeof TTS_VOICE_CODE_MAP,
    ...(keyof typeof TTS_VOICE_CODE_MAP)[],
  ],
  { error: '发音人取值不合法' },
);

export const ttsVoicePreferenceSchema = z.union([
  ttsVoiceCodeSchema,
  z.string().trim().regex(/^\d+$/, { message: '腾讯云音色ID格式不正确' }).max(120),
]);

export const learningUnitStageSchema = z.enum(['word', 'phrase', 'sentence'], {
  error: '学习单元阶段取值不合法',
});

export const GRAMMAR_UNIT_ROLE_NAME_MAP = {
  subject: '主语',
  predicate: '谓语',
  object: '宾语',
  predicative: '表语',
  complement: '补语',
  attributive: '定语',
  adverbial: '状语',
  appositive: '同位语',
  conjunction: '连接成分',
  interjection: '感叹/呼语',
  omittedSubject: '省略主语',
  fixedExpression: '固定表达',
  clause: '从句',
  other: '其他结构',
} as const;

export const grammarUnitRoleSchema = z.enum(
  Object.keys(GRAMMAR_UNIT_ROLE_NAME_MAP) as [
    keyof typeof GRAMMAR_UNIT_ROLE_NAME_MAP,
    ...(keyof typeof GRAMMAR_UNIT_ROLE_NAME_MAP)[],
  ],
  { error: '语法角色取值不合法' },
);

export const SPACY_POS_NAME_MAP = {
  ADJ: '形容词',
  ADP: '介词',
  ADV: '副词',
  AUX: '助动词',
  CCONJ: '并列连词',
  DET: '限定词',
  INTJ: '感叹词',
  NOUN: '名词',
  NUM: '数词',
  PART: '小品词',
  PRON: '代词',
  PROPN: '专有名词',
  PUNCT: '标点符号',
  SCONJ: '从属连词',
  SYM: '符号',
  VERB: '动词',
  X: '未知词',
  SPACE: '空格',
} as const;

export const SPACY_TAG_NAME_MAP = {
  CC: '并列连词',
  CD: '基数词',
  DT: '限定词',
  EX: '存在句 there',
  FW: '外来词',
  IN: '介词或从属连词',
  JJ: '形容词',
  JJR: '形容词比较级',
  JJS: '形容词最高级',
  LS: '列表标记',
  MD: '情态动词',
  NN: '单数名词',
  NNS: '复数名词',
  NNP: '单数专有名词',
  NNPS: '复数专有名词',
  PDT: '前位限定词',
  POS: '所有格',
  PRP: '人称代词',
  'PRP$': '物主代词',
  RB: '副词',
  RBR: '副词比较级',
  RBS: '副词最高级',
  RP: '小品词',
  SYM: '符号',
  TO: '不定式 to',
  UH: '感叹词',
  VB: '动词原形',
  VBD: '动词过去式',
  VBG: '现在分词',
  VBN: '过去分词',
  VBP: '现在时（非三单）',
  VBZ: '现在时（三单）',
  WDT: '疑问限定词',
  WP: '疑问代词',
  'WP$': '疑问物主代词',
  WRB: '疑问副词',
} as const;

export const SPACY_ENT_TYPE_NAME_MAP = {
  PERSON: '人物姓名',
  ORG: '组织机构',
  GPE: '国家城市地区',
  LOC: '自然地理位置',
  PRODUCT: '产品',
  EVENT: '事件',
  WORK_OF_ART: '艺术作品',
  LAW: '法律',
  LANGUAGE: '语言',
  DATE: '日期',
  TIME: '时间',
  PERCENT: '百分比',
  MONEY: '金额',
  QUANTITY: '数量',
  ORDINAL: '序数',
  CARDINAL: '基数',
} as const;

export const spacyPosCodeSchema = z.enum(Object.keys(SPACY_POS_NAME_MAP) as [keyof typeof SPACY_POS_NAME_MAP, ...(keyof typeof SPACY_POS_NAME_MAP)[]], {
  error: 'POS取值不合法',
});

export const spacyTagCodeSchema = z.enum(Object.keys(SPACY_TAG_NAME_MAP) as [keyof typeof SPACY_TAG_NAME_MAP, ...(keyof typeof SPACY_TAG_NAME_MAP)[]], {
  error: 'TAG取值不合法',
});

export const spacyEntTypeCodeSchema = z.enum(
  Object.keys(SPACY_ENT_TYPE_NAME_MAP) as [keyof typeof SPACY_ENT_TYPE_NAME_MAP, ...(keyof typeof SPACY_ENT_TYPE_NAME_MAP)[]],
  {
    error: '实体类型取值不合法',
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

export const grammarUnitSchema = z
  .object({
    id: requiredString('ID', 120),
    role: grammarUnitRoleSchema,
    text: requiredString('文本', 500),
    chineseText: optionalTrimmedString('中文释义', 500),
    explanation: optionalTrimmedString('说明', 1000),
    occurrence: nonNegativeInt('出现次数序号').optional(),
    order: nonNegativeInt('排序'),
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

export const coursePublicIdParamSchema = z.object({
  coursePublicId: coursePublicIdSchema,
});

export const chapterPublicIdParamSchema = z.object({
  chapterPublicId: chapterPublicIdSchema,
});

export const sentencePublicIdParamSchema = z.object({
  sentencePublicId: sentencePublicIdSchema,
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
    coursePublicId: z.union([coursePublicIdSchema, z.literal('uncategorized')]).optional(),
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
    chapterPublicId: chapterPublicIdSchema.optional(),
  })
  .strict();

export const ttsQuerySchema = z
  .object({
    text: requiredString('朗读文本', 500),
    provider: z
      .union([
        z.literal('edge'),
        z.string().trim().regex(/^t_\d+$/, { message: '腾讯云发音服务格式不正确' }),
      ])
      .optional(),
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
      .refine((value) => value === undefined || (Number.isFinite(value) && value >= -2 && value <= 2), {
        message: '语速必须是 -2 到 2 之间的数字',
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
  phone: phoneSchema,
});

export const updateUserSchema = createUserSchema.partial();

export const registerSchema = z.object({
  name: requiredString('用户名', 80),
  phone: phoneSchema,
  password: passwordSchema,
  avatarUrl: optionalAvatarUrl,
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: passwordSchema,
});

export const legalConsentPayloadSchema = z.object({
  versionsByType: z
    .record(
      z
        .string()
        .trim()
        .min(1, { message: '协议类型不能为空' })
        .max(40, { message: '协议类型长度不能超过40个字符' }),
      z
        .string({ error: '版本号不能为空' })
        .trim()
        .min(1, { message: '版本号不能为空' })
        .max(40, { message: '版本号长度不能超过40个字符' }),
    )
    .refine((value) => Object.keys(value).length > 0, { message: '至少需要提交一个协议版本' }),
});

export const phonePasswordLoginSchema = z.object({
  account: accountSchema,
  password: passwordSchema,
  legalConsent: legalConsentPayloadSchema.optional(),
});

export const phoneCodeLoginSchema = z.object({
  account: accountSchema,
  code: codeSchema,
  legalConsent: legalConsentPayloadSchema.optional(),
});

export const phoneSendCodeSchema = z.object({
  account: accountSchema,
  scene: z.enum(['login', 'register', 'reset-password']).optional(),
  captchaToken: z.string().trim().min(1).max(512).optional(),
});

export const abnormalBehaviorReportSchema = z.object({
  type: z.enum(
    Object.values(ABNORMAL_BEHAVIOR_TYPE) as [AbnormalBehaviorType, ...AbnormalBehaviorType[]],
    { message: '异常行为类型不合法' },
  ),
  signals: z.array(z.string().trim().min(1).max(64)).max(20).default([]),
  score: z.number().min(0).max(100),
  detectedAt: z.string().trim().min(1).max(64),
  clientFingerprint: z.string().trim().min(1).max(128).optional(),
});

export const phoneRegisterSchema = z
  .object({
    account: accountSchema,
    code: codeSchema,
    password: passwordSchema,
    confirmPassword: passwordSchema,
    legalConsent: legalConsentPayloadSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.password !== value.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: '两次输入的密码不一致',
      });
    }
  });

export const verifyResetCodeSchema = z.object({
  account: accountSchema,
  code: codeSchema,
});

export const resetPasswordByCodeSchema = z
  .object({
    account: accountSchema,
    resetToken: requiredString('重置令牌', 200),
    password: passwordSchema,
    confirmPassword: passwordSchema,
  })
  .superRefine((value, ctx) => {
    if (value.password !== value.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: '两次输入的密码不一致',
      });
    }
  });

export const updateProfileSchema = z
  .object({
    name: requiredString('用户名', 80).optional(),
    avatarUrl: optionalAvatarUrl,
    ignoreCase: z.boolean().optional(),
    ignorePersonNames: z.boolean().optional(),
    autoShowAnswerAfter: optionalPracticeThreshold('自动显示答案'),
    autoAddReviewAfter: optionalPracticeThreshold('记录到复习本'),
    ttsVoice: ttsVoicePreferenceSchema.optional(),
    settings: z
      .object({
        appearance: z
          .object({
            themeMode: z.enum(['light', 'dark', 'system']).optional(),
            fontFamily: z.enum(['system', 'anonymouspro']).optional(),
          })
          .optional(),
        pronunciation: z
          .object({
            ttsVoice: ttsVoicePreferenceSchema.optional(),
            ttsRate: z
              .number()
              .finite()
              .min(-2)
              .max(2)
              .optional(),
            ttsVolume: z
              .number()
              .int()
              .min(0)
              .max(100)
              .optional(),
          })
          .optional(),
        practice: z
          .object({
            answerDisplayStyle: z.enum(['compact', 'standard', 'detailed']).optional(),
            theme: z.enum(['light', 'dark', 'lightEyeCare', 'darkEyeCare']).optional(),
            autoPlayCount: z.number().int().min(0).max(3).optional(),
            correctReplayCount: z.number().int().min(0).max(3).optional(),
            segmented: z.boolean().optional(),
            ignoreCase: z.boolean().optional(),
            ignorePersonNames: z.boolean().optional(),
            autoShowAnswerAfter: optionalPracticeThreshold('自动显示答案'),
            autoAddReviewAfter: optionalPracticeThreshold('记录到复习本'),
          })
          .optional(),
      })
      .optional(),
  })
  .strict();

export const meAppConfigSchema = z
  .object({
    freeDailyQuotaSeconds: z.number().int().min(0),
    dailyQuotaEnabled: z.boolean(),
  })
  .strict();

export const createCourseSchema = z.object({
  title: requiredString('课程标题', 120),
  description: optionalTrimmedString('课程描述', 500),
  categoryId: optionalCategoryId,
  coverKey: optionalCoverKey,
  publishStatus: z
    .number({ error: '发布状态必须是数字' })
    .int({ message: '发布状态必须是整数' })
    .refine((value) => value === 0 || value === 1, { message: '发布状态仅支持 0(草稿) 或 1(已发布)' })
    .optional(),
});

export const updateCourseSchema = createCourseSchema.partial();

export const createCourseCategorySchema = z.object({
  code: categoryCodeSchema,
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

export const mergeChaptersSchema = z
  .object({
    targetChapterId: positiveInt('目标章节'),
    sourceChapterIds: z.array(positiveInt('源章节')).min(1, { message: '至少选择一个源章节' }),
  })
  .strict()
  .superRefine((value, ctx) => {
    const uniqueIds = new Set(value.sourceChapterIds);
    if (uniqueIds.size !== value.sourceChapterIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sourceChapterIds'],
        message: '源章节不能重复选择',
      });
    }
    if (uniqueIds.has(value.targetChapterId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetChapterId'],
        message: '目标章节不能包含在源章节中',
      });
    }
  });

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
        pos: spacyPosCodeSchema.optional(),
        tag: spacyTagCodeSchema.optional(),
        entType: spacyEntTypeCodeSchema.optional(),
        meaning: optionalTrimmedString('词义', 200),
      }),
    )
    .optional(),
  learningUnits: z.array(learningUnitSchema).optional(),
  grammarUnits: z.array(grammarUnitSchema).optional(),
  teachingNotes: z.record(z.string(), z.unknown()).optional(),
  order: nonNegativeInt('排序').optional(),
  chapterId: positiveInt('所属章节'),
});

export const updateSentenceSchema = createSentenceSchema.partial();

export const dailyQuoteDateSchema = z
  .string({ error: '金句日期不能为空' })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: '金句日期格式不正确' });

export const dailyQuoteSourceSchema = z.enum(['ai', 'manual'], {
  error: '来源取值不合法',
});

export const dailyQuoteStatusSchema = z.enum(['active', 'disabled'], {
  error: '状态取值不合法',
});

export const legalDocTypeSchema = z.enum(
  Object.values(LEGAL_DOC_TYPE) as [LegalDocType, ...LegalDocType[]],
  { error: '协议类型取值不合法' },
);

export const legalDocStatusSchema = z.enum(
  Object.values(LEGAL_DOC_STATUS) as [LegalDocStatus, ...LegalDocStatus[]],
  { error: '协议状态取值不合法' },
);

export const legalVersionSchema = z
  .string({ error: '版本号不能为空' })
  .trim()
  .min(1, { message: '版本号不能为空' })
  .max(40, { message: '版本号长度不能超过40个字符' });

export const legalListQuerySchema = z
  .object({
    docType: legalDocTypeSchema.optional(),
    status: legalDocStatusSchema.optional(),
  })
  .strict();

export const createLegalDocumentSchema = z.object({
  docType: legalDocTypeSchema,
  version: legalVersionSchema,
  title: requiredString('标题', 120),
  content: requiredString('协议内容', 50000),
  status: legalDocStatusSchema.optional(),
});

export const updateLegalDocumentSchema = z
  .object({
    version: legalVersionSchema.optional(),
    title: requiredString('标题', 120).optional(),
    content: requiredString('协议内容', 50000).optional(),
    status: legalDocStatusSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: '至少需要一个更新字段',
  });

export const legalConsentSchema = z.union([
  legalConsentPayloadSchema,
  z.object({
    termsVersion: legalVersionSchema,
    privacyVersion: legalVersionSchema,
  }),
]);

export const dailyQuoteListQuerySchema = z
  .object({
    from: dailyQuoteDateSchema.optional(),
    to: dailyQuoteDateSchema.optional(),
  })
  .strict();

export const createDailyQuoteSchema = z.object({
  quoteDate: dailyQuoteDateSchema,
  englishText: requiredString('英文内容', 500),
  chineseText: requiredString('中文内容', 500),
  author: optionalTrimmedString('作者', 120),
  source: dailyQuoteSourceSchema.optional(),
  status: dailyQuoteStatusSchema.optional(),
});

export const updateDailyQuoteSchema = createDailyQuoteSchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: '至少需要一个更新字段',
});

export const createLearnedCourseSchema = z.object({
  courseId: positiveInt('课程'),
});

export const createLearnedCourseByPublicIdSchema = z.object({
  coursePublicId: coursePublicIdSchema,
});

export const createCourseRequestSchema = z.object({
  courseName: requiredString('课程名称', 100),
  resourceLink: z
    .string({ error: '课程资料网盘链接不能为空' })
    .trim()
    .min(1, { message: '课程资料网盘链接不能为空' })
    .url({ message: '课程资料网盘链接格式不正确' })
    .max(500, { message: '课程资料网盘链接长度不能超过500个字符' }),
  courseSummary: requiredString('课程简介', 50),
  learningGoals: requiredString('学习目标', 50),
  targetAudience: requiredString('适合人群', 50),
});

export const completeChapterPracticeSchema = z.object({
  chapterId: positiveInt('章节'),
  practiceMode: practiceModeSchema,
  segmented: z.boolean().optional(),
  totalPracticeSeconds: nonNegativeInt('累计练习时长').optional(),
  durationSeconds: nonNegativeInt('练习时长').optional(),
  currentSentenceIndex: nonNegativeInt('当前句序').optional(),
  currentPracticeItemIndex: nonNegativeInt('当前练习项序号').optional(),
  completedSentencePublicId: sentencePublicIdSchema.optional(),
  completedSentencePublicIds: z.array(sentencePublicIdSchema).optional(),
});

export const completeChapterPracticeByPublicIdSchema = completeChapterPracticeSchema
  .omit({ chapterId: true })
  .extend({ chapterPublicId: chapterPublicIdSchema });

export const touchChapterPracticeSchema = z.object({
  chapterId: positiveInt('章节'),
  practiceMode: practiceModeSchema,
  segmented: z.boolean().optional(),
  totalPracticeSeconds: nonNegativeInt('累计练习时长').optional(),
  durationSeconds: nonNegativeInt('练习时长').optional(),
  currentSentenceIndex: nonNegativeInt('当前句序').optional(),
  currentPracticeItemIndex: nonNegativeInt('当前练习项序号').optional(),
  completedSentencePublicId: sentencePublicIdSchema.optional(),
  completedSentencePublicIds: z.array(sentencePublicIdSchema).optional(),
});

export const touchChapterPracticeByPublicIdSchema = touchChapterPracticeSchema
  .omit({ chapterId: true })
  .extend({ chapterPublicId: chapterPublicIdSchema });

export const resetChapterPracticeSchema = z.object({
  chapterId: positiveInt('章节'),
  practiceMode: practiceModeSchema,
  segmented: z.boolean().optional(),
});

export const resetChapterPracticeByPublicIdSchema = resetChapterPracticeSchema
  .omit({ chapterId: true })
  .extend({ chapterPublicId: chapterPublicIdSchema });

export const recordReviewSentenceSchema = z.object({
  sentenceId: positiveInt('句子'),
  wrongCount: nonNegativeInt('错误次数').optional(),
});

export const recordReviewSentenceByPublicIdSchema = recordReviewSentenceSchema
  .omit({ sentenceId: true })
  .extend({ sentencePublicId: sentencePublicIdSchema });

export const recordReviewWordSchema = z.object({
  word: requiredString('单词', 120),
  meaning: optionalTrimmedString('词义', 300),
  wrongCount: nonNegativeInt('错误次数').optional(),
  sentencePublicId: sentencePublicIdSchema.optional(),
});

export const reviewItemTypeSchema = z.enum(['sentence', 'word']);
export const reviewSourceTypeSchema = z.enum(['wrong_sentence', 'wrong_word', 'fav_sentence', 'fav_word']);
export const reviewSubmitResultSchema = z.enum(['pass', 'fail']);

export const addReviewFavoriteSentenceSchema = z.object({
  sentencePublicId: sentencePublicIdSchema,
  chineseText: optionalTrimmedString('中文释义', 500),
});

export const addReviewFavoriteWordSchema = z.object({
  word: requiredString('单词', 120),
  meaning: optionalTrimmedString('词义', 300),
});

export const submitReviewItemSchema = z.object({
  reviewItemId: positiveInt('复习项'),
  result: reviewSubmitResultSchema,
});

export const reviewPlanDayKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, {
  message: '复习计划日期格式不正确',
});

export const submitReviewPracticeSchema = z.object({
  planDayKey: reviewPlanDayKeySchema,
  results: z
    .array(
      z.object({
        reviewItemId: positiveInt('复习项'),
        result: reviewSubmitResultSchema,
      }),
    )
    .min(1, { message: '至少提交一个复习结果' })
    .max(20, { message: '单次最多提交20个复习结果' }),
});

export const syncReviewPracticeTimeSchema = z.object({
  planDayKey: reviewPlanDayKeySchema,
  totalPracticeSeconds: nonNegativeInt('累计练习时长'),
});

export const reviewBookTodayQuerySchema = z
  .object({
    itemType: reviewItemTypeSchema.optional(),
    sourceType: reviewSourceTypeSchema.optional(),
  })
  .strict();

export const reviewBookLibraryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    keyword: z.string().trim().max(100).optional(),
    category: z.enum(['all', 'wrong', 'fav_sentence', 'fav_word']).default('all'),
    coursePublicId: coursePublicIdSchema.optional(),
    dueToday: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .optional()
      .transform((value) => value === true || value === 'true'),
  })
  .strict();

export const clearReviewBookSchema = z
  .object({
    keyword: z.string().trim().max(100).optional(),
    category: z.enum(['all', 'wrong', 'fav_sentence', 'fav_word']).default('all'),
    coursePublicId: z.union([coursePublicIdSchema, z.literal('uncategorized')]).optional(),
    dueToday: z.boolean().default(false),
  })
  .strict();

export const chapterProgressQuerySchema = z
  .object({
    courseId: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === undefined || v === '' ? undefined : Number(v)))
      .refine((v) => v === undefined || (Number.isInteger(v) && v > 0), {
        message: '课程ID必须为正整数',
      }),
    coursePublicId: coursePublicIdSchema.optional(),
  })
  .strict();

export type IdParam = z.infer<typeof idParamSchema>;
export type CourseIdParam = z.infer<typeof courseIdParamSchema>;
export type ChapterIdParam = z.infer<typeof chapterIdParamSchema>;
export type CoursePublicIdParam = z.infer<typeof coursePublicIdParamSchema>;
export type ChapterPublicIdParam = z.infer<typeof chapterPublicIdParamSchema>;
export type SentencePublicIdParam = z.infer<typeof sentencePublicIdParamSchema>;
export type UserIdParam = z.infer<typeof userIdParamSchema>;
export type ChapterListQuery = z.infer<typeof chapterListQuerySchema>;
export type SentenceListQuery = z.infer<typeof sentenceListQuerySchema>;
export type TtsQuery = z.infer<typeof ttsQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type PhonePasswordLoginInput = z.infer<typeof phonePasswordLoginSchema>;
export type PhoneCodeLoginInput = z.infer<typeof phoneCodeLoginSchema>;
export type PhoneSendCodeInput = z.infer<typeof phoneSendCodeSchema>;
export type AbnormalBehaviorReportInput = z.infer<typeof abnormalBehaviorReportSchema>;
export type PhoneRegisterInput = z.infer<typeof phoneRegisterSchema>;
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;
export type ResetPasswordByCodeInput = z.infer<typeof resetPasswordByCodeSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type MeAppConfig = z.infer<typeof meAppConfigSchema>;
export type PracticeMode = z.infer<typeof practiceModeSchema>;
export type LearningUnitStage = z.infer<typeof learningUnitStageSchema>;
export type LearningUnit = z.infer<typeof learningUnitSchema>;
export type GrammarUnitRole = z.infer<typeof grammarUnitRoleSchema>;
export type GrammarUnit = z.infer<typeof grammarUnitSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateCourseCategoryInput = z.infer<typeof createCourseCategorySchema>;
export type UpdateCourseCategoryInput = z.infer<typeof updateCourseCategorySchema>;
export type CreateChapterInput = z.infer<typeof createChapterSchema>;
export type UpdateChapterInput = z.infer<typeof updateChapterSchema>;
export type MergeChaptersInput = z.infer<typeof mergeChaptersSchema>;
export type CreateSentenceInput = z.infer<typeof createSentenceSchema>;
export type UpdateSentenceInput = z.infer<typeof updateSentenceSchema>;
export type DailyQuoteDate = z.infer<typeof dailyQuoteDateSchema>;
export type DailyQuoteSource = z.infer<typeof dailyQuoteSourceSchema>;
export type DailyQuoteStatus = z.infer<typeof dailyQuoteStatusSchema>;
export type DailyQuoteListQuery = z.infer<typeof dailyQuoteListQuerySchema>;
export type CreateDailyQuoteInput = z.infer<typeof createDailyQuoteSchema>;
export type UpdateDailyQuoteInput = z.infer<typeof updateDailyQuoteSchema>;
export type LegalDocTypeInput = z.infer<typeof legalDocTypeSchema>;
export type LegalDocStatusInput = z.infer<typeof legalDocStatusSchema>;
export type LegalListQuery = z.infer<typeof legalListQuerySchema>;
export type CreateLegalDocumentInput = z.infer<typeof createLegalDocumentSchema>;
export type UpdateLegalDocumentInput = z.infer<typeof updateLegalDocumentSchema>;
export type LegalConsentInput = z.infer<typeof legalConsentSchema>;
export type CreateLearnedCourseInput = z.infer<typeof createLearnedCourseSchema>;
export type CreateLearnedCourseByPublicIdInput = z.infer<typeof createLearnedCourseByPublicIdSchema>;
export type CreateCourseRequestInput = z.infer<typeof createCourseRequestSchema>;
export type CompleteChapterPracticeInput = z.infer<typeof completeChapterPracticeSchema>;
export type CompleteChapterPracticeByPublicIdInput = z.infer<typeof completeChapterPracticeByPublicIdSchema>;
export type TouchChapterPracticeInput = z.infer<typeof touchChapterPracticeSchema>;
export type TouchChapterPracticeByPublicIdInput = z.infer<typeof touchChapterPracticeByPublicIdSchema>;
export type RecordReviewSentenceInput = z.infer<typeof recordReviewSentenceSchema>;
export type RecordReviewSentenceByPublicIdInput = z.infer<typeof recordReviewSentenceByPublicIdSchema>;
export type RecordReviewWordInput = z.infer<typeof recordReviewWordSchema>;
export type ReviewItemType = z.infer<typeof reviewItemTypeSchema>;
export type ReviewSourceType = z.infer<typeof reviewSourceTypeSchema>;
export type ReviewSubmitResult = z.infer<typeof reviewSubmitResultSchema>;
export type AddReviewFavoriteSentenceInput = z.infer<typeof addReviewFavoriteSentenceSchema>;
export type AddReviewFavoriteWordInput = z.infer<typeof addReviewFavoriteWordSchema>;
export type SubmitReviewItemInput = z.infer<typeof submitReviewItemSchema>;
export type SubmitReviewPracticeInput = z.infer<typeof submitReviewPracticeSchema>;
export type SyncReviewPracticeTimeInput = z.infer<typeof syncReviewPracticeTimeSchema>;
export type ReviewBookTodayQuery = z.infer<typeof reviewBookTodayQuerySchema>;
export type ReviewBookLibraryQuery = z.infer<typeof reviewBookLibraryQuerySchema>;
export type ClearReviewBookInput = z.infer<typeof clearReviewBookSchema>;
export type ChapterProgressQuery = z.infer<typeof chapterProgressQuerySchema>;
export type ResetChapterPracticeInput = z.infer<typeof resetChapterPracticeSchema>;
export type ResetChapterPracticeByPublicIdInput = z.infer<typeof resetChapterPracticeByPublicIdSchema>;
