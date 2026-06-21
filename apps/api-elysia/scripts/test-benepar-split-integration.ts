import assert from 'node:assert/strict';

import { AiService } from '../src/modules/ai/ai.service';

const service = new AiService() as any;

type TokenInput = {
  text: string;
  pos: string;
};

type ConstituentInput = {
  id: number;
  parentId: number | null;
  depth: number;
  text: string;
  labels: string[];
  start: number;
  end: number;
};

const buildPayload = (
  tokens: TokenInput[],
  constituents: ConstituentInput[],
) => ({
  doc: {
    tokens: tokens.map((token, index) => ({
      i: index,
      text: token.text,
      pos: token.pos,
      dep: '',
      head_i: index,
      is_punct: token.pos === 'PUNCT',
    })),
  },
  constituency: {
    enabled: true,
    loaded: true,
    model: 'benepar_en3',
    error: null,
    sentences: [
      {
        sentence_id: 0,
        text: tokens.map((token) => token.text).join(' '),
        parse_string: '',
        constituents: constituents.map((item) => ({
          id: item.id,
          parent_id: item.parentId,
          depth: item.depth,
          text: item.text,
          labels: item.labels,
          token_start: item.start,
          token_end: item.end,
        })),
      },
    ],
  },
});

const assertPracticeChain = (
  sentence: string,
  payload: unknown,
  expected: string[],
) => {
  const hints = service.buildBatchSplitSpacyHintsFromPayload(sentence, payload);
  const units = service.buildLearningUnitsFromConstituency(sentence, hints);
  assert.deepEqual(units.map((unit: { text: string }) => unit.text), expected);
};

assertPracticeChain(
  'My grandpa teaches Chinese.',
  buildPayload(
    [
      { text: 'My', pos: 'PRON' },
      { text: 'grandpa', pos: 'NOUN' },
      { text: 'teaches', pos: 'VERB' },
      { text: 'Chinese', pos: 'PROPN' },
      { text: '.', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'My grandpa teaches Chinese.', labels: ['S'], start: 0, end: 5 },
      { id: 1, parentId: 0, depth: 1, text: 'My grandpa', labels: ['NP'], start: 0, end: 2 },
      { id: 2, parentId: 1, depth: 2, text: 'My', labels: [], start: 0, end: 1 },
      { id: 3, parentId: 1, depth: 2, text: 'grandpa', labels: [], start: 1, end: 2 },
      { id: 4, parentId: 0, depth: 1, text: 'teaches Chinese', labels: ['VP'], start: 2, end: 4 },
      { id: 5, parentId: 4, depth: 2, text: 'teaches', labels: [], start: 2, end: 3 },
      { id: 6, parentId: 4, depth: 2, text: 'Chinese', labels: ['NP'], start: 3, end: 4 },
      { id: 7, parentId: 0, depth: 1, text: '.', labels: [], start: 4, end: 5 },
    ],
  ),
  ['grandpa', 'My grandpa', 'Chinese', 'teaches Chinese', 'My grandpa teaches Chinese.'],
);

assertPracticeChain(
  'Tom reads books quietly in the library.',
  buildPayload(
    [
      { text: 'Tom', pos: 'PROPN' },
      { text: 'reads', pos: 'VERB' },
      { text: 'books', pos: 'NOUN' },
      { text: 'quietly', pos: 'ADV' },
      { text: 'in', pos: 'ADP' },
      { text: 'the', pos: 'DET' },
      { text: 'library', pos: 'NOUN' },
      { text: '.', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'Tom reads books quietly in the library.', labels: ['S'], start: 0, end: 8 },
      { id: 1, parentId: 0, depth: 1, text: 'Tom', labels: ['NP'], start: 0, end: 1 },
      { id: 2, parentId: 0, depth: 1, text: 'reads books quietly in the library', labels: ['VP'], start: 1, end: 7 },
      { id: 3, parentId: 2, depth: 2, text: 'reads', labels: [], start: 1, end: 2 },
      { id: 4, parentId: 2, depth: 2, text: 'books', labels: ['NP'], start: 2, end: 3 },
      { id: 5, parentId: 2, depth: 2, text: 'quietly', labels: ['ADVP'], start: 3, end: 4 },
      { id: 6, parentId: 2, depth: 2, text: 'in the library', labels: ['PP'], start: 4, end: 7 },
      { id: 7, parentId: 6, depth: 3, text: 'in', labels: [], start: 4, end: 5 },
      { id: 8, parentId: 6, depth: 3, text: 'the library', labels: ['NP'], start: 5, end: 7 },
      { id: 9, parentId: 8, depth: 4, text: 'the', labels: [], start: 5, end: 6 },
      { id: 10, parentId: 8, depth: 4, text: 'library', labels: [], start: 6, end: 7 },
    ],
  ),
  [
    'library',
    'the library',
    'in the library',
    'reads',
    'books',
    'quietly',
    'reads books quietly in the library',
    'Tom',
    'Tom reads books quietly in the library.',
  ],
);

