export type PracticeDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type PracticeMode = 'translate' | 'dictation' | 'listening';
export type PracticeUnitType = 'sentence' | 'chunk' | 'combo_chunk' | 'phrase_word';

export interface PracticeUnit {
  type: PracticeUnitType;
  text: string;
  answerText: string;
  order: number;
  meta?: Record<string, unknown> | null;
}

export interface SentenceWordMeta {
  word: string;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  pos?: string | null;
  posTag?:
    | 'noun'
    | 'verb'
    | 'adjective'
    | 'adverb'
    | 'pronoun'
    | 'preposition'
    | 'article'
    | 'modal'
    | 'conjunction'
    | 'interjection'
    | 'phrase'
    | 'person_name'
    | null;
  meaning?: string | null;
}

export interface Sentence {
  id: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  wordMeta?: SentenceWordMeta[] | null;
  practiceUnits?: PracticeUnit[] | null;
  order: number;
  chapterId: number;
}

export interface Chapter {
  id: number;
  title: string;
  description?: string | null;
  order: number;
  courseId: number;
  sentences?: Sentence[];
  userProgress?: ChapterProgress | null;
}

export interface Course {
  id: number;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  categoryId?: number | null;
  chapters?: Chapter[];
}

export interface ChapterProgress {
  chapterId: number;
  completionCount: number;
  totalPracticeSeconds: number;
  currentSentenceIndex: number;
  currentPracticeItemIndex: number;
  beginnerPracticeItemIndex: number;
  intermediatePracticeItemIndex: number;
  advancedPracticeItemIndex: number;
  translateBeginnerPracticeItemIndex: number;
  translateIntermediatePracticeItemIndex: number;
  translateAdvancedPracticeItemIndex: number;
  dictationBeginnerPracticeItemIndex: number;
  dictationIntermediatePracticeItemIndex: number;
  dictationAdvancedPracticeItemIndex: number;
  listeningBeginnerPracticeItemIndex: number;
  listeningIntermediatePracticeItemIndex: number;
  listeningAdvancedPracticeItemIndex: number;
  lastPracticedAt: string;
}

export interface CourseCategoryTreeNode {
  id: number;
  name: string;
  order: number;
  parentId?: number | null;
  children: CourseCategoryTreeNode[];
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  avatarUrl?: string | null;
  ignoreCase: boolean;
  ignorePersonNames: boolean;
  autoShowAnswerAfter?: number | null;
  autoAddReviewAfter?: number | null;
  practiceDifficulty: PracticeDifficulty;
  ttsVoice: string;
  ttsRate: number;
  ttsVolume: number;
}

export interface AuthPayload {
  token: string;
  user: UserProfile;
}

export interface ReviewBookItem {
  sentenceId: number;
  wrongCount: number;
  updatedAt: string;
  sentence: {
    englishText: string;
    chineseText?: string | null;
    chapter: {
      id: number;
      title: string;
      course: {
        id: number;
        title: string;
      };
    };
  };
}
