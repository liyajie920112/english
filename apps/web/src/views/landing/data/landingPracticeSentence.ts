import type { GrammarUnit, LearningUnit, Sentence, SentenceWordMeta } from '../../../api/types';

export interface LandingPracticeUnit extends LearningUnit {
  audioSrc: string;
}

export interface LandingPracticeSentence extends Pick<Sentence, 'englishText' | 'chineseText' | 'wordMeta' | 'grammarUnits'> {
  id: string;
  audioSrc: string;
  overallPhonetic: string;
  learningUnits: LandingPracticeUnit[];
}

const LANDING_WORD_META: SentenceWordMeta[] = [
  { word: 'I', usPhonetic: 'aɪ', ukPhonetic: 'aɪ', pos: 'PRON', meaning: '我' },
  { word: 'like', usPhonetic: 'laɪk', ukPhonetic: 'laɪk', pos: 'VERB', meaning: '喜欢' },
  { word: 'to', usPhonetic: 'tuː', ukPhonetic: 'tuː', pos: 'PART', meaning: '（不定式符号）' },
  { word: 'drink', usPhonetic: 'drɪŋk', ukPhonetic: 'drɪŋk', pos: 'VERB', meaning: '喝' },
  { word: 'a', usPhonetic: 'ə', ukPhonetic: 'ə', pos: 'DET', meaning: '一个' },
  { word: 'cup', usPhonetic: 'kʌp', ukPhonetic: 'kʌp', pos: 'NOUN', meaning: '杯子' },
  { word: 'of', usPhonetic: 'ʌv', ukPhonetic: 'ɒv', pos: 'ADP', meaning: '的' },
  { word: 'coffee', usPhonetic: 'ˈkɔːfi', ukPhonetic: 'ˈkɒfi', pos: 'NOUN', meaning: '咖啡' },
  { word: 'every', usPhonetic: 'ˈevri', ukPhonetic: 'ˈevri', pos: 'DET', meaning: '每一' },
  { word: 'day', usPhonetic: 'deɪ', ukPhonetic: 'deɪ', pos: 'NOUN', meaning: '天' },
];

const LANDING_GRAMMAR_UNITS: GrammarUnit[] = [
  {
    id: 'landing-coffee-subject',
    role: 'subject',
    text: 'I',
    chineseText: '我',
    explanation: '动作的执行者',
    order: 1,
  },
  {
    id: 'landing-coffee-predicate',
    role: 'predicate',
    text: 'like',
    chineseText: '喜欢',
    explanation: '谓语动词，表示喜好',
    order: 2,
  },
  {
    id: 'landing-coffee-object',
    role: 'object',
    text: 'to drink a cup of coffee',
    chineseText: '每天喝一杯咖啡',
    explanation: '不定式短语作宾语，说明喜欢的内容',
    order: 3,
  },
  {
    id: 'landing-coffee-infinitive-predicate',
    role: 'predicate',
    text: 'to drink',
    chineseText: '喝',
    explanation: '不定式中的谓语动词',
    order: 4,
  },
  {
    id: 'landing-coffee-infinitive-object',
    role: 'object',
    text: 'a cup of coffee',
    chineseText: '一杯咖啡',
    explanation: 'drink的宾语，表示喝的东西',
    order: 5,
  },
  {
    id: 'landing-coffee-adverbial',
    role: 'adverbial',
    text: 'every day',
    chineseText: '每天',
    explanation: '时间状语，表示频率',
    order: 6,
  },
];

const LANDING_LEARNING_UNITS: LandingPracticeUnit[] = [
  {
    id: 'landing-coffee-phrase-1',
    stage: 'phrase',
    text: 'I like to drink',
    chineseText: '我喜欢喝',
    order: 1,
    audioSrc: '/sounds/landing/coffee-sentence.mp3',
  },
  {
    id: 'landing-coffee-phrase-2',
    stage: 'phrase',
    text: 'a cup of coffee',
    chineseText: '一杯咖啡',
    order: 2,
    audioSrc: '/sounds/landing/coffee-sentence.mp3',
  },
  {
    id: 'landing-coffee-phrase-3',
    stage: 'phrase',
    text: 'every day',
    chineseText: '每天',
    order: 3,
    audioSrc: '/sounds/landing/coffee-sentence.mp3',
  },
  {
    id: 'landing-coffee-sentence',
    stage: 'sentence',
    text: 'I like to drink a cup of coffee every day.',
    chineseText: '我每天喜欢喝一杯咖啡。',
    order: 4,
    audioSrc: '/sounds/landing/coffee-sentence.mp3',
  },
];

export const LANDING_PRACTICE_SENTENCE: LandingPracticeSentence = {
  id: 'landing-coffee',
  englishText: 'I like to drink a cup of coffee every day.',
  chineseText: '我每天喜欢喝一杯咖啡。',
  audioSrc: '/sounds/landing/coffee-sentence.mp3',
  overallPhonetic: 'aɪ laɪk tuː drɪŋk ə kʌp əv ˈkɔːfi ˈevri deɪ',
  wordMeta: LANDING_WORD_META,
  grammarUnits: LANDING_GRAMMAR_UNITS,
  learningUnits: LANDING_LEARNING_UNITS,
};

export const LANDING_PRACTICE_SENTENCES: LandingPracticeSentence[] = [LANDING_PRACTICE_SENTENCE];
export { LANDING_GRAMMAR_UNITS, LANDING_OVERALL_PHONETIC, LANDING_WORD_META };
const LANDING_OVERALL_PHONETIC = LANDING_PRACTICE_SENTENCE.overallPhonetic;