assertPracticeChain(
  'I know that she likes English.',
  buildPayload(
    [
      { text: 'I', pos: 'PRON' },
      { text: 'know', pos: 'VERB' },
      { text: 'that', pos: 'SCONJ' },
      { text: 'she', pos: 'PRON' },
      { text: 'likes', pos: 'VERB' },
      { text: 'English', pos: 'PROPN' },
      { text: '.', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'I know that she likes English.', labels: ['S'], start: 0, end: 7 },
      { id: 1, parentId: 0, depth: 1, text: 'I', labels: ['NP'], start: 0, end: 1 },
      { id: 2, parentId: 0, depth: 1, text: 'know that she likes English', labels: ['VP'], start: 1, end: 6 },
      { id: 3, parentId: 2, depth: 2, text: 'know', labels: [], start: 1, end: 2 },
      { id: 4, parentId: 2, depth: 2, text: 'that she likes English', labels: ['SBAR'], start: 2, end: 6 },
      { id: 5, parentId: 4, depth: 3, text: 'that', labels: [], start: 2, end: 3 },
      { id: 6, parentId: 4, depth: 3, text: 'she likes English', labels: ['S'], start: 3, end: 6 },
      { id: 7, parentId: 6, depth: 4, text: 'she', labels: ['NP'], start: 3, end: 4 },
      { id: 8, parentId: 6, depth: 4, text: 'likes English', labels: ['VP'], start: 4, end: 6 },
      { id: 9, parentId: 8, depth: 5, text: 'likes', labels: [], start: 4, end: 5 },
      { id: 10, parentId: 8, depth: 5, text: 'English', labels: ['NP'], start: 5, end: 6 },
    ],
  ),
  [
    'English',
    'likes English',
    'she',
    'she likes English',
    'that she likes English',
    'know',
    'know that she likes English',
    'I',
    'I know that she likes English.',
  ],
);

assertPracticeChain(
  'How many books do we have?',
  buildPayload(
    [
      { text: 'How', pos: 'ADV' },
      { text: 'many', pos: 'ADJ' },
      { text: 'books', pos: 'NOUN' },
      { text: 'do', pos: 'AUX' },
      { text: 'we', pos: 'PRON' },
      { text: 'have', pos: 'VERB' },
      { text: '?', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'How many books do we have?', labels: ['SBARQ'], start: 0, end: 7 },
      { id: 1, parentId: 0, depth: 1, text: 'How many books', labels: ['WHNP'], start: 0, end: 3 },
      { id: 2, parentId: 1, depth: 2, text: 'How many', labels: ['WHADJP'], start: 0, end: 2 },
      { id: 3, parentId: 2, depth: 3, text: 'How', labels: [], start: 0, end: 1 },
      { id: 4, parentId: 2, depth: 3, text: 'many', labels: [], start: 1, end: 2 },
      { id: 5, parentId: 1, depth: 2, text: 'books', labels: [], start: 2, end: 3 },
      { id: 6, parentId: 0, depth: 1, text: 'do we have', labels: ['SQ'], start: 3, end: 6 },
      { id: 7, parentId: 6, depth: 2, text: 'do', labels: [], start: 3, end: 4 },
      { id: 8, parentId: 6, depth: 2, text: 'we', labels: ['NP'], start: 4, end: 5 },
      { id: 9, parentId: 6, depth: 2, text: 'have', labels: ['VP'], start: 5, end: 6 },
    ],
  ),
  ['How many', 'books', 'How many books', 'do we have', 'How many books do we have?'],
);

assertPracticeChain(
  "What's your mother's job?",
  buildPayload(
    [
      { text: 'What', pos: 'PRON' },
      { text: "'s", pos: 'AUX' },
      { text: 'your', pos: 'PRON' },
      { text: 'mother', pos: 'NOUN' },
      { text: "'s", pos: 'PART' },
      { text: 'job', pos: 'NOUN' },
      { text: '?', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: "What's your mother's job?", labels: ['SBARQ'], start: 0, end: 7 },
      { id: 1, parentId: 0, depth: 1, text: "What's", labels: ['WHNP'], start: 0, end: 2 },
      { id: 2, parentId: 1, depth: 2, text: 'What', labels: [], start: 0, end: 1 },
      { id: 3, parentId: 1, depth: 2, text: "'s", labels: [], start: 1, end: 2 },
      { id: 4, parentId: 0, depth: 1, text: "your mother's job", labels: ['NP'], start: 2, end: 6 },
      { id: 5, parentId: 4, depth: 2, text: 'your', labels: [], start: 2, end: 3 },
      { id: 6, parentId: 4, depth: 2, text: "mother's", labels: ['NP'], start: 3, end: 5 },
      { id: 7, parentId: 6, depth: 3, text: 'mother', labels: [], start: 3, end: 4 },
      { id: 8, parentId: 6, depth: 3, text: "'s", labels: [], start: 4, end: 5 },
      { id: 9, parentId: 4, depth: 2, text: 'job', labels: [], start: 5, end: 6 },
    ],
  ),
  ['mother', "mother's", 'job', "your mother's job", "What's your mother's job?"],
);

