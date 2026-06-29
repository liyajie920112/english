<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, h, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useMessage } from 'naive-ui';
import { aiApi, chapterApi, courseApi, sentenceApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type {
  GrammarUnit,
  LearningUnit,
  Sentence,
  SentenceWordMeta,
  TtsProviderOption,
  TtsProviderType,
  TtsVoiceOption,
} from '@/api/types';
import GrammarUnitsVisualEditor from '@/components/studio/GrammarUnitsVisualEditor.vue';
import LearningUnitsVisualEditor from '@/components/studio/LearningUnitsVisualEditor.vue';
import WordMetaVisualEditor from '@/components/studio/WordMetaVisualEditor.vue';
import {
  buildTtsPrewarmGroups,
  removeSuccessfulTtsSelections,
} from './tts-prewarm-groups';

interface EditorState {
  id?: number;
  englishText: string;
  chineseText: string;
  analysis: string;
  audioUrl: string;
  order: number;
  wordMeta: SentenceWordMeta[];
  learningUnits: LearningUnit[];
  grammarUnits: GrammarUnit[];
}

const route = useRoute();
const message = useMessage();
const queryClient = useQueryClient();
const coursePublicId = computed(() => String(route.params.coursePublicId || ''));
const chapterPublicId = computed(() => String(route.params.chapterPublicId || ''));
const activeSentenceId = ref<number | 'new'>('new');
const batchVisible = ref(false);
const batchInput = ref('');
const batchSplitTexts = ref<string[]>([]);
const batchSplitting = ref(false);
const batchInputScrollTop = ref(0);
const selectedBatchGroupIndexes = ref<number[]>([]);
const selectedSentenceGroupIndexes = ref<number[]>([]);
const ttsPrewarmVisible = ref(false);
const ttsSelectedKeys = ref<string[]>([]);
const ttsSelectedGroupIndexes = ref<number[]>([]);
const ttsCurrentGroupIndex = ref<number | null>(null);
const ttsGroupFeedback = ref<Record<number, {
  status: 'running' | 'success' | 'partial' | 'failed';
  success: number;
  failed: number;
  total: number;
  durationMs: number;
}>>({});
const ttsProviderSelection = ref<TtsProviderType>('edge');
const ttsServiceBaseUrl = ref('');
const ttsVoice = ref('');
const draggingSentenceId = ref<number | null>(null);
const dragOverSentenceId = ref<number | null>(null);
const TTS_PREWARM_PREF_KEY = 'admin-next.tts-prewarm-preferences';

const editor = reactive<EditorState>({
  englishText: '',
  chineseText: '',
  analysis: '',
  audioUrl: '',
  order: 1,
  wordMeta: [],
  learningUnits: [],
  grammarUnits: [],
});

const courses = useQuery({ queryKey: ['courses'], queryFn: () => courseApi.list() });
const course = computed(() => (courses.data.value || []).find((item) => item.publicId === coursePublicId.value));
const courseId = computed(() => course.value?.id || 0);
const chaptersQueryKey = computed(() => ['chapters', courseId.value] as const);
const chapters = useQuery({ queryKey: chaptersQueryKey, queryFn: () => chapterApi.list(courseId.value), enabled: computed(() => Boolean(courseId.value)) });
const chapter = computed(() => (chapters.data.value || []).find((item) => item.publicId === chapterPublicId.value));
const chapterId = computed(() => chapter.value?.id || 0);
const sentencesQueryKey = computed(() => ['sentences', chapterId.value] as const);
const sentences = useQuery({ queryKey: sentencesQueryKey, queryFn: () => sentenceApi.list(chapterId.value), enabled: computed(() => Boolean(chapterId.value)) });
const sortedSentences = computed(() => [...(sentences.data.value || [])].sort((a, b) => a.order - b.order));
const activeSentence = computed(() => sortedSentences.value.find((item) => item.id === activeSentenceId.value) || null);
const sentenceGroups = computed(() => {
  const groups: Array<{ index: number; start: number; end: number; label: string; sentenceIds: number[] }> = [];
  const size = 5;
  for (let start = 0; start < sortedSentences.value.length; start += size) {
    const end = Math.min(start + size - 1, sortedSentences.value.length - 1);
    const index = Math.floor(start / size);
    const sentenceIds = sortedSentences.value.slice(start, end + 1).map((item) => item.id);
    groups.push({
      index,
      start,
      end,
      label: `第 ${start + 1}-${end + 1} 句`,
      sentenceIds,
    });
  }
  return groups;
});
const selectedSentenceIds = computed(() =>
  sentenceGroups.value
    .filter((group) => selectedSentenceGroupIndexes.value.includes(group.index))
    .flatMap((group) => group.sentenceIds),
);
const selectedSentences = computed(() => sortedSentences.value.filter((item) => selectedSentenceIds.value.includes(item.id)));
const batchLines = computed(() => parseBatchInputLines(batchInput.value));
const batchInputLineNumbers = computed(() => {
  const lineCount = Math.max(16, batchInput.value.split(/\r?\n/).length);
  return Array.from({ length: lineCount }, (_, index) => index + 1);
});
const canEditChapterSentences = computed(() => Boolean(chapterId.value));
const batchPreviewRows = computed(() =>
  batchLines.value.map((line, index) => ({
    index,
    text: line,
    splitText: batchSplitTexts.value[index] || '',
    parts: parsePipeSplitText(batchSplitTexts.value[index] || ''),
  })),
);
const batchGroups = computed(() => {
  const groups: Array<{ index: number; start: number; end: number; label: string; lineIndexes: number[] }> = [];
  const size = 5;
  for (let start = 0; start < batchLines.value.length; start += size) {
    const end = Math.min(start + size - 1, batchLines.value.length - 1);
    const index = Math.floor(start / size);
    const lineIndexes = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    groups.push({
      index,
      start,
      end,
      label: `第 ${start + 1}-${end + 1} 句`,
      lineIndexes,
    });
  }
  return groups;
});
type LearningUnitKind = 'word' | 'phrase' | 'sentence';

function normalizeText(value: string) {
  return value.trim().replace(/[’‘]/g, "'").replace(/[.,!?]/g, '').replace(/\s+/g, ' ').toLowerCase();
}

function isWordUnit(value: string) {
  return /^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(value.trim());
}

function inferLearningUnitKind(text: string, sentenceText = ''): LearningUnitKind {
  const normalizedText = normalizeText(text);
  const normalizedSentence = normalizeText(sentenceText);
  if (normalizedText && normalizedSentence && normalizedText === normalizedSentence) return 'sentence';
  return isWordUnit(text) ? 'word' : 'phrase';
}

function learningUnitKindLabel(kind: LearningUnitKind) {
  if (kind === 'sentence') return '整句';
  if (kind === 'word') return '单词';
  return '短语';
}

const ttsPrewarmRows = computed(() => {
  const rows: Array<{
    key: string;
    type: 'sentence' | 'unit';
    sentenceText: string;
    text: string;
    stage?: LearningUnitKind;
    checked: boolean;
  }> = [];
  const seen = new Set<string>();
  for (const sentence of sortedSentences.value) {
    const sentenceKeySeed = sentence.publicId || `sid-${sentence.id}`;
    const sentenceText = String(sentence.englishText || '').trim();
    if (sentenceText) {
      const key = `s:${sentenceKeySeed}`;
      rows.push({
        key,
        type: 'sentence',
        sentenceText,
        text: sentenceText,
        stage: 'sentence',
        checked: ttsSelectedKeys.value.includes(key),
      });
      seen.add(key);
    }
    const units = Array.isArray(sentence.learningUnits) ? sentence.learningUnits : [];
    for (const unit of units) {
      const text = String(unit.text || '').trim();
      if (!text) continue;
      const stage = inferLearningUnitKind(text, sentenceText);
      if (stage === 'sentence') continue;
      const unitId = String(unit.id || '').trim() || `idx-${rows.length + 1}`;
      const key = `u:${sentenceKeySeed}:${unitId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        key,
        type: 'unit',
        sentenceText,
        text,
        stage,
        checked: ttsSelectedKeys.value.includes(key),
      });
    }
  }
  return rows;
});
const ttsSelectedCount = computed(() => ttsSelectedKeys.value.length);
const ttsPrewarmGroups = computed(() => buildTtsPrewarmGroups(ttsPrewarmRows.value, 5));
const ttsCompletedGroupCount = computed(() =>
  Object.values(ttsGroupFeedback.value).filter((item) => item.status === 'success').length,
);
const ttsProviderOptions = computed(() =>
  (ttsProvidersQuery.data.value?.providers || []).map((item) => ({
    label: item.label,
    value: `${item.provider}::${item.baseUrl || ''}`,
    provider: item.provider,
    baseUrl: item.baseUrl || '',
  })),
);
const selectedProviderOptionValue = computed({
  get() {
    const matched = ttsProviderOptions.value.find(
      (item) => item.provider === ttsProviderSelection.value && (item.baseUrl || '') === (ttsServiceBaseUrl.value || ''),
    );
    if (matched) return matched.value;
    return `${ttsProviderSelection.value}::${ttsServiceBaseUrl.value || ''}`;
  },
  set(value: string) {
    const matched = ttsProviderOptions.value.find((item) => item.value === value);
    if (!matched) return;
    ttsProviderSelection.value = matched.provider;
    ttsServiceBaseUrl.value = matched.baseUrl;
  },
});
const ttsVoiceOptions = computed(() => (ttsVoicesQuery.data.value?.voices || []).map((item) => ({ label: item.label, value: item.value })));

function cloneWordMeta(value?: SentenceWordMeta[] | null) {
  return (value || []).map((item) => ({ ...item }));
}

function cloneLearningUnits(value?: LearningUnit[] | null) {
  return (value || []).map((item) => ({ ...item }));
}

function cloneGrammarUnits(value?: GrammarUnit[] | null) {
  return (value || []).map((item) => ({ ...item }));
}

function trimOptional(value?: string | null) {
  const trimmed = String(value || '').trim();
  return trimmed || undefined;
}

function cleanWordMeta(value: SentenceWordMeta[]) {
  return value
    .map((item) => ({
      word: item.word.trim(),
      meaning: trimOptional(item.meaning),
      usPhonetic: trimOptional(item.usPhonetic),
      ukPhonetic: trimOptional(item.ukPhonetic),
      pos: trimOptional(item.pos),
      tag: trimOptional(item.tag),
      entType: trimOptional(item.entType),
    }))
    .filter((item) => item.word);
}

function cleanLearningUnits(value: LearningUnit[]) {
  return value
    .map((item, index) => ({
      id: item.id || `u${index + 1}`,
      text: item.text.trim(),
      chineseText: trimOptional(item.chineseText),
      order: index + 1,
    }))
    .filter((item) => item.text);
}

function cleanLearningUnitsForAiRefresh(value: LearningUnit[]) {
  return cleanLearningUnits(value).map((item) => ({
    ...item,
    chineseText: undefined,
  }));
}

function cleanGrammarUnits(value: GrammarUnit[]) {
  return value
    .map((item, index) => ({
      id: item.id || `g${index + 1}`,
      role: item.role,
      text: item.text.trim(),
      chineseText: trimOptional(item.chineseText),
      explanation: trimOptional(item.explanation),
      occurrence: item.occurrence && item.occurrence > 0 ? item.occurrence : undefined,
      order: index + 1,
    }))
    .filter((item) => item.text);
}

function resetEditor(nextOrder = sortedSentences.value.length + 1) {
  Object.assign(editor, {
    id: undefined,
    englishText: '',
    chineseText: '',
    analysis: '',
    audioUrl: '',
    order: nextOrder,
    wordMeta: [],
    learningUnits: [],
    grammarUnits: [],
  });
}

function loadSentence(sentence: Sentence | null) {
  if (!sentence) {
    resetEditor();
    return;
  }
  Object.assign(editor, {
    id: sentence.id,
    englishText: sentence.englishText,
    chineseText: sentence.chineseText || '',
    analysis: sentence.analysis || '',
    audioUrl: sentence.audioUrl || '',
    order: sentence.order,
    wordMeta: cloneWordMeta(sentence.wordMeta),
    learningUnits: cloneLearningUnits(sentence.learningUnits),
    grammarUnits: cloneGrammarUnits(sentence.grammarUnits),
  });
}

function parsePipeSplitText(value: string) {
  return value.split('|').map((part) => part.trim()).filter(Boolean);
}

function parseBatchInputLines(value: string) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function pipeTextToLearningUnits(englishText: string, splitText: string): LearningUnit[] {
  const sentenceKey = normalizeText(englishText);
  const seen = new Set<string>();
  const rows: LearningUnit[] = [];

  for (const text of parsePipeSplitText(splitText)) {
    const key = normalizeText(text);
    if (!text || !key || seen.has(key) || key === sentenceKey) continue;
    seen.add(key);
    rows.push({
      id: `u${rows.length + 1}`,
      text,
      chineseText: '',
      order: rows.length + 1,
    });
  }

  return rows;
}

function requireChapterId() {
  const id = chapterId.value;
  if (!id) {
    throw new Error('章节信息还未加载完成，请稍后再试');
  }
  return id;
}

function sentenceMenuOptions(item: Sentence) {
  return [
    {
      key: `delete:${item.id}`,
      label: '删除句子',
      icon: () => h(Icon, { icon: 'lucide:trash-2', width: '14' }),
    },
  ];
}

function reorderSentences(items: Sentence[], draggedId: number, targetId: number) {
  const sourceIndex = items.findIndex((item) => item.id === draggedId);
  const targetIndex = items.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return [];

  const next = [...items];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, moved);

  return next
    .map((item, index) => ({ id: item.id, order: index + 1 }))
    .filter((item, index) => items[index]?.id !== item.id || items[index]?.order !== item.order);
}

function handleSentenceDragStart(sentenceId: number) {
  if (!canEditChapterSentences.value || reorderMutation.isPending.value) return;
  draggingSentenceId.value = sentenceId;
  dragOverSentenceId.value = sentenceId;
}

function handleSentenceDragEnter(sentenceId: number) {
  if (!draggingSentenceId.value || draggingSentenceId.value === sentenceId) return;
  dragOverSentenceId.value = sentenceId;
}

function clearSentenceDragState() {
  draggingSentenceId.value = null;
  dragOverSentenceId.value = null;
}

async function handleSentenceDrop(targetSentenceId: number) {
  const draggedId = draggingSentenceId.value;
  clearSentenceDragState();
  if (!draggedId || draggedId === targetSentenceId) return;
  await reorderMutation.mutateAsync({ draggedId, targetId: targetSentenceId });
}

function handleSentenceMenuSelect(key: string) {
  if (!key.startsWith('delete:')) return;
  const sentenceId = Number(key.split(':')[1]);
  if (!Number.isInteger(sentenceId)) return;
  void removeMutation.mutate(sentenceId);
}

function toggleSentenceGroupSelection(groupIndex: number) {
  if (selectedSentenceGroupIndexes.value.includes(groupIndex)) {
    selectedSentenceGroupIndexes.value = selectedSentenceGroupIndexes.value.filter((item) => item !== groupIndex);
    return;
  }
  selectedSentenceGroupIndexes.value = [...selectedSentenceGroupIndexes.value, groupIndex].sort((a, b) => a - b);
}

function toggleSelectAllSentenceGroups() {
  if (selectedSentenceGroupIndexes.value.length === sentenceGroups.value.length) {
    selectedSentenceGroupIndexes.value = [];
    return;
  }
  selectedSentenceGroupIndexes.value = sentenceGroups.value.map((group) => group.index);
}

function toggleBatchGroupSelection(groupIndex: number) {
  if (selectedBatchGroupIndexes.value.includes(groupIndex)) {
    selectedBatchGroupIndexes.value = selectedBatchGroupIndexes.value.filter((item) => item !== groupIndex);
    return;
  }
  selectedBatchGroupIndexes.value = [...selectedBatchGroupIndexes.value, groupIndex].sort((a, b) => a - b);
}

function toggleSelectAllBatchGroups() {
  if (selectedBatchGroupIndexes.value.length === batchGroups.value.length) {
    selectedBatchGroupIndexes.value = [];
    return;
  }
  selectedBatchGroupIndexes.value = batchGroups.value.map((group) => group.index);
}

function handleBatchInputScroll(event: Event) {
  batchInputScrollTop.value = (event.target as HTMLTextAreaElement).scrollTop;
}

function openTtsPrewarmModal() {
  ttsSelectedKeys.value = ttsPrewarmRows.value.map((item) => item.key);
  ttsSelectedGroupIndexes.value = ttsPrewarmGroups.value.map((group) => group.index);
  ttsCurrentGroupIndex.value = null;
  ttsGroupFeedback.value = {};
  applySavedTtsPreferences();
  ttsPrewarmVisible.value = true;
}

function applySavedTtsPreferences() {
  const raw = localStorage.getItem(TTS_PREWARM_PREF_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as { provider?: TtsProviderType; serviceBaseUrl?: string; voice?: string };
    if (parsed.provider === 'edge' || parsed.provider === 'kokoro' || parsed.provider === 'tencent') {
      ttsProviderSelection.value = parsed.provider;
    }
    if (parsed.serviceBaseUrl) {
      ttsServiceBaseUrl.value = parsed.serviceBaseUrl;
    }
    if (parsed.voice) {
      ttsVoice.value = parsed.voice;
    }
  } catch {
    // ignore invalid cache
  }
}

function saveTtsPreferences() {
  localStorage.setItem(
    TTS_PREWARM_PREF_KEY,
    JSON.stringify({
      provider: ttsProviderSelection.value,
      serviceBaseUrl: ttsServiceBaseUrl.value || undefined,
      voice: ttsVoice.value || undefined,
    }),
  );
}

function toggleTtsItem(key: string) {
  if (ttsPrewarmMutation.isPending.value) return;
  if (ttsSelectedKeys.value.includes(key)) {
    ttsSelectedKeys.value = ttsSelectedKeys.value.filter((item) => item !== key);
  } else {
    ttsSelectedKeys.value = [...ttsSelectedKeys.value, key];
  }

  const group = ttsPrewarmGroups.value.find((item) => item.itemKeys.includes(key));
  if (!group) return;
  const hasSelectedItem = group.itemKeys.some((itemKey) => ttsSelectedKeys.value.includes(itemKey));
  if (hasSelectedItem && !ttsSelectedGroupIndexes.value.includes(group.index)) {
    ttsSelectedGroupIndexes.value = [...ttsSelectedGroupIndexes.value, group.index].sort((a, b) => a - b);
  } else if (!hasSelectedItem) {
    ttsSelectedGroupIndexes.value = ttsSelectedGroupIndexes.value.filter((item) => item !== group.index);
  }
}

function toggleSelectAllTtsItems() {
  if (ttsPrewarmMutation.isPending.value) return;
  if (ttsSelectedKeys.value.length === ttsPrewarmRows.value.length) {
    ttsSelectedKeys.value = [];
    ttsSelectedGroupIndexes.value = [];
    return;
  }
  ttsSelectedKeys.value = ttsPrewarmRows.value.map((item) => item.key);
  ttsSelectedGroupIndexes.value = ttsPrewarmGroups.value.map((group) => group.index);
}

function toggleTtsGroup(groupIndex: number) {
  if (ttsPrewarmMutation.isPending.value) return;
  const group = ttsPrewarmGroups.value.find((item) => item.index === groupIndex);
  if (!group) return;

  if (ttsSelectedGroupIndexes.value.includes(groupIndex)) {
    const groupKeySet = new Set(group.itemKeys);
    ttsSelectedKeys.value = ttsSelectedKeys.value.filter((key) => !groupKeySet.has(key));
    ttsSelectedGroupIndexes.value = ttsSelectedGroupIndexes.value.filter((item) => item !== groupIndex);
    return;
  }

  ttsSelectedKeys.value = Array.from(new Set([...ttsSelectedKeys.value, ...group.itemKeys]));
  ttsSelectedGroupIndexes.value = [...ttsSelectedGroupIndexes.value, groupIndex].sort((a, b) => a - b);
  const { [groupIndex]: _removed, ...remainingFeedback } = ttsGroupFeedback.value;
  ttsGroupFeedback.value = remainingFeedback;
}

const saveMutation = useMutation({
  mutationFn: () => {
    const currentChapterId = requireChapterId();
    const payload: Partial<Sentence> = {
      englishText: editor.englishText.trim(),
      chineseText: editor.chineseText.trim(),
      analysis: editor.analysis.trim(),
      audioUrl: editor.audioUrl.trim(),
      order: Number(editor.order || 1),
      chapterId: currentChapterId,
      wordMeta: cleanWordMeta(editor.wordMeta),
      learningUnits: cleanLearningUnits(editor.learningUnits),
      grammarUnits: cleanGrammarUnits(editor.grammarUnits),
    };
    return editor.id ? sentenceApi.update(editor.id, payload) : sentenceApi.create(payload);
  },
  onSuccess: async (saved) => {
    message.success('句子已保存');
    activeSentenceId.value = saved.id;
    await queryClient.invalidateQueries({ queryKey: sentencesQueryKey.value });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const removeMutation = useMutation({
  mutationFn: async (sentenceId?: number) => {
    const targetId = sentenceId ?? editor.id;
    if (!targetId) {
      throw new Error('当前句子还未保存，无法删除');
    }
    await sentenceApi.remove(targetId);
    return targetId;
  },
  onSuccess: async (removedId) => {
    message.success('句子已删除');
    selectedSentenceGroupIndexes.value = [];
    if (activeSentenceId.value === removedId) {
      activeSentenceId.value = 'new';
      resetEditor();
    }
    await queryClient.invalidateQueries({ queryKey: sentencesQueryKey.value });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const reorderMutation = useMutation({
  mutationFn: async ({ draggedId, targetId }: { draggedId: number; targetId: number }) => {
    const changedItems = reorderSentences(sortedSentences.value, draggedId, targetId);
    if (!changedItems.length) return 0;
    await Promise.all(changedItems.map((item) => sentenceApi.update(item.id, { order: item.order })));
    return changedItems.length;
  },
  onSuccess: async (changedCount) => {
    if (!changedCount) return;
    message.success('句子顺序已更新');
    await queryClient.invalidateQueries({ queryKey: sentencesQueryKey.value });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const aiCurrentMutation = useMutation({
  mutationFn: async () => {
    const result = await aiApi.generateWordMetaBatch([
      {
        key: 'current',
        englishText: editor.englishText.trim(),
        chineseText: editor.chineseText.trim(),
        analysis: editor.analysis.trim(),
        wordMeta: cleanWordMeta(editor.wordMeta),
        learningUnits: cleanLearningUnitsForAiRefresh(editor.learningUnits),
        grammarUnits: cleanGrammarUnits(editor.grammarUnits),
      },
    ]);
    const item = result.items[0];
    if (!item?.success || !item.data) {
      throw new Error(item?.error || 'AI补全当前句子失败');
    }
    return item.data;
  },
  onSuccess: (result) => {
    editor.chineseText = result.chineseText || editor.chineseText;
    editor.analysis = result.analysis || editor.analysis;
    editor.wordMeta = cloneWordMeta(result.wordMeta);
    editor.learningUnits = cloneLearningUnits(result.learningUnits);
    editor.grammarUnits = cloneGrammarUnits(result.grammarUnits);
    message.success(result.notice || 'AI已补全当前句子');
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const aiSplitCurrentMutation = useMutation({
  mutationFn: async () => {
    const englishText = editor.englishText.trim();
    if (!englishText) throw new Error('请先输入英文句子');
    const splitResult = await aiApi.batchSplitLearningUnits([englishText]);
    const splitItem = splitResult.items[0];
    const splitLearningUnits = splitItem?.learningUnits?.length ? splitItem.learningUnits : pipeTextToLearningUnits(englishText, englishText);
    const enrichResult = await aiApi.generateWordMetaBatch([
      {
        key: 'current-split',
        englishText,
        chineseText: editor.chineseText.trim(),
        analysis: editor.analysis.trim(),
        wordMeta: cleanWordMeta(editor.wordMeta),
        learningUnits: cleanLearningUnitsForAiRefresh(splitLearningUnits),
        grammarUnits: cleanGrammarUnits(editor.grammarUnits),
      },
    ]);
    const enrichItem = enrichResult.items[0];
    if (!enrichItem?.success || !enrichItem.data) {
      throw new Error(enrichItem?.error || 'AI拆分并补全失败');
    }
    return { data: enrichItem.data, notice: enrichItem.notice || splitResult.notice };
  },
  onSuccess: ({ data, notice }) => {
    editor.chineseText = data.chineseText || editor.chineseText;
    editor.analysis = data.analysis || editor.analysis;
    editor.wordMeta = cloneWordMeta(data.wordMeta);
    editor.learningUnits = cloneLearningUnits(data.learningUnits);
    editor.grammarUnits = cloneGrammarUnits(data.grammarUnits);
    message.success(notice || 'AI拆分并补全完成');
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const aiBatchMutation = useMutation({
  mutationFn: async () => {
    if (!selectedSentenceGroupIndexes.value.length) {
      throw new Error('请先勾选需要补全的分组');
    }

    let totalSuccess = 0;
    let totalFailed = 0;
    let totalCount = 0;
    const selectedGroups = sentenceGroups.value.filter((group) => selectedSentenceGroupIndexes.value.includes(group.index));

    for (const group of selectedGroups) {
      const groupSentences = sortedSentences.value.filter((item) => group.sentenceIds.includes(item.id));
      if (!groupSentences.length) continue;

      const items = groupSentences.map((item) => ({
        key: String(item.id),
        englishText: item.englishText,
        chineseText: item.chineseText || '',
        analysis: item.analysis || '',
        wordMeta: item.wordMeta || [],
        learningUnits: item.learningUnits || [],
        grammarUnits: item.grammarUnits || [],
      }));

      const result = await aiApi.generateWordMetaBatch(items);
      const successItems = result.items.filter((item) => item.success && item.data);
      await Promise.all(
        successItems.map((item) =>
          sentenceApi.update(Number(item.key), {
            chineseText: item.data?.chineseText,
            analysis: item.data?.analysis,
            wordMeta: item.data?.wordMeta,
            grammarUnits: item.data?.grammarUnits,
          }),
        ),
      );

      totalSuccess += result.summary.success;
      totalFailed += result.summary.failed;
      totalCount += result.summary.total;
    }

    return {
      total: totalCount,
      success: totalSuccess,
      failed: totalFailed,
      groupCount: selectedGroups.length,
    };
  },
  onSuccess: async (summary) => {
    message.success(`批量补全完成（${summary.groupCount}组）：成功 ${summary.success} 条，失败 ${summary.failed} 条`);
    selectedSentenceGroupIndexes.value = [];
    await queryClient.invalidateQueries({ queryKey: sentencesQueryKey.value });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const splitLearningUnitsBatchMutation = useMutation({
  mutationFn: async () => {
    if (!selectedSentenceGroupIndexes.value.length) {
      throw new Error('请先勾选需要拆分的分组');
    }

    let totalSuccess = 0;
    let totalFailed = 0;
    let totalCount = 0;
    const selectedGroups = sentenceGroups.value.filter((group) => selectedSentenceGroupIndexes.value.includes(group.index));

    for (const group of selectedGroups) {
      const groupSentences = sortedSentences.value.filter((item) => group.sentenceIds.includes(item.id));
      if (!groupSentences.length) continue;

      const result = await aiApi.batchSplitLearningUnits(groupSentences.map((item) => item.englishText));
      await Promise.all(
        groupSentences.map((sentence, index) => {
          const splitItem = result.items[index];
          const learningUnits = splitItem?.learningUnits?.length
            ? splitItem.learningUnits
            : pipeTextToLearningUnits(sentence.englishText, sentence.englishText);
          return sentenceApi.update(sentence.id, { learningUnits });
        }),
      );

      totalCount += groupSentences.length;
      totalSuccess += groupSentences.length;
    }

    return {
      total: totalCount,
      success: totalSuccess,
      failed: totalFailed,
      groupCount: selectedGroups.length,
    };
  },
  onSuccess: async (summary) => {
    message.success(`批量拆分完成（${summary.groupCount}组）：成功 ${summary.success} 条`);
    selectedSentenceGroupIndexes.value = [];
    await queryClient.invalidateQueries({ queryKey: sentencesQueryKey.value });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const ttsPrewarmMutation = useMutation({
  mutationFn: async () => {
    if (!chapterPublicId.value) {
      throw new Error('章节标识缺失，无法执行TTS预热');
    }
    if (!ttsSelectedKeys.value.length) {
      throw new Error('请先勾选要生成的句子或练习单元');
    }
    const selectedItems = ttsPrewarmRows.value
      .filter((item) => ttsSelectedKeys.value.includes(item.key))
      .map((item) => ({ key: item.key, text: item.text }));
    if (!ttsVoice.value) {
      throw new Error('请先选择发音人');
    }
    const selectedKeySet = new Set(selectedItems.map((item) => item.key));
    const queue = ttsPrewarmGroups.value
      .filter((group) => ttsSelectedGroupIndexes.value.includes(group.index))
      .map((group) => ({
        ...group,
        items: ttsPrewarmRows.value
          .filter((item) => group.itemKeys.includes(item.key) && selectedKeySet.has(item.key))
          .map((item) => ({ key: item.key, text: item.text })),
      }))
      .filter((group) => group.items.length > 0);
    if (!queue.length) {
      throw new Error('请先选择需要生成的分组');
    }

    saveTtsPreferences();
    let totalSuccess = 0;
    let totalFailed = 0;

    for (let position = 0; position < queue.length; position += 1) {
      const group = queue[position];
      ttsCurrentGroupIndex.value = group.index;
      ttsGroupFeedback.value = {
        ...ttsGroupFeedback.value,
        [group.index]: {
          status: 'running',
          success: 0,
          failed: 0,
          total: group.items.length,
          durationMs: 0,
        },
      };

      try {
        const result = await aiApi.prewarmTtsByChapter(chapterPublicId.value, true, group.items, {
          provider: ttsProviderSelection.value,
          serviceBaseUrl: ttsServiceBaseUrl.value || undefined,
          voice: ttsVoice.value,
        });
        const successItems = result.items.filter((item) => item.success);
        const successKeys = successItems.map((item) => item.key);
        const successTextSet = new Set(successItems.map((item) => normalizeText(item.text)));
        const matchedSuccessKeys = ttsPrewarmRows.value
          .filter((item) => successTextSet.has(normalizeText(item.text)))
          .map((item) => item.key);
        ttsSelectedKeys.value = removeSuccessfulTtsSelections(
          ttsSelectedKeys.value,
          [...successKeys, ...matchedSuccessKeys],
        );

        totalSuccess += result.summary.success;
        totalFailed += result.summary.failed;
        const status = result.summary.failed === 0 ? 'success' : result.summary.success > 0 ? 'partial' : 'failed';
        ttsGroupFeedback.value = {
          ...ttsGroupFeedback.value,
          [group.index]: {
            status,
            success: result.summary.success,
            failed: result.summary.failed,
            total: result.summary.total,
            durationMs: result.summary.durationMs,
          },
        };
        const groupHasRemainingItems = group.itemKeys.some((key) => ttsSelectedKeys.value.includes(key));
        if (!groupHasRemainingItems) {
          ttsSelectedGroupIndexes.value = ttsSelectedGroupIndexes.value.filter((item) => item !== group.index);
        }

        const progressLabel = `第 ${position + 1}/${queue.length} 组`;
        if (status === 'success') {
          message.success(`${progressLabel} 已成功：${result.summary.success} 条`);
        } else {
          message.warning(`${progressLabel} 完成：成功 ${result.summary.success} 条，失败 ${result.summary.failed} 条`);
        }
      } catch (error) {
        totalFailed += group.items.length;
        ttsGroupFeedback.value = {
          ...ttsGroupFeedback.value,
          [group.index]: {
            status: 'failed',
            success: 0,
            failed: group.items.length,
            total: group.items.length,
            durationMs: 0,
          },
        };
        message.error(`第 ${position + 1}/${queue.length} 组失败：${resolveApiError(error)}`);
      }
    }

    ttsCurrentGroupIndex.value = null;
    return {
      total: totalSuccess + totalFailed,
      success: totalSuccess,
      failed: totalFailed,
      groupCount: queue.length,
    };
  },
  onSuccess: (summary) => {
    const resultMessage = `TTS队列完成（${summary.groupCount}组）：成功 ${summary.success} 条，失败 ${summary.failed} 条`;
    if (summary.failed > 0) message.warning(resultMessage);
    else message.success(resultMessage);
  },
  onError: (error) => {
    ttsCurrentGroupIndex.value = null;
    message.error(resolveApiError(error));
  },
});

const ttsProvidersQuery = useQuery({
  queryKey: ['ai', 'tts', 'providers'],
  queryFn: () => aiApi.getTtsProviders(),
  staleTime: 5 * 60 * 1000,
});

const ttsVoicesQuery = useQuery({
  queryKey: computed(() => ['ai', 'tts', 'voices', ttsProviderSelection.value, ttsServiceBaseUrl.value] as const),
  queryFn: () =>
    aiApi.getTtsVoices({
      provider: ttsProviderSelection.value,
      serviceBaseUrl: ttsServiceBaseUrl.value || undefined,
    }),
  enabled: computed(() => {
    if (ttsProviderSelection.value === 'kokoro') return Boolean(ttsServiceBaseUrl.value);
    return true;
  }),
  staleTime: 60 * 1000,
});

const publishSecurePayloadMutation = useMutation({
  mutationFn: async () => {
    if (!chapterPublicId.value) throw new Error('章节标识缺失');
    return chapterApi.publishSecurePayload(chapterPublicId.value);
  },
  onSuccess: (result) => {
    message.success(`章节密文发布成功：v${result.version}，共 ${result.sentenceCount} 句`);
  },
  onError: (error) => message.error(resolveApiError(error)),
});

async function runBatchSplit() {
  if (!batchLines.value.length) {
    message.warning('请先输入英文句子');
    return;
  }
  if (!selectedBatchGroupIndexes.value.length) {
    message.warning('请先勾选要拆分的分组');
    return;
  }
  batchSplitting.value = true;
  try {
    const currentTexts = [...batchSplitTexts.value];
    const selectedGroups = batchGroups.value
      .filter((group) => selectedBatchGroupIndexes.value.includes(group.index))
      .sort((a, b) => a.index - b.index);

    for (const group of selectedGroups) {
      const lines = group.lineIndexes.map((index) => batchLines.value[index]).filter(Boolean);
      if (!lines.length) continue;

      const result = await aiApi.batchSplitLearningUnits(lines);
      group.lineIndexes.forEach((sourceIndex, targetIndex) => {
        const line = batchLines.value[sourceIndex];
        const item = result.items[targetIndex];
        const learningUnitTexts = item?.learningUnits?.map((unit) => unit.text.trim()).filter(Boolean);
        const parts = item?.splitUnits?.map((unit) => unit.en.trim()).filter(Boolean);
        currentTexts[sourceIndex] = learningUnitTexts?.length
          ? learningUnitTexts.join(' | ')
          : parts?.length
            ? [...parts, line].join(' | ')
            : line;
      });
    }

    batchSplitTexts.value = currentTexts;
    selectedBatchGroupIndexes.value = [];
    message.success(`AI拆分完成（${selectedGroups.length}组）`);
  } catch (error) {
    message.error(resolveApiError(error));
  } finally {
    batchSplitting.value = false;
  }
}

async function saveBatch() {
  let currentChapterId: number;
  try {
    currentChapterId = requireChapterId();
  } catch (error) {
    message.error(resolveApiError(error));
    return;
  }

  const startOrder = sortedSentences.value.length + 1;
  try {
    await Promise.all(
      batchLines.value.map((line, index) =>
        sentenceApi.create({
          englishText: line,
          chineseText: '',
          order: startOrder + index,
          chapterId: currentChapterId,
          learningUnits: pipeTextToLearningUnits(line, batchSplitTexts.value[index] || ''),
        }),
      ),
    );
    message.success(`已录入 ${batchLines.value.length} 条句子`);
    batchVisible.value = false;
    batchInput.value = '';
    batchSplitTexts.value = [];
    selectedBatchGroupIndexes.value = [];
    await queryClient.invalidateQueries({ queryKey: sentencesQueryKey.value });
  } catch (error) {
    message.error(resolveApiError(error));
  }
}

watch(activeSentenceId, () => loadSentence(activeSentence.value));
watch(sortedSentences, (items) => {
  selectedSentenceGroupIndexes.value = selectedSentenceGroupIndexes.value.filter((index) => sentenceGroups.value.some((group) => group.index === index));
  if (activeSentenceId.value === 'new' || !items.some((item) => item.id === activeSentenceId.value)) resetEditor(items.length + 1);
}, { immediate: true });
watch(batchInput, (nextValue, prevValue = '') => {
  const previousLines = parseBatchInputLines(prevValue);
  const previousSplitQueues = new Map<string, string[]>();
  previousLines.forEach((line, index) => {
    const queue = previousSplitQueues.get(line) || [];
    queue.push(batchSplitTexts.value[index] || '');
    previousSplitQueues.set(line, queue);
  });

  batchSplitTexts.value = batchLines.value.map((line) => previousSplitQueues.get(line)?.shift() || '');
  selectedBatchGroupIndexes.value = batchGroups.value.map((group) => group.index);
});

watch(
  () => ttsProvidersQuery.data.value,
  (value) => {
    if (!value) return;
    const hasCurrent = value.providers.some(
      (item) =>
        item.provider === ttsProviderSelection.value
        && (item.baseUrl || '') === (ttsServiceBaseUrl.value || ''),
    );
    if (!hasCurrent) {
      ttsProviderSelection.value = value.defaultProvider.provider;
      ttsServiceBaseUrl.value = value.defaultProvider.serviceBaseUrl || '';
    }
  },
  { immediate: true },
);

watch(
  () => ttsVoicesQuery.data.value?.voices,
  (voices) => {
    if (!voices?.length) {
      ttsVoice.value = '';
      return;
    }
    const exists = voices.some((item) => item.value === ttsVoice.value);
    if (!exists) {
      ttsVoice.value = voices[0].value;
    }
  },
  { immediate: true },
);
</script>

<template>
  <section class="editor-page">
    <header class="editor-hero page-card">
      <NButton text @click="$router.push(`/studio/courses/${coursePublicId}`)"><template #icon><Icon icon="lucide:chevron-left" /></template>返回章节</NButton>
      <div>
        <h2>{{ course?.title || '课程' }} / {{ chapter?.title || '章节' }}</h2>
      </div>
      <div class="hero-actions">
        <NButton secondary :disabled="!canEditChapterSentences" @click="batchVisible = true"><template #icon><Icon icon="lucide:list-plus" /></template>批量录入</NButton>
        <NButton secondary :disabled="!canEditChapterSentences" @click="openTtsPrewarmModal"><template #icon><Icon icon="lucide:audio-lines" /></template>批量生成TTS</NButton>
        <NButton secondary :disabled="!canEditChapterSentences" :loading="publishSecurePayloadMutation.isPending.value" @click="publishSecurePayloadMutation.mutate()"><template #icon><Icon icon="lucide:shield-check" /></template>发布章节密文</NButton>
        <NButton secondary :disabled="!canEditChapterSentences" :loading="splitLearningUnitsBatchMutation.isPending.value" @click="splitLearningUnitsBatchMutation.mutate()"><template #icon><Icon icon="lucide:split" /></template>批量拆分练习单元（已选 {{ selectedSentenceGroupIndexes.length }} 组）</NButton>
        <NButton type="primary" :disabled="!canEditChapterSentences" :loading="aiBatchMutation.isPending.value" @click="aiBatchMutation.mutate()"><template #icon><Icon icon="lucide:sparkles" /></template>批量 AI 补全（已选 {{ selectedSentenceGroupIndexes.length }} 组）</NButton>
      </div>
    </header>

    <div class="sentence-group-toolbar page-card">
      <div class="batch-group-toolbar-left">
        <span class="batch-group-label">批量补全分组（每组5句）</span>
        <NButton text size="small" @click="toggleSelectAllSentenceGroups">
          {{ selectedSentenceGroupIndexes.length === sentenceGroups.length ? '清空勾选' : '全选分组' }}
        </NButton>
      </div>
      <span class="batch-group-count">已选 {{ selectedSentenceGroupIndexes.length }} 组</span>
      <div class="batch-group-list">
        <button
          v-for="group in sentenceGroups"
          :key="group.index"
          type="button"
          class="batch-group-chip"
          :class="{ active: selectedSentenceGroupIndexes.includes(group.index) }"
          @click="toggleSentenceGroupSelection(group.index)"
        >
          {{ group.label }}
        </button>
      </div>
    </div>

    <div class="workspace">
      <aside class="sentence-list page-card">
        <button class="sentence-item" :class="{ active: activeSentenceId === 'new' }" type="button" @click="activeSentenceId = 'new'">
          <Icon icon="lucide:plus" width="16" /> 新增句子
        </button>
        <div
          v-for="item in sortedSentences"
          :key="item.id"
          class="sentence-item"
          :class="{
            active: activeSentenceId === item.id,
            dragging: draggingSentenceId === item.id,
            'drag-over': dragOverSentenceId === item.id && draggingSentenceId !== item.id,
          }"
          :draggable="canEditChapterSentences && !reorderMutation.isPending.value"
          @dragstart="handleSentenceDragStart(item.id)"
          @dragenter.prevent="handleSentenceDragEnter(item.id)"
          @dragover.prevent="handleSentenceDragEnter(item.id)"
          @dragend="clearSentenceDragState"
          @drop.prevent="handleSentenceDrop(item.id)"
        >
          <button class="sentence-item-main" type="button" @click="activeSentenceId = item.id">
            <span>{{ item.order }}</span>
            <div class="sentence-copy">
              <b>{{ item.englishText }}</b>
              <small>{{ item.chineseText || '待补全中文' }}</small>
            </div>
          </button>
          <NDropdown trigger="click" :options="sentenceMenuOptions(item)" @select="handleSentenceMenuSelect">
            <button class="sentence-item-menu" type="button" @click.stop>
              <Icon icon="lucide:ellipsis" width="16" />
            </button>
          </NDropdown>
        </div>
      </aside>

      <main class="editor-panel page-card">
        <div class="editor-body">
          <NTabs type="segment" animated>
            <NTabPane name="basic" tab="基本信息">
              <div class="tab-grid">
                <NForm label-placement="top">
                  <NFormItem label="英文句子"><NInput v-model:value="editor.englishText" type="textarea" :rows="3" /></NFormItem>
                  <NFormItem label="中文释义"><NInput v-model:value="editor.chineseText" /></NFormItem>
                  <NFormItem label="学习解析"><NInput v-model:value="editor.analysis" type="textarea" :rows="5" /></NFormItem>
                  <div class="two-cols">
                    <NFormItem label="排序"><NInputNumber v-model:value="editor.order" :min="0" /></NFormItem>
                    <NFormItem label="音频链接"><NInput v-model:value="editor.audioUrl" /></NFormItem>
                  </div>
                </NForm>
                <section class="ai-panel soft-panel">
                  <p class="kicker">AI Assist</p>
                  <h3>当前句子辅助</h3>
                  <p>先写英文，再让 AI 补全中文、逐词信息和练习单元。补全后仍可人工微调。</p>
                  <NButton type="primary" block :disabled="!editor.englishText.trim()" :loading="aiCurrentMutation.isPending.value" @click="aiCurrentMutation.mutate()">
                    <template #icon><Icon icon="lucide:wand-sparkles" /></template>AI生成当前句子
                  </NButton>
                </section>
              </div>
            </NTabPane>
            <NTabPane name="wordMeta" tab="逐词信息">
              <WordMetaVisualEditor v-model="editor.wordMeta" />
            </NTabPane>
            <NTabPane name="units" tab="练习单元">
              <LearningUnitsVisualEditor v-model="editor.learningUnits" @ai-split="aiSplitCurrentMutation.mutate()" />
            </NTabPane>
            <NTabPane name="grammar" tab="语法结构">
              <GrammarUnitsVisualEditor v-model="editor.grammarUnits" />
            </NTabPane>
          </NTabs>
        </div>
        <footer class="editor-footer">
          <NButton @click="resetEditor()">清空为新句子</NButton>
          <NPopconfirm
            v-if="editor.id"
            positive-text="删除"
            negative-text="取消"
            @positive-click="removeMutation.mutate(editor.id)"
          >
            <template #trigger>
              <NButton type="error" secondary :disabled="!canEditChapterSentences" :loading="removeMutation.isPending.value">删除当前句子</NButton>
            </template>
            删除后不可恢复，确认删除这条句子吗？
          </NPopconfirm>
          <NButton type="primary" :disabled="!canEditChapterSentences || !editor.englishText.trim()" :loading="saveMutation.isPending.value" @click="saveMutation.mutate()">保存当前句子</NButton>
        </footer>
      </main>
    </div>

    <NModal v-model:show="batchVisible" preset="card" title="批量录入句子" class="batch-modal">
      <div class="batch-group-toolbar">
        <div class="batch-group-toolbar-left">
          <span class="batch-group-label">AI拆分分组（每组5句）</span>
          <NButton text size="small" @click="toggleSelectAllBatchGroups">
            {{ selectedBatchGroupIndexes.length === batchGroups.length ? '清空勾选' : '全选分组' }}
          </NButton>
        </div>
        <span class="batch-group-count">已选 {{ selectedBatchGroupIndexes.length }} 组</span>
      </div>
      <div class="batch-group-list">
        <button
          v-for="group in batchGroups"
          :key="group.index"
          type="button"
          class="batch-group-chip"
          :class="{ active: selectedBatchGroupIndexes.includes(group.index) }"
          @click="toggleBatchGroupSelection(group.index)"
        >
          {{ group.label }}
        </button>
      </div>
      <div class="batch-layout">
        <section>
          <h3>英文句子</h3>
          <div class="batch-line-editor">
            <div class="batch-line-gutter" aria-hidden="true">
              <div class="batch-line-numbers" :style="{ transform: `translateY(-${batchInputScrollTop}px)` }">
                <span v-for="lineNumber in batchInputLineNumbers" :key="lineNumber">{{ lineNumber }}</span>
              </div>
            </div>
            <textarea
              v-model="batchInput"
              class="batch-line-textarea"
              rows="16"
              spellcheck="false"
              placeholder="每行一条英文句子"
              @scroll="handleBatchInputScroll"
            />
          </div>
        </section>
        <div class="batch-center"><NButton type="primary" :loading="batchSplitting" @click="runBatchSplit">AI拆分</NButton></div>
        <section>
          <h3>拆分结果</h3>
          <div class="split-preview">
            <article v-for="(row, index) in batchPreviewRows" :key="`${row.text}-${index}`">
              <strong>第 {{ index + 1 }} 句</strong>
              <p>{{ row.text }}</p>
              <NInput
                v-model:value="batchSplitTexts[index]"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 4 }"
                placeholder="用 | 分割，例如：Good morning | Come in"
              />
              <div v-if="row.parts.length" class="pipe-preview">
                <span v-for="(part, partIndex) in row.parts" :key="`${part}-${partIndex}`" class="pipe-chip">
                  {{ part }}
                </span>
              </div>
              <small v-else class="pipe-empty">等待 AI 拆分，或手动输入后用 | 分割</small>
            </article>
          </div>
        </section>
      </div>
      <template #footer><div class="modal-actions"><NButton @click="batchVisible = false">取消</NButton><NButton type="primary" :disabled="!canEditChapterSentences || !batchLines.length" @click="saveBatch">确认录入</NButton></div></template>
    </NModal>

    <NModal
      v-model:show="ttsPrewarmVisible"
      preset="card"
      title="批量生成TTS"
      class="batch-modal"
      :closable="!ttsPrewarmMutation.isPending.value"
      :mask-closable="!ttsPrewarmMutation.isPending.value"
    >
      <div class="tts-config-grid">
        <NFormItem label="服务地址（预设）" size="small">
          <NSelect
            v-model:value="selectedProviderOptionValue"
            :options="ttsProviderOptions"
            :loading="ttsProvidersQuery.isLoading.value"
            :disabled="ttsPrewarmMutation.isPending.value"
            placeholder="请选择服务地址"
          />
        </NFormItem>
        <NFormItem label="发音人" size="small">
          <NSelect
            v-model:value="ttsVoice"
            :options="ttsVoiceOptions"
            :loading="ttsVoicesQuery.isLoading.value"
            :disabled="!ttsVoiceOptions.length || ttsPrewarmMutation.isPending.value"
            placeholder="请选择发音人"
          />
        </NFormItem>
      </div>
      <div class="tts-group-section">
        <div class="batch-group-toolbar">
          <div class="batch-group-toolbar-left">
            <span class="batch-group-label">生成分组（每组5条）</span>
            <span class="batch-group-count">
              已完成 {{ ttsCompletedGroupCount }} / {{ ttsPrewarmGroups.length }} 组
            </span>
          </div>
          <span class="batch-group-count">已选 {{ ttsSelectedGroupIndexes.length }} 组</span>
        </div>
        <div class="batch-group-list">
          <button
            v-for="group in ttsPrewarmGroups"
            :key="group.index"
            type="button"
            class="batch-group-chip tts-group-chip"
            :class="{
              active: ttsSelectedGroupIndexes.includes(group.index),
              running: ttsGroupFeedback[group.index]?.status === 'running',
              success: ttsGroupFeedback[group.index]?.status === 'success',
              partial: ttsGroupFeedback[group.index]?.status === 'partial',
              failed: ttsGroupFeedback[group.index]?.status === 'failed',
            }"
            :disabled="ttsPrewarmMutation.isPending.value"
            @click="toggleTtsGroup(group.index)"
          >
            <span>{{ group.label }} · {{ group.itemKeys.length }}条</span>
            <small v-if="ttsGroupFeedback[group.index]?.status === 'running'">生成中</small>
            <small v-else-if="ttsGroupFeedback[group.index]?.status === 'success'">
              成功 {{ ttsGroupFeedback[group.index]?.success }} 条
            </small>
            <small v-else-if="ttsGroupFeedback[group.index]?.status === 'partial'">
              成功 {{ ttsGroupFeedback[group.index]?.success }} / 失败 {{ ttsGroupFeedback[group.index]?.failed }}
            </small>
            <small v-else-if="ttsGroupFeedback[group.index]?.status === 'failed'">
              失败 {{ ttsGroupFeedback[group.index]?.failed }} 条
            </small>
          </button>
        </div>
      </div>
      <div class="batch-group-toolbar">
        <div class="batch-group-toolbar-left">
          <span class="batch-group-label">默认全选，可取消不需要生成的项</span>
          <NButton text size="small" :disabled="ttsPrewarmMutation.isPending.value" @click="toggleSelectAllTtsItems">
            {{ ttsSelectedCount === ttsPrewarmRows.length ? '清空勾选' : '全选' }}
          </NButton>
        </div>
        <span class="batch-group-count">已选 {{ ttsSelectedCount }} / {{ ttsPrewarmRows.length }}</span>
      </div>
      <div class="split-preview tts-select-list">
        <article
          v-for="item in ttsPrewarmRows"
          :key="item.key"
          class="tts-select-row"
          :class="{ checked: ttsSelectedKeys.includes(item.key), locked: ttsPrewarmMutation.isPending.value }"
          @click="toggleTtsItem(item.key)"
        >
          <NCheckbox
            :checked="ttsSelectedKeys.includes(item.key)"
            :disabled="ttsPrewarmMutation.isPending.value"
            @click.stop
            @update:checked="() => toggleTtsItem(item.key)"
          />
          <div class="tts-select-content">
            <div class="tts-select-head">
              <span class="tts-select-type">{{ item.type === 'sentence' ? '整句' : `练习单元 · ${learningUnitKindLabel(item.stage || 'phrase')}` }}</span>
              <small>{{ item.sentenceText }}</small>
            </div>
            <p>{{ item.text }}</p>
          </div>
        </article>
      </div>
      <template #footer>
        <div class="modal-actions">
          <NButton :disabled="ttsPrewarmMutation.isPending.value" @click="ttsPrewarmVisible = false">关闭</NButton>
          <NButton type="primary" :disabled="!ttsSelectedCount || !ttsVoice" :loading="ttsPrewarmMutation.isPending.value" @click="ttsPrewarmMutation.mutate()">
            {{
              ttsPrewarmMutation.isPending.value && ttsCurrentGroupIndex !== null
                ? `正在生成第 ${ttsCurrentGroupIndex + 1} 组`
                : '按组选中并生成TTS'
            }}
          </NButton>
        </div>
      </template>
    </NModal>
  </section>
</template>

<style scoped>
.editor-page { display: grid; gap: 14px; }
.editor-hero { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 12px 16px; }
.editor-hero h2 { margin: 0; font-size: 20px; letter-spacing: -0.2px; line-height: 1.25; }
.hero-actions { display: flex; gap: 10px; }
.sentence-group-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 12px 14px; }
.sentence-group-toolbar .batch-group-list { margin-bottom: 0; }
.workspace { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 14px; min-height: calc(100vh - 188px); height: calc(100vh - 188px); }
.sentence-list { display: flex; min-height: 0; flex-direction: column; gap: 6px; overflow: auto; padding: 10px; }
.sentence-item { position: relative; border-radius: 10px; background: transparent; transition: background-color 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease; }
.sentence-item:hover, .sentence-item.active { background: #f2f9ff; }
.sentence-item.dragging { opacity: 0.55; }
.sentence-item.drag-over { background: #e8f4ff; box-shadow: inset 0 0 0 1px rgba(67, 145, 255, 0.22); }
.sentence-item-main { display: grid; width: 100%; grid-template-columns: auto minmax(0, 1fr); gap: 8px 10px; align-items: start; border: 0; border-radius: 10px; background: transparent; color: var(--admin-text); padding: 11px 40px 11px 11px; text-align: left; cursor: pointer; }
.sentence-item-main span { display: grid; width: 26px; height: 26px; place-items: center; border-radius: 7px; background: #fff; color: var(--admin-blue); font-size: 12px; font-weight: 700; }
.sentence-copy { display: grid; gap: 4px; min-width: 0; }
.sentence-item b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sentence-item small { display: block; overflow: hidden; color: var(--admin-muted); text-overflow: ellipsis; white-space: nowrap; }
.sentence-item-menu {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--admin-muted);
  cursor: pointer;
}
.sentence-item-menu:hover { background: rgba(0, 0, 0, 0.05); color: var(--admin-text); }
.editor-panel { display: flex; min-width: 0; min-height: 0; flex-direction: column; overflow: hidden; padding: 14px 18px 0; }
.editor-body { min-height: 0; flex: 1; overflow: auto; padding-bottom: 12px; }
.tab-grid { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 18px; }
.two-cols { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 12px; }
.ai-panel { align-self: start; padding: 18px; }
.ai-panel h3 { margin: 8px 0; font-size: 18px; }
.ai-panel p:not(.kicker) { color: var(--admin-muted); line-height: 1.7; }
.editor-footer {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  border-top: 1px solid var(--admin-border);
  margin-top: auto;
  padding: 12px 0 14px;
  background: var(--admin-surface);
}
.batch-modal { width: min(1080px, 94vw); }
.batch-scheme-panel {
  margin-bottom: 12px;
  padding: 12px;
  border: 1px solid var(--admin-border);
  border-radius: 12px;
  background: var(--admin-surface-soft);
}
.batch-scheme-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.batch-scheme-header small {
  color: var(--admin-muted);
  font-size: 12px;
}
.batch-scheme-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.batch-scheme-card {
  display: grid;
  gap: 6px;
  min-width: 0;
  border: 1px solid var(--admin-border);
  border-radius: 12px;
  background: #fff;
  color: var(--admin-text);
  padding: 12px 14px;
  text-align: left;
  cursor: pointer;
  transition: border-color .15s ease, box-shadow .15s ease, background-color .15s ease;
}
.batch-scheme-card strong { font-size: 14px; }
.batch-scheme-card p {
  margin: 0;
  color: var(--admin-muted);
  font-size: 12px;
  line-height: 1.5;
}
.batch-scheme-card:hover {
  border-color: color-mix(in srgb, var(--admin-blue) 44%, var(--admin-border));
}
.batch-scheme-card.active {
  border-color: var(--admin-blue);
  background: #f2f9ff;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--admin-blue) 10%, transparent);
}
.batch-group-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.batch-group-toolbar-left { display: flex; align-items: center; gap: 10px; }
.batch-group-label { color: var(--admin-muted); font-size: 12px; font-weight: 600; }
.batch-group-count { color: var(--admin-muted); font-size: 12px; }
.batch-group-list { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.batch-group-chip { border: 1px solid var(--admin-border); background: #fff; color: var(--admin-text); border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all .15s ease; }
.batch-group-chip:hover { border-color: color-mix(in srgb, var(--admin-blue) 44%, var(--admin-border)); color: var(--admin-blue); }
.batch-group-chip.active { border-color: var(--admin-blue); background: #f2f9ff; color: var(--admin-blue); }
.tts-group-section { margin-bottom: 4px; padding: 10px 12px 0; border: 1px solid var(--admin-border); border-radius: 10px; background: var(--admin-surface-soft); }
.tts-group-chip { display: grid; gap: 2px; min-width: 116px; text-align: left; }
.tts-group-chip small { color: inherit; font-size: 10px; font-weight: 500; opacity: .82; }
.tts-group-chip:disabled { cursor: not-allowed; }
.tts-group-chip.running { border-color: #f59e0b; background: #fff8e6; color: #b45309; }
.tts-group-chip.success { border-color: #22c55e; background: #effcf3; color: #15803d; }
.tts-group-chip.partial { border-color: #f59e0b; background: #fff8e6; color: #b45309; }
.tts-group-chip.failed { border-color: #ef4444; background: #fff1f1; color: #dc2626; }
.tts-select-row.locked { cursor: wait; }
.batch-layout { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 14px; }
.batch-layout h3 { margin: 0 0 10px; font-size: 14px; }
.batch-center { display: flex; align-items: center; }
.batch-line-editor {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  height: 404px;
  overflow: hidden;
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  background: #fff;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.batch-line-editor:focus-within {
  border-color: var(--admin-blue);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--admin-blue) 12%, transparent);
}
.batch-line-gutter {
  overflow: hidden;
  border-right: 1px solid var(--admin-border);
  background: var(--admin-surface-soft);
  color: var(--admin-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-size: 12px;
  line-height: 22px;
  padding: 10px 8px;
  text-align: right;
  user-select: none;
}
.batch-line-numbers {
  display: grid;
  transition: transform .02s linear;
}
.batch-line-numbers span {
  height: 22px;
}
.batch-line-textarea {
  width: 100%;
  height: 100%;
  min-width: 0;
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--admin-text);
  font: inherit;
  line-height: 22px;
  padding: 10px 12px;
  white-space: pre;
  overflow: auto;
}
.batch-line-textarea::placeholder {
  color: var(--admin-muted);
}
.split-preview { height: 404px; overflow: auto; border-radius: 10px; background: var(--admin-surface-soft); padding: 10px; }
.split-preview article { border-radius: 10px; background: #fff; padding: 10px; }
.split-preview article + article { margin-top: 8px; }
.split-preview p { margin: 4px 0 8px; color: var(--admin-muted); }
.pipe-preview { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.pipe-chip { border-radius: 999px; background: #f2f9ff; color: var(--admin-blue); font-size: 12px; padding: 4px 8px; }
.pipe-empty { display: block; color: var(--admin-muted); margin-top: 8px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.tts-select-list { height: min(56vh, 540px); }
.tts-config-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 10px;
}
.tts-select-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  background: #fff;
  padding: 10px;
  cursor: pointer;
}
.tts-select-row + .tts-select-row { margin-top: 8px; }
.tts-select-row.checked { border-color: color-mix(in srgb, var(--admin-blue) 42%, var(--admin-border)); background: #f8fbff; }
.tts-select-content { min-width: 0; }
.tts-select-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.tts-select-type { color: var(--admin-blue); font-size: 12px; font-weight: 700; white-space: nowrap; }
.tts-select-head small { color: var(--admin-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tts-select-content p { margin: 4px 0 0; line-height: 1.45; word-break: break-word; }
@media (max-width: 1180px) { .workspace, .tab-grid, .batch-layout, .batch-scheme-list { grid-template-columns: 1fr; } .batch-center { justify-content: center; } }
@media (max-width: 760px) {
  .tts-config-grid { grid-template-columns: 1fr; }
}
</style>
