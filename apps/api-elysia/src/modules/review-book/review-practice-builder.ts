type ReviewItemType = 'sentence' | 'word';
type ReviewSourceType = 'wrong_sentence' | 'wrong_word' | 'fav_sentence' | 'fav_word';

export type ReviewPracticeSentence = {
  publicId: string | null;
  englishText: string;
  chineseText: string | null;
  audioUrl?: string | null;
  analysis?: string | null;
  wordMeta?: unknown;
  learningUnits?: unknown;
  grammarUnits?: unknown;
  teachingNotes?: unknown;
  chapter: {
    publicId: string | null;
    title: string;
    course: {
      publicId: string | null;
      title: string;
      coverUrl?: string | null;
    };
  };
};

export type ReviewPracticeSourceItem = {
  id: number;
  itemType: string;
  sourceType: string;
  targetText: string;
  targetMeaning: string | null;
  sentence: ReviewPracticeSentence | null;
};

export type ReviewPracticeQuestion = {
  key: string;
  kind: 'sentence_dictation' | 'word_cloze' | 'word_dictation';
  order: number;
  reviewItems: Array<{
    id: number;
    targetText: string;
    targetMeaning: string | null;
    sourceType: ReviewSourceType;
  }>;
  sentence?: ReviewPracticeSentence;
  targetTokenIndexes?: Record<string, number[]>;
};

export function tokenizeReviewSentence(text: string) {
  return text.match(/\S+/g) ?? [];
}

function normalizeToken(value: string) {
  return value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '')
    .toLowerCase();
}

function toReviewItem(item: ReviewPracticeSourceItem) {
  return {
    id: item.id,
    targetText: item.targetText,
    targetMeaning: item.targetMeaning,
    sourceType: item.sourceType as ReviewSourceType,
  };
}

export function buildReviewPracticeQuestions(items: ReviewPracticeSourceItem[]) {
  const questions: ReviewPracticeQuestion[] = [];
  const groupedKeys = new Set<string>();

  items.forEach((item) => {
    const sentenceKey = item.sentence?.publicId || (item.sentence ? `text:${item.sentence.englishText}` : '');
    const groupKey = item.itemType === 'word' && sentenceKey
      ? `word:${sentenceKey}`
      : item.itemType === 'sentence' && sentenceKey
        ? `sentence:${sentenceKey}`
        : `item:${item.id}`;
    if (groupedKeys.has(groupKey)) return;
    groupedKeys.add(groupKey);

    const grouped = groupKey.startsWith('item:')
      ? [item]
      : items.filter((candidate) => {
          const candidateSentenceKey =
            candidate.sentence?.publicId || (candidate.sentence ? `text:${candidate.sentence.englishText}` : '');
          return candidate.itemType === item.itemType && candidateSentenceKey === sentenceKey;
        });

    if (item.itemType === 'sentence') {
      questions.push({
        key: groupKey,
        kind: 'sentence_dictation',
        order: questions.length,
        reviewItems: grouped.map(toReviewItem),
        ...(item.sentence ? { sentence: item.sentence } : {}),
      });
      return;
    }

    if (item.itemType === 'word' && item.sentence) {
      const tokens = tokenizeReviewSentence(item.sentence.englishText);
      const targetTokenIndexes: Record<string, number[]> = {};
      const matched: ReviewPracticeSourceItem[] = [];
      const unmatched: ReviewPracticeSourceItem[] = [];

      grouped.forEach((entry) => {
        const target = normalizeToken(entry.targetText);
        const indexes = tokens.reduce<number[]>((result, token, index) => {
          if (normalizeToken(token) === target) result.push(index);
          return result;
        }, []);
        if (indexes.length) {
          targetTokenIndexes[String(entry.id)] = indexes;
          matched.push(entry);
        } else {
          unmatched.push(entry);
        }
      });

      if (matched.length) {
        matched.forEach((entry) => {
          questions.push({
            key: `word-preview:${entry.id}:${sentenceKey}`,
            kind: 'word_dictation',
            order: questions.length,
            reviewItems: [toReviewItem(entry)],
          });
        });
        questions.push({
          key: groupKey,
          kind: 'word_cloze',
          order: questions.length,
          reviewItems: matched.map(toReviewItem),
          sentence: item.sentence,
          targetTokenIndexes,
        });
      }
      unmatched.forEach((entry) => {
        questions.push({
          key: `item:${entry.id}`,
          kind: 'word_dictation',
          order: questions.length,
          reviewItems: [toReviewItem(entry)],
        });
      });
      return;
    }

    grouped.forEach((entry) => {
      questions.push({
        key: `item:${entry.id}`,
        kind: 'word_dictation',
        order: questions.length,
        reviewItems: [toReviewItem(entry)],
      });
    });
  });

  return questions.map((question, order) => ({ ...question, order }));
}