assertPracticeChain(
  'Would you like some rice?',
  buildPayload(
    [
      { text: 'Would', pos: 'AUX' },
      { text: 'you', pos: 'PRON' },
      { text: 'like', pos: 'VERB' },
      { text: 'some', pos: 'DET' },
      { text: 'rice', pos: 'NOUN' },
      { text: '?', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'Would you like some rice?', labels: ['SQ'], start: 0, end: 6 },
      { id: 1, parentId: 0, depth: 1, text: 'Would', labels: [], start: 0, end: 1 },
      { id: 2, parentId: 0, depth: 1, text: 'you', labels: ['NP'], start: 1, end: 2 },
      { id: 3, parentId: 0, depth: 1, text: 'like some rice', labels: ['VP'], start: 2, end: 5 },
      { id: 4, parentId: 3, depth: 2, text: 'like', labels: [], start: 2, end: 3 },
      { id: 5, parentId: 3, depth: 2, text: 'some rice', labels: ['NP'], start: 3, end: 5 },
      { id: 6, parentId: 5, depth: 3, text: 'some', labels: [], start: 3, end: 4 },
      { id: 7, parentId: 5, depth: 3, text: 'rice', labels: [], start: 4, end: 5 },
    ],
  ),
  [
    'rice',
    'some rice',
    'like',
    'like some rice',
    'Would',
    'you',
    'would you like some rice',
    'Would you like some rice?',
  ],
);

assertPracticeChain(
  'The old toys on the table are mine.',
  buildPayload(
    [
      { text: 'The', pos: 'DET' },
      { text: 'old', pos: 'ADJ' },
      { text: 'toys', pos: 'NOUN' },
      { text: 'on', pos: 'ADP' },
      { text: 'the', pos: 'DET' },
      { text: 'table', pos: 'NOUN' },
      { text: 'are', pos: 'AUX' },
      { text: 'mine', pos: 'PRON' },
      { text: '.', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'The old toys on the table are mine.', labels: ['S'], start: 0, end: 9 },
      { id: 1, parentId: 0, depth: 1, text: 'The old toys on the table', labels: ['NP'], start: 0, end: 6 },
      { id: 2, parentId: 1, depth: 2, text: 'The old toys', labels: ['NP'], start: 0, end: 3 },
      { id: 3, parentId: 2, depth: 3, text: 'The', labels: [], start: 0, end: 1 },
      { id: 4, parentId: 2, depth: 3, text: 'old', labels: [], start: 1, end: 2 },
      { id: 5, parentId: 2, depth: 3, text: 'toys', labels: [], start: 2, end: 3 },
      { id: 6, parentId: 1, depth: 2, text: 'on the table', labels: ['PP'], start: 3, end: 6 },
      { id: 7, parentId: 6, depth: 3, text: 'on', labels: [], start: 3, end: 4 },
      { id: 8, parentId: 6, depth: 3, text: 'the table', labels: ['NP'], start: 4, end: 6 },
      { id: 9, parentId: 8, depth: 4, text: 'the', labels: [], start: 4, end: 5 },
      { id: 10, parentId: 8, depth: 4, text: 'table', labels: [], start: 5, end: 6 },
      { id: 11, parentId: 0, depth: 1, text: 'are mine', labels: ['VP'], start: 6, end: 8 },
      { id: 12, parentId: 11, depth: 2, text: 'are', labels: [], start: 6, end: 7 },
      { id: 13, parentId: 11, depth: 2, text: 'mine', labels: ['NP'], start: 7, end: 8 },
    ],
  ),
  [
    'table',
    'the table',
    'on the table',
    'The old toys',
    'The old toys on the table',
    'are mine',
    'The old toys on the table are mine.',
  ],
);

