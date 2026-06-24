import type { GrammarUnit, Sentence, SentenceWordMeta } from '../../../api/types';

export const LANDING_WORD_META: SentenceWordMeta[] = [
  { word: 'I', usPhonetic: 'aɪ', ukPhonetic: 'aɪ', pos: 'PRON', meaning: '我' },
  { word: 'can', usPhonetic: 'kæn', ukPhonetic: 'kæn', pos: 'AUX', meaning: '可以；能够' },
  { word: 'learn', usPhonetic: 'lɝːn', ukPhonetic: 'lɜːn', pos: 'VERB', meaning: '学习' },
  { word: 'English', usPhonetic: 'ˈɪŋɡlɪʃ', ukPhonetic: 'ˈɪŋɡlɪʃ', pos: 'NOUN', meaning: '英语' },
  { word: 'step', usPhonetic: 'step', ukPhonetic: 'step', pos: 'NOUN', meaning: '步骤；一步' },
  { word: 'by', usPhonetic: 'baɪ', ukPhonetic: 'baɪ', pos: 'ADP', meaning: '通过；按照' },
  { word: 'step', usPhonetic: 'step', ukPhonetic: 'step', pos: 'NOUN', meaning: '步骤；一步' },
];

export const LANDING_GRAMMAR_UNITS: GrammarUnit[] = [
  {
    id: 'landing-grammar-subject',
    role: 'subject',
    text: 'I',
    chineseText: '我',
    explanation: '句子的主语，说明是谁在学习英语。',
    order: 1,
  },
  {
    id: 'landing-grammar-modal',
    role: 'predicate',
    text: 'can learn',
    chineseText: '可以学习',
    explanation: 'can 是情态动词，后面接动词原形 learn，表达“能够做某事”。',
    order: 2,
  },
  {
    id: 'landing-grammar-object',
    role: 'object',
    text: 'English',
    chineseText: '英语',
    explanation: '宾语，说明学习的内容是英语。',
    order: 3,
  },
  {
    id: 'landing-grammar-adverbial',
    role: 'adverbial',
    text: 'step by step',
    chineseText: '一步一步地',
    explanation: '方式状语，说明学习英语的方式是循序渐进。',
    order: 4,
  },
];

export const LANDING_PRACTICE_SENTENCE = {
  englishText: 'I can learn English step by step.',
  chineseText: '我可以一步一步学英语。',
  wordMeta: LANDING_WORD_META,
  grammarUnits: LANDING_GRAMMAR_UNITS,
} satisfies Pick<Sentence, 'englishText' | 'chineseText' | 'wordMeta' | 'grammarUnits'>;

export const LANDING_OVERALL_PHONETIC = 'aɪ kæn lɝːn ˈɪŋɡlɪʃ step baɪ step';
