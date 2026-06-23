import type { GrammarUnit, Sentence, SentenceWordMeta } from '../../../api/types';

export const LANDING_WORD_META: SentenceWordMeta[] = [
  { word: 'Small', usPhonetic: 'smɔːl', ukPhonetic: 'smɔːl', pos: 'ADJ', meaning: '小的；微小的' },
  { word: 'steps', usPhonetic: 'steps', ukPhonetic: 'steps', pos: 'NOUN', meaning: '步伐；步骤' },
  { word: 'every', usPhonetic: 'ˈevri', ukPhonetic: 'ˈevri', pos: 'DET', meaning: '每一个；每次' },
  { word: 'day', usPhonetic: 'deɪ', ukPhonetic: 'deɪ', pos: 'NOUN', meaning: '一天；日子' },
  { word: 'lead', usPhonetic: 'liːd', ukPhonetic: 'liːd', pos: 'VERB', meaning: '通向；带来' },
  { word: 'to', usPhonetic: 'tə', ukPhonetic: 'tə', pos: 'ADP', meaning: '向；到' },
  { word: 'big', usPhonetic: 'bɪɡ', ukPhonetic: 'bɪɡ', pos: 'ADJ', meaning: '大的；重大的' },
  { word: 'changes', usPhonetic: 'ˈtʃeɪndʒɪz', ukPhonetic: 'ˈtʃeɪndʒɪz', pos: 'NOUN', meaning: '改变；变化' },
];

export const LANDING_GRAMMAR_UNITS: GrammarUnit[] = [
  {
    id: 'landing-grammar-subject',
    role: 'subject',
    text: 'Small steps',
    chineseText: '微小的步伐',
    explanation: '句子的主语，说明什么会带来改变。',
    order: 1,
  },
  {
    id: 'landing-grammar-small',
    role: 'attributive',
    text: 'Small',
    chineseText: '微小的',
    explanation: '形容词作定语，修饰 steps。',
    order: 2,
  },
  {
    id: 'landing-grammar-time',
    role: 'adverbial',
    text: 'every day',
    chineseText: '每天',
    explanation: '时间状语，说明动作发生的频率。',
    order: 3,
  },
  {
    id: 'landing-grammar-predicate',
    role: 'predicate',
    text: 'lead',
    chineseText: '通向；带来',
    explanation: '谓语动词，描述主语产生的结果。',
    order: 4,
  },
  {
    id: 'landing-grammar-complement',
    role: 'complement',
    text: 'to big changes',
    chineseText: '通向巨大的改变',
    explanation: '介词短语补充说明 lead 的方向和结果。',
    order: 5,
  },
  {
    id: 'landing-grammar-big',
    role: 'attributive',
    text: 'big',
    chineseText: '巨大的',
    explanation: '形容词作定语，修饰 changes。',
    order: 6,
  },
];

export const LANDING_PRACTICE_SENTENCE = {
  englishText: 'Small steps every day lead to big changes.',
  chineseText: '每天迈出一小步，终会带来大改变。',
  wordMeta: LANDING_WORD_META,
  grammarUnits: LANDING_GRAMMAR_UNITS,
} satisfies Pick<Sentence, 'englishText' | 'chineseText' | 'wordMeta' | 'grammarUnits'>;

export const LANDING_OVERALL_PHONETIC =
  'smɔːl steps ˈevri deɪ liːd tə bɪɡ ˈtʃeɪndʒɪz';