assertPracticeChain(
  'Tom carefully reads books.',
  buildPayload(
    [
      { text: 'Tom', pos: 'PROPN' },
      { text: 'carefully', pos: 'ADV' },
      { text: 'reads', pos: 'VERB' },
      { text: 'books', pos: 'NOUN' },
      { text: '.', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'Tom carefully reads books.', labels: ['S'], start: 0, end: 5 },
      { id: 1, parentId: 0, depth: 1, text: 'Tom', labels: ['NP'], start: 0, end: 1 },
      { id: 2, parentId: 0, depth: 1, text: 'carefully', labels: ['ADVP'], start: 1, end: 2 },
      { id: 3, parentId: 0, depth: 1, text: 'reads books', labels: ['VP'], start: 2, end: 4 },
      { id: 4, parentId: 3, depth: 2, text: 'reads', labels: [], start: 2, end: 3 },
      { id: 5, parentId: 3, depth: 2, text: 'books', labels: ['NP'], start: 3, end: 4 },
    ],
  ),
  ['books', 'reads books', 'Tom', 'carefully', 'Tom carefully reads books.'],
);

assertPracticeChain(
  'You have a big family.',
  buildPayload(
    [
      { text: 'You', pos: 'PRON' },
      { text: 'have', pos: 'VERB' },
      { text: 'a', pos: 'DET' },
      { text: 'big', pos: 'ADJ' },
      { text: 'family', pos: 'NOUN' },
      { text: '.', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'You have a big family.', labels: ['S'], start: 0, end: 6 },
      { id: 1, parentId: 0, depth: 1, text: 'You', labels: ['NP'], start: 0, end: 1 },
      { id: 2, parentId: 0, depth: 1, text: 'have a big family', labels: ['VP'], start: 1, end: 5 },
      { id: 3, parentId: 2, depth: 2, text: 'have', labels: [], start: 1, end: 2 },
      { id: 4, parentId: 2, depth: 2, text: 'a big family', labels: ['NP'], start: 2, end: 5 },
      { id: 5, parentId: 4, depth: 3, text: 'a', labels: [], start: 2, end: 3 },
      { id: 6, parentId: 4, depth: 3, text: 'big', labels: [], start: 3, end: 4 },
      { id: 7, parentId: 4, depth: 3, text: 'family', labels: [], start: 4, end: 5 },
    ],
  ),
  [
    'big',
    'family',
    'a big family',
    'have',
    'have a big family',
    'You',
    'You have a big family.',
  ],
);

assertPracticeChain(
  'Is this your father?',
  buildPayload(
    [
      { text: 'Is', pos: 'AUX' },
      { text: 'this', pos: 'DET' },
      { text: 'your', pos: 'PRON' },
      { text: 'father', pos: 'NOUN' },
      { text: '?', pos: 'PUNCT' },
    ],
    [
      { id: 0, parentId: null, depth: 0, text: 'Is this your father?', labels: ['SQ'], start: 0, end: 5 },
      { id: 1, parentId: 0, depth: 1, text: 'Is', labels: [], start: 0, end: 1 },
      { id: 2, parentId: 0, depth: 1, text: 'this', labels: ['NP'], start: 1, end: 2 },
      { id: 3, parentId: 0, depth: 1, text: 'your father', labels: ['NP'], start: 2, end: 4 },
      { id: 4, parentId: 3, depth: 2, text: 'your', labels: [], start: 2, end: 3 },
      { id: 5, parentId: 3, depth: 2, text: 'father', labels: [], start: 3, end: 4 },
    ],
  ),
  ['father', 'your father', 'Is', 'this', 'is this your father', 'Is this your father?'],
);

const noConstituencyUnits = service.buildLearningUnitsFromConstituency(
  'My grandpa teaches Chinese.',
  service.emptyBatchSplitSpacyHints(),
);
assert.deepEqual(
  noConstituencyUnits.map((unit: { text: string }) => unit.text),
  ['My grandpa teaches Chinese.'],
);

const cappedPhrases = service.trimLinkedPracticePhrases(
  Array.from({ length: 14 }, (_, index) => `practice phrase ${index + 1}`),
  11,
);
assert.equal(cappedPhrases.length, 11);
assert.equal(cappedPhrases.at(-1), 'practice phrase 14');

const multiSentenceResult = await service.batchSplitLearningUnits([
  'You have a big family. Is this your father?',
]);
assert.deepEqual(
  multiSentenceResult.items[0].learningUnits.map((unit: { text: string }) => unit.text),
  [
    'big',
    'family',
    'a big family',
    'have',
    'have a big family',
    'You',
    'You have a big family',
    'father',
    'your father',
    'Is',
    'this',
    'is this your father',
    'You have a big family. Is this your father?',
  ],
);

const commaSeparatedSentenceResult = await service.batchSplitLearningUnits([
  "Yes, it is, He's a PE teacher.",
]);
assert.deepEqual(
  commaSeparatedSentenceResult.items[0].learningUnits.map((unit: { text: string }) => unit.text),
  [
    'Yes',
    'it',
    'is',
    'Yes, it is',
    'PE',
    'teacher',
    'a PE teacher',
    "He's a PE teacher",
    "Yes, it is, He's a PE teacher.",
  ],
);

console.log('pure constituency split integration passed');
