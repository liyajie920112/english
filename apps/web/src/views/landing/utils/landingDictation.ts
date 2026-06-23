export type DictationEvaluation = {
  correctIndexes: number[];
  wrongIndexes: number[];
  completed: boolean;
};

export function splitDictationSentence(sentence: string) {
  return sentence.trim().split(/\s+/).filter(Boolean);
}

export function normalizeDictationWord(word: string) {
  return word
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '')
    .toLowerCase();
}

export function evaluateDictationWords(targetWords: string[], inputWords: string[]): DictationEvaluation {
  const correctIndexes: number[] = [];
  const wrongIndexes: number[] = [];

  targetWords.forEach((targetWord, index) => {
    const inputWord = inputWords[index] || '';
    if (normalizeDictationWord(inputWord) === normalizeDictationWord(targetWord)) {
      correctIndexes.push(index);
    } else {
      wrongIndexes.push(index);
    }
  });

  return {
    correctIndexes,
    wrongIndexes,
    completed: targetWords.length > 0 && wrongIndexes.length === 0,
  };
}

export function startsDictationFromKey(key: string) {
  return key === 'Enter' || key === ' ' || key === 'Space';
}
