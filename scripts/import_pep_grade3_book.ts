import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import OpenAI from 'openai';
import { env } from '../apps/api-elysia/src/lib/env.ts';
import { prisma } from '../apps/api-elysia/src/lib/prisma.ts';
import { AiService } from '../apps/api-elysia/src/modules/ai/ai.service.ts';

type PageMap = Map<number, string>;

type ChapterSpec = {
  unit: string;
  title: string;
  description: string;
  pages: number[];
};

type ExtractionPayload = {
  items: string[];
};

const ROOT = resolve(process.cwd(), '..', '..');
const OCR_FILES = [
  resolve(ROOT, '.codex-tmp/ocr-book.txt'),
  resolve(ROOT, '.codex-tmp/ocr-tail.txt'),
];
const CACHE_DIR = resolve(ROOT, '.codex-tmp');
const EXTRACTION_CACHE_PATH = resolve(CACHE_DIR, 'pep-import-extraction-cache.json');
const META_CACHE_PATH = resolve(CACHE_DIR, 'pep-import-meta-cache.json');
const IMPORT_SUMMARY_PATH = resolve(CACHE_DIR, 'pep-import-summary.json');

const COURSE_TITLE = '人教PEP英语三年级上册';
const COURSE_DESCRIPTION =
  '基于人教版 PEP 三年级英语上册教材整理，按 Unit 与课内板块拆分为可练习句子。';
const CATEGORY_NAME = '人教PEP教材';

const CHAPTER_SPECS: ChapterSpec[] = [
  { unit: 'Unit 1 Making friends', title: 'Part A', description: '问候、介绍姓名与基础身体部位', pages: [10, 11, 12] },
  { unit: 'Unit 1 Making friends', title: 'Part B', description: '描述好朋友应有的行为', pages: [14, 15, 16] },
  { unit: 'Unit 2 Different families', title: 'Part A', description: '介绍家庭成员', pages: [22, 23, 24] },
  { unit: 'Unit 2 Different families', title: 'Part B', description: '描述不同的家庭成员关系', pages: [26, 27, 28] },
  { unit: 'Unit 3 Amazing animals', title: 'Part A', description: '谈论宠物与喜欢的动物', pages: [34, 35, 36] },
  { unit: 'Unit 3 Amazing animals', title: 'Part B', description: '谈论野生动物', pages: [38, 39, 40] },
  { unit: 'Unit 4 Plants around us', title: 'Part A', description: '谈论水果偏好', pages: [46, 47, 48] },
  { unit: 'Unit 4 Plants around us', title: 'Part B', description: '谈论如何帮助植物生长', pages: [50, 51, 52] },
  { unit: 'Unit 5 The colourful world', title: 'Part A', description: '谈论看到的颜色', pages: [59, 60, 61] },
  { unit: 'Unit 5 The colourful world', title: 'Part B', description: '谈论喜欢的颜色和颜色的用途', pages: [63, 64, 65] },
  { unit: 'Unit 6 Useful numbers', title: 'Part A', description: '询问年龄和基础数字', pages: [71, 72, 73] },
  { unit: 'Unit 6 Useful numbers', title: 'Part B', description: '询问数量与价格', pages: [75, 76, 77] },
];

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    dryRun: false,
    limit: Number.POSITIVE_INFINITY,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--limit') {
      options.limit = Number(args[index + 1] || '0') || Number.POSITIVE_INFINITY;
      index += 1;
    }
  }

  return options;
}

function loadPageMap() {
  const map: PageMap = new Map();
  for (const filePath of OCR_FILES) {
    const source = readFileSync(filePath, 'utf8');
    const pattern = /=== PAGE (\d+) ===\n([\s\S]*?)(?=\n=== PAGE \d+ ===|\s*$)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source))) {
      map.set(Number(match[1]), match[2].trim());
    }
  }
  return map;
}

function loadJsonCache<T>(path: string): Record<string, T> {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}

function saveJsonCache(path: string, payload: unknown) {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(path, JSON.stringify(payload, null, 2));
}

function normalizeJsonText(content: string) {
  return content
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

function buildChapterText(spec: ChapterSpec, pages: PageMap) {
  return spec.pages
    .map((pageNumber) => `=== PAGE ${pageNumber} ===\n${pages.get(pageNumber)?.trim() || ''}`)
    .join('\n\n');
}

function normalizeExtractedItems(items: string[]) {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const raw of items) {
    const value = raw
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;!?])/g, '$1')
      .trim();
    if (!value) continue;
    if (/^(listen|look|read|write|circle|tick|match|step|self-assessment|part|unit)\b/i.test(value)) continue;
    if (/^[A-Z]\.?$/.test(value)) continue;
    if (/^\d+$/.test(value)) continue;
    if (seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    normalized.push(value);
  }

  return normalized;
}

const client = new OpenAI({
  apiKey: env.openaiApiKey,
  baseURL: env.openaiBaseUrl,
});

