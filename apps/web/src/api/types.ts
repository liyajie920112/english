export type PracticeMode = 'translate' | 'dictation' | 'listening' | 'puzzle';
export type LearningUnitStage = 'word' | 'phrase' | 'sentence';

export interface SentenceWordMeta {
  word: string;
  usPhonetic?: string | null;
  ukPhonetic?: string | null;
  pos?: string | null;
  tag?: string | null;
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

export type GrammarUnitRole =
  | 'subject'
  | 'predicate'
  | 'object'
  | 'predicative'
  | 'complement'
  | 'attributive'
  | 'adverbial'
  | 'appositive'
  | 'conjunction'
  | 'interjection'
  | 'omittedSubject'
  | 'fixedExpression'
  | 'clause'
  | 'other';

export interface GrammarUnit {
  id: string;
  role: GrammarUnitRole;
  text: string;
  chineseText?: string | null;
  explanation?: string | null;
  occurrence?: number | null;
  order: number;
}

export interface Sentence {
  publicId: string;
  englishText: string;
  chineseText?: string | null;
  audioUrl?: string | null;
  analysis?: string | null;
  wordMeta?: SentenceWordMeta[] | null;
  learningUnits?: LearningUnit[] | null;
  grammarUnits?: GrammarUnit[] | null;
  order: number;
  chapterPublicId: string;
}

export interface Chapter {
  publicId: string;
  title: string;
  description?: string | null;
  order: number;
  coursePublicId?: string;
  sentenceCount?: number;
  sentences?: Sentence[];
  userProgress?: ChapterProgress | null;
}

export interface Course {
  publicId: string;
  title: string;
  description?: string | null;
  coverKey?: string | null;
  coverUrl?: string | null;
  categoryPublicId?: string | null;
  chapters?: Chapter[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface LearnedCourseOverviewContinueChapter {
  publicId: string;
  title: string;
  sentenceCount: number;
  practicedSentenceCount: number;
}

export interface LearnedCourseOverview {
  publicId: string;
  title: string;
  description?: string | null;
  coverUrl?: string | null;
  categoryPublicId?: string | null;
  chapterCount: number;
  completedChapterCount: number;
  progressPercent: number;
  totalPracticeSeconds: number;
  todayPracticeSeconds: number;
  practicedToday: boolean;
  lastPracticedAt?: string | null;
  continueChapter?: LearnedCourseOverviewContinueChapter | null;
}

export interface LearningStatsRange {
  practiceSeconds: number;
  activeDays: number;
  practicedChapterCount: number;
  streakDays: number;
}

export interface LearningStatsResponse {
  today: LearningStatsRange;
  week: LearningStatsRange;
  month: LearningStatsRange;
}

export interface ChapterProgress {
  chapterPublicId: string;
  completionCount: number;
  totalPracticeSeconds: number;
  currentSentenceIndex: number;
  currentPracticeItemIndex: number;
  translatePracticeItemIndex: number;
  translateSegmentedPracticeItemIndex: number;
  dictationPracticeItemIndex: number;
  dictationSegmentedPracticeItemIndex: number;
  listeningPracticeItemIndex: number;
  puzzlePracticeItemIndex: number;
  completedSentencesByTrack?: Partial<Record<PracticeProgressTrackKey, string[]>>;
  lastPracticedAt: string;
}

export type PracticeProgressTrackKey =
  | 'translate'
  | 'translate_segmented'
  | 'dictation'
  | 'dictation_segmented'
  | 'listening'
  | 'puzzle';

export interface CourseCategoryTreeNode {
  publicId: string;
  code?: string | null;
  name: string;
  order: number;
  children: CourseCategoryTreeNode[];
}

export interface UserProfile {
  name: string;
  phone?: string | null;
  avatarUrl?: string | null;
  vipPermanent?: boolean;
  vipExpireAt?: string | null;
  vipLastCheckinAt?: string | null;
  ignoreCase: boolean;
  ignorePersonNames: boolean;
  autoShowAnswerAfter?: number | null;
  autoAddReviewAfter?: number | null;
  ttsVoice: string;
  settings?: {
    appearance?: {
      themeMode?: 'light' | 'dark' | 'system';
      fontFamily?: 'system' | 'anonymouspro';
    };
    pronunciation?: {
      ttsVoice?: string;
      ttsRate?: number;
      ttsVolume?: number;
    };
    practice?: {
      answerDisplayStyle?: 'compact' | 'standard' | 'detailed';
      theme?: 'light' | 'dark' | 'lightEyeCare' | 'darkEyeCare';
      autoPlayCount?: number;
      correctReplayCount?: number;
      segmented?: boolean;
      ignoreCase?: boolean;
      ignorePersonNames?: boolean;
      autoShowAnswerAfter?: number | null;
      autoAddReviewAfter?: number | null;
    };
  };
}

export interface AppConfig {
  freeDailyQuotaSeconds: number;
  dailyQuotaEnabled: boolean;
  chapterSecureModeEnabled?: boolean;
  chapterSecureFallbackEnabled?: boolean;
}

export interface PracticeQuotaStatus {
  dailyQuotaEnabled: boolean;
  quotaSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  exceeded: boolean;
  isVip: boolean;
  message: string | null;
}

export interface UserLegalStatus {
  needsReconsent: boolean;
  required: {
    versionsByType: Record<string, string>;
  };
}

export interface MeResponse {
  user: UserProfile;
  appConfig: AppConfig;
  legalStatus?: UserLegalStatus;
}

export interface SecureChapterSessionTicket {
  ticket: string;
  nonce: string;
  expiresAt: string;
  chapterPublicId: string;
}

export interface SecureChapterPayloadMeta {
  chapterPublicId: string;
  version: number;
  cosKey: string;
  iv: string;
  aad: string;
  payloadSize: number;
  contentHash: string;
  ciphertextBase64: string;
  encryptedAt: string;
}

export interface SecureChapterKeyMaterial {
  chapterPublicId: string;
  version: number;
  keyBase64: string;
  ivBase64: string;
  aad: string;
  expiresAt: string;
}

export interface CheckinPanel {
  signedToday: boolean;
  streakDays: number;
  monthSignedDateKeys: string[];
  vipExpireAt: string | null;
  vipPermanent: boolean;
}

export interface CheckinVipResponse {
  success: boolean;
  alreadyCheckedIn: boolean;
  user: UserProfile;
  checkinPanel: CheckinPanel;
}

export interface AuthPayload {
  token: string;
  user: UserProfile;
  legalStatus?: UserLegalStatus;
}

export interface CaptchaChallengeResponse {
  challengeId: string;
  width: number;
  height: number;
  pieceSize: number;
  pieceY: number;
  sliderMax: number;
  backgroundImage: string;
  pieceImage: string;
  expiresAt: string;
}

export interface ReviewLinkedSentence {
  publicId: string;
  englishText: string;
  chineseText?: string | null;
  chapter: {
    publicId: string;
    title: string;
    course: {
      publicId: string;
      title: string;
      coverUrl?: string | null;
    };
  };
}

export interface ReviewBookItem {
  id: number;
  itemType: ReviewItemType;
  sourceType: ReviewSourceType;
  targetText: string;
  targetMeaning?: string | null;
  srsStep: number;
  nextReviewAt: string;
  lastReviewedAt?: string | null;
  reviewCount: number;
  passCount: number;
  failCount: number;
  updatedAt: string;
  sentence?: ReviewLinkedSentence | null;
}

export type ReviewItemType = 'sentence' | 'word';
export type ReviewSourceType = 'wrong_sentence' | 'wrong_word' | 'fav_sentence' | 'fav_word';

export interface ReviewTaskItem {
  id: number;
  itemType: ReviewItemType;
  sourceType: ReviewSourceType;
  targetText: string;
  targetMeaning?: string | null;
  srsStep: number;
  memoryStageLabel: string;
  nextReviewAt: string;
  lastReviewedAt?: string | null;
  reviewCount: number;
  passCount: number;
  failCount: number;
  sentence?: ReviewLinkedSentence | null;
}

export interface ReviewTodaySummary {
  total: number;
  dueCount: number;
  doneCount: number;
  remainingCount: number;
  completionRate: number;
  dailyLimit: number;
}

export interface ReviewTodayResponse {
  summary: ReviewTodaySummary;
  items: ReviewTaskItem[];
}

export interface ReviewBookCourseFacet {
  key: string;
  title: string;
  subtitle: string;
  coverUrl?: string | null;
  count: number;
  dueCount: number;
}

export interface ReviewBookPageResponse {
  items: ReviewBookItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  courseFacets: ReviewBookCourseFacet[];
  totalRecords: number;
  tomorrowCount: number;
}

export type ReviewPracticeKind = 'sentence_dictation' | 'word_cloze' | 'word_dictation';

export interface ReviewPracticeQuestion {
  key: string;
  kind: ReviewPracticeKind;
  order: number;
  reviewItems: Array<{
    id: number;
    targetText: string;
    targetMeaning?: string | null;
    sourceType: ReviewSourceType;
  }>;
  sentence?: ReviewLinkedSentence & {
    audioUrl?: string | null;
    analysis?: string | null;
    wordMeta?: unknown;
    learningUnits?: unknown;
    grammarUnits?: unknown;
    teachingNotes?: unknown;
  };
  targetTokenIndexes?: Record<string, number[]>;
}

export interface ReviewPracticeResponse {
  planDayKey: string;
  practiceSeconds: number;
  itemCount: number;
  questions: ReviewPracticeQuestion[];
}

export interface CourseRequestPayload {
  courseName: string;
  resourceLink: string;
  courseSummary: string;
  learningGoals: string;
  targetAudience: string;
}

export interface SentenceFeedbackPayload {
  coursePublicId: string;
  chapterPublicId: string;
  sentencePublicId: string;
  sentenceEnglish: string;
  sentenceChinese: string;
  practiceMode: PracticeMode;
  message: string;
}

export interface DailyQuote {
  id: number;
  quoteDate: string;
  englishText: string;
  chineseText: string;
  author: string | null;
  source: 'manual' | 'ai';
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}
