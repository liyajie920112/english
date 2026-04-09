export type PracticeMode = 'translate' | 'dictation' | 'listening';
export type LearningUnitStage = 'word' | 'phrase' | 'sentence';

export interface SentenceWordMeta {
  word: string;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  pos?: string | null;
  posName?: string | null;
  tag?: string | null;
  tagName?: string | null;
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
    | 'CARDINAL'
    | null;
  entTypeName?: string | null;
  meaning?: string | null;
}

export interface LearningUnit {
  id: string;
  stage: LearningUnitStage;
  text: string;
  chineseText?: string | null;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  order: number;
  source?: string | null;
  role?: string | null;
}

export interface Sentence {
  id: number;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  analysis?: string | null;
  wordMeta?: SentenceWordMeta[] | null;
  learningUnits?: LearningUnit[] | null;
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
  translatePracticeItemIndex: number;
  translateSegmentedPracticeItemIndex: number;
  dictationPracticeItemIndex: number;
  dictationSegmentedPracticeItemIndex: number;
  listeningPracticeItemIndex: number;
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
  phone?: string | null;
  avatarUrl?: string | null;
  ignoreCase: boolean;
  ignorePersonNames: boolean;
  autoShowAnswerAfter?: number | null;
  autoAddReviewAfter?: number | null;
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