async function extractItemsFromChapter(rawText: string, spec: ChapterSpec) {
  const completion = await client.chat.completions.create({
    model: env.openaiModel,
    messages: [
      {
        role: 'system',
        content:
          '你是小学英语教材清洗助手。你必须只返回严格 JSON，不要附带解释。你不会凭空编造教材没有出现的内容。',
      },
      {
        role: 'user',
        content: [
          `当前章节: ${spec.unit} · ${spec.title}`,
          `章节说明: ${spec.description}`,
          '请根据下面 OCR 文本，提取适合导入英语句子练习系统的英文学习条目。',
          '返回 JSON 结构: {"items":["..."]}',
          '规则:',
          '1) 保留对话句子、阅读句子、chant/song 的单行、适合练习的短语、词汇项。',
          '2) 去掉页码、栏目标题、Unit/Part/Project/Reading time、操作说明、序号、明显 OCR 噪音、人物名单。',
          '3) 修复被换行拆开的英文句子。',
          '4) 对于词汇页，单个词可以保留，例如 ear, eye, rabbit。',
          '5) 不要添加教材里没有的新内容。',
          '6) 因为练习系统按顺序学习，items 必须保持教材原顺序。',
          '7) 对教材里纯重复、明显只是排版重复的句子去重；如果是对话内容本身不同轮次，不要误删。',
          '8) 只返回 JSON，不要 markdown 代码块。',
          '',
          rawText,
        ].join('\n'),
      },
    ],
    temperature: 0.2,
    response_format: { type: 'json_object' },
    max_tokens: 4096,
    stream: false,
  } as any);

  const content = completion.choices?.[0]?.message?.content?.trim() || '';
  const parsed = JSON.parse(normalizeJsonText(content)) as ExtractionPayload;
  return normalizeExtractedItems(Array.isArray(parsed.items) ? parsed.items : []);
}

async function ensureCategory() {
  const existing = await prisma.courseCategory.findFirst({
    where: { name: CATEGORY_NAME, deletedAt: null },
  });
  if (existing) return existing.id;

  const created = await prisma.courseCategory.create({
    data: {
      name: CATEGORY_NAME,
      order: 100,
    },
  });
  return created.id;
}

async function main() {
  if (!env.openaiApiKey) {
    throw new Error('未配置可用的大模型密钥，无法补全教材字段');
  }

  const options = parseArgs();
  const pageMap = loadPageMap();
  const extractionCache = loadJsonCache<string[]>(EXTRACTION_CACHE_PATH);
  const metaCache = loadJsonCache<any>(META_CACHE_PATH);
  const aiService = new AiService();

  const courseExists = await prisma.course.findFirst({
    where: { title: COURSE_TITLE, deletedAt: null },
    select: { id: true },
  });
  if (courseExists && !options.dryRun) {
    throw new Error(`课程《${COURSE_TITLE}》已存在，停止导入以避免重复`);
  }

  const chapters = CHAPTER_SPECS.slice(0, options.limit);
  const chapterPayloads: Array<{
    spec: ChapterSpec;
    items: Array<{ englishText: string; chineseText: string; wordMeta: any[]; practiceUnits: any[] }>;
  }> = [];

  for (const spec of chapters) {
    const cacheKey = `${spec.unit}__${spec.title}`;
    const rawText = buildChapterText(spec, pageMap);
    const extracted =
      extractionCache[cacheKey] && extractionCache[cacheKey].length
        ? extractionCache[cacheKey]
        : await extractItemsFromChapter(rawText, spec);

    extractionCache[cacheKey] = extracted;
    saveJsonCache(EXTRACTION_CACHE_PATH, extractionCache);

    const items = [];
    for (const englishText of extracted) {
      const normalizedKey = englishText.trim();
      let aiResult = metaCache[normalizedKey];
      if (!aiResult) {
        aiResult = await aiService.generateWordMeta(normalizedKey);
        metaCache[normalizedKey] = aiResult;
        saveJsonCache(META_CACHE_PATH, metaCache);
      }

      items.push({
        englishText: normalizedKey,
        chineseText: aiResult.chineseText || '',
        wordMeta: aiResult.wordMeta || [],
        practiceUnits: aiResult.practiceUnits || [],
      });
    }

    chapterPayloads.push({ spec, items });
  }

  saveJsonCache(
    IMPORT_SUMMARY_PATH,
    chapterPayloads.map((chapter, index) => ({
      order: index,
      unit: chapter.spec.unit,
      title: chapter.spec.title,
      description: chapter.spec.description,
      sentenceCount: chapter.items.length,
      samples: chapter.items.slice(0, 5).map((item) => item.englishText),
    })),
  );

  if (options.dryRun) {
    console.log(JSON.stringify({ dryRun: true, chapters: chapterPayloads.length, summaryPath: IMPORT_SUMMARY_PATH }, null, 2));
    return;
  }

  const categoryId = await ensureCategory();
  const course = await prisma.course.create({
    data: {
      title: COURSE_TITLE,
      description: COURSE_DESCRIPTION,
      categoryId,
      coverKey: null,
    },
  });

  for (const [chapterIndex, chapter] of chapterPayloads.entries()) {
    const createdChapter = await prisma.chapter.create({
      data: {
        courseId: course.id,
        order: chapterIndex,
        title: `${chapter.spec.unit} · ${chapter.spec.title}`,
        description: chapter.spec.description,
      },
    });

    for (const [sentenceIndex, item] of chapter.items.entries()) {
      await prisma.sentence.create({
        data: {
          chapterId: createdChapter.id,
          order: sentenceIndex,
          englishText: item.englishText,
          chineseText: item.chineseText,
          audioUrl: null,
          wordMeta: item.wordMeta as any,
          practiceUnits: item.practiceUnits as any,
        },
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        imported: true,
        courseId: course.id,
        title: COURSE_TITLE,
        chapters: chapterPayloads.length,
        summaryPath: IMPORT_SUMMARY_PATH,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
