import { GRAMMAR_UNIT_ROLE_NAME_MAP, type GrammarUnitRole, type LearningUnitStage } from '@english/schemas';

export interface SentenceWordMetaItem {
  word: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  pos?: string;
  tag?: string;
  entType?:
    | 'PERSON'
    | 'ORG'
    | 'GPE'
    | 'LOC'
    | 'PRODUCT'
    | 'EVENT'
    | 'WORK_OF_ART'
    | 'LAW'
    | 'LANGUAGE'
    | 'DATE'
    | 'TIME'
    | 'PERCENT'
    | 'MONEY'
    | 'QUANTITY'
    | 'ORDINAL'
    | 'CARDINAL';
  meaning?: string;
}

interface SentenceLike {
  id?: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  analysis?: string | null;
  wordMeta?: unknown;
  learningUnits?: unknown;
  grammarUnits?: unknown;
  teachingNotes?: unknown;
  order?: number;
  chapterId?: number;
}

interface SentenceLearningUnit {
  id: string;
  stage: LearningUnitStage;
  text: string;
  chineseText?: string;
  usPhonetic?: string;
  ukPhonetic?: string;
  order: number;
  source?: string;
  role?: string;
}

interface SentenceGrammarUnit {
  id: string;
  role: GrammarUnitRole;
  text: string;
  chineseText?: string;
  explanation?: string;
  order: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeString(value: unknown) {
  const raw = String(value || '').trim();
  return raw || undefined;
}

function normalizeWordMeta(value: unknown): SentenceWordMetaItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    const word = normalizeString(item.word);
    if (!word) return [];
    const legacyPosTag = normalizeString(item.posTag);
    const entTypeFromLegacy =
      legacyPosTag === 'person_name' ? 'PERSON' : undefined;
    return [
      {
        word,
        usPhonetic: normalizeString(item.usPhonetic),
        ukPhonetic: normalizeString(item.ukPhonetic),
        pos: normalizeString(item.pos),
        tag: normalizeString(item.tag),
        entType:
          (normalizeString(item.entType) as SentenceWordMetaItem['entType']) ||
          entTypeFromLegacy,
        meaning: normalizeString(item.meaning),
      } satisfies SentenceWordMetaItem,
    ];
  });
}

function normalizeLearningUnits(value: unknown): SentenceLearningUnit[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!isRecord(item)) return null;
      const id = normalizeString(item.id);
      const stage = normalizeString(item.stage) as LearningUnitStage | undefined;
      const text = normalizeString(item.text);
      const order = Number(item.order);
      if (!id || !stage || !text || !Number.isInteger(order) || order < 0) return null;
      return {
        id,
        stage,
        text,
        ...(normalizeString(item.chineseText) ? { chineseText: normalizeString(item.chineseText) } : {}),
        ...(normalizeString(item.usPhonetic) ? { usPhonetic: normalizeString(item.usPhonetic) } : {}),
        ...(normalizeString(item.ukPhonetic) ? { ukPhonetic: normalizeString(item.ukPhonetic) } : {}),
        order,
        ...(normalizeString(item.source) ? { source: normalizeString(item.source) } : {}),
        ...(normalizeString(item.role) ? { role: normalizeString(item.role) } : {}),
      } satisfies SentenceLearningUnit;
    })
    .filter((item): item is SentenceLearningUnit => !!item)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

function normalizeGrammarUnits(value: unknown): SentenceGrammarUnit[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      if (!isRecord(item)) return null;
      const id = normalizeString(item.id) || `g${index + 1}`;
      const role = normalizeString(item.role) as GrammarUnitRole | undefined;
      const text = normalizeString(item.text);
      const order = Number(item.order ?? index + 1);
      if (!role || !(role in GRAMMAR_UNIT_ROLE_NAME_MAP) || !text || !Number.isInteger(order) || order < 0) return null;
      return {
        id,
        role,
        text,
        ...(normalizeString(item.chineseText) ? { chineseText: normalizeString(item.chineseText) } : {}),
        ...(normalizeString(item.explanation) ? { explanation: normalizeString(item.explanation) } : {}),
        order,
      } satisfies SentenceGrammarUnit;
    })
    .filter((item): item is SentenceGrammarUnit => !!item)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((item, index) => ({ ...item, id: item.id || `g${index + 1}`, order: index + 1 }));
}

export function toLearningSentence(sentence: SentenceLike) {
  return {
    ...('id' in sentence ? { id: sentence.id } : {}),
    englishText: sentence.englishText,
    chineseText: sentence.chineseText ?? null,
    audioUrl: sentence.audioUrl ?? null,
    analysis: normalizeString(sentence.analysis) ?? null,
    wordMeta: normalizeWordMeta(sentence.wordMeta),
    learningUnits: normalizeLearningUnits(sentence.learningUnits),
    grammarUnits: normalizeGrammarUnits(sentence.grammarUnits),
    ...('order' in sentence ? { order: sentence.order ?? 0 } : {}),
    ...('chapterId' in sentence ? { chapterId: sentence.chapterId } : {}),
  };
}

export function toSentenceApiShape(
  sentence: SentenceLike,
  options: {
    includeTeachingNotes?: boolean;
  } = {},
) {
  return {
    ...toLearningSentence(sentence),
    ...(options.includeTeachingNotes && isRecord(sentence.teachingNotes)
      ? { teachingNotes: sentence.teachingNotes }
      : {}),
  };
}
