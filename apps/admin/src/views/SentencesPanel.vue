<script setup lang="ts">
import { createSentenceSchema, z } from '@english/schemas';
import { ArrowDown, ArrowRight, Delete, Rank } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { AxiosError } from 'axios';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { VueDraggable } from 'vue-draggable-plus';
import { aiApi, chapterApi, sentenceApi } from '../api/content';
import type { Chapter, LearningUnit, PracticeUnit, Sentence, SentenceWordMeta } from '../api/types';
import { ENT_TYPE_OPTIONS, POS_OPTIONS, TAG_OPTIONS } from '../config/linguistics';
import VForm from '../components/form/VForm.vue';
import VInput from '../components/form/VInput.vue';
import VNumber from '../components/form/VNumber.vue';
import VSelect from '../components/form/VSelect.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
  setValues: (values: Record<string, unknown>) => void;
  setFieldValue: (name: string, value: unknown) => void;
  values: Record<string, unknown>;
}

type WorkspaceStatus = 'saved' | 'draft' | 'ai_failed' | 'generating' | 'saving';

interface WorkspaceSentence {
  key: string;
  id?: number;
  persisted: boolean;
  englishText: string;
  chineseText: string;
  audioUrl: string;
  wordMetaJson: string;
  practiceUnitsJson: string;
  order: number;
  chapterId: number | undefined;
  status: WorkspaceStatus;
}

interface EditorValues {
  englishText: string;
  chineseText: string;
  audioUrl: string;
  wordMetaJson: string;
  practiceUnitsJson: string;
  order: number;
  chapterId: number | undefined;
}

interface EditableWordMeta {
  key: string;
  expanded: boolean;
  word: string;
  usPhonetic: string;
  ukPhonetic: string;
  pos: string;
  tag: string;
  entType:
    | ''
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
    | 'CARDINAL';
  meaning: string;
}

interface EditablePracticeUnit {
  key: string;
  expanded: boolean;
  type: PracticeUnit['type'];
  text: string;
  answerText: string;
  meaning: string;
}

interface AiWordMetaResultPayload {
  chineseText: string;
  analysis?: string;
  wordMeta: SentenceWordMeta[];
  learningUnits: LearningUnit[];
  notice?: string;
  pipeline?: string;
}

const loading = ref(false);
const chapters = ref<Chapter[]>([]);
const savedSentences = ref<WorkspaceSentence[]>([]);
const draftSentences = ref<WorkspaceSentence[]>([]);
const selectedChapterId = ref<number | undefined>();
const chapterSelection = ref<number | undefined>();
const activeKey = ref<string | null>(null);
const editorFormRef = ref<FormExpose | null>(null);
const batchDialogVisible = ref(false);
const batchInput = ref('');
const batchSplitInput = ref('');
const batchSplitting = ref(false);
const batchGenerating = ref(false);
const currentGenerating = ref(false);
const savingCurrent = ref(false);
const savingAll = ref(false);
const reordering = ref(false);
const wordMetaEntries = ref<EditableWordMeta[]>([]);
const practiceUnitEntries = ref<EditablePracticeUnit[]>([]);
const wordMetaSectionExpanded = ref(true);
const practiceUnitSectionExpanded = ref(true);
const editorInitialValues = ref<EditorValues>({
  englishText: '',
  chineseText: '',
  audioUrl: '',
  wordMetaJson: '',
  practiceUnitsJson: '',
  order: 1,
  chapterId: undefined,
});

const sentenceEditorSchema = createSentenceSchema
  .omit({
    wordMeta: true,
  })
  .extend({
    wordMetaJson: z.string().optional(),
    practiceUnitsJson: z.string().optional(),
  });

const chapterOptions = computed(() => chapters.value.map((c) => ({ label: c.title, value: c.id })));

const workspaceItems = computed(() => {
  const drafts = [...draftSentences.value].sort((a, b) => a.order - b.order);
  const saved = [...savedSentences.value].sort((a, b) => a.order - b.order);
  return [...drafts, ...saved];
});

const draggableItems = computed<WorkspaceSentence[]>({
  get: () => workspaceItems.value,
  set: (items) => {
    if (!items.length) return;
    syncEditorToActiveItem();
    void applyReorderedItems(items.map((item) => ({ ...item })));
  },
});

const activeItem = computed(() => workspaceItems.value.find((item) => item.key === activeKey.value) || null);
const hasUnsavedDrafts = computed(() => draftSentences.value.length > 0);
const batchSentenceLines = computed(() =>
  batchInput.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean),
);
const canGenerateDrafts = computed(() => batchSentenceLines.value.length > 0 && !!selectedChapterId.value);
const canRunBatchSplit = computed(
  () => batchSentenceLines.value.length > 0 && !!selectedChapterId.value && !batchSplitting.value,
);
const draftCount = computed(() => draftSentences.value.length);
const savedCount = computed(() => savedSentences.value.length);
const activeChapterTitle = computed(
  () => chapters.value.find((chapter) => chapter.id === selectedChapterId.value)?.title || '未选择章节',
);

function createEmptyEditorValues(): EditorValues {
  return {
    englishText: '',
    chineseText: '',
    audioUrl: '',
    wordMetaJson: '',
    practiceUnitsJson: '',
    order: nextSentenceOrder(),
    chapterId: selectedChapterId.value,
  };
}

function createDraftKey() {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createEditorEntryKey(prefix: 'word' | 'unit') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function resolveApiError(error: unknown) {
  if (error instanceof AxiosError) {
    const responseMessage = (error.response?.data as { message?: string } | undefined)?.message;
    return responseMessage || error.message || '操作失败';
  }
  if (error instanceof Error) return error.message;
  return '操作失败';
}

function stringifyWordMeta(wordMeta?: SentenceWordMeta[] | null) {
  if (!wordMeta || wordMeta.length === 0) return '';
  return JSON.stringify(wordMeta, null, 2);
}

function stringifyPracticeUnits(practiceUnits?: PracticeUnit[] | null) {
  if (!practiceUnits || practiceUnits.length === 0) return '';
  return JSON.stringify(practiceUnits, null, 2);
}

function parseWordMetaJson(raw: string | undefined) {
  const source = (raw || '').trim();
  if (!source) return undefined;
  try {
    const parsed = JSON.parse(source);
    if (!Array.isArray(parsed)) {
      ElMessage.error('逐词信息格式不正确：必须是数组');
      return null;
    }

    const normalized = parsed.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new Error(`第${index + 1}项不是对象`);
      }
      const word = String((item as Record<string, unknown>).word || '').trim();
      if (!word) {
        throw new Error(`第${index + 1}项缺少word`);
      }
      return {
        word,
        usPhonetic: String((item as Record<string, unknown>).usPhonetic || '').trim() || undefined,
        ukPhonetic: String((item as Record<string, unknown>).ukPhonetic || '').trim() || undefined,
        pos: normalizePos((item as Record<string, unknown>).pos),
        tag: normalizeTag((item as Record<string, unknown>).tag),
        entType: normalizeEntType(String((item as Record<string, unknown>).entType || '')) || undefined,
        meaning: String((item as Record<string, unknown>).meaning || '').trim() || undefined,
      };
    });
    return normalized as SentenceWordMeta[];
  } catch (error) {
    const message = error instanceof Error ? error.message : 'JSON解析失败';
    ElMessage.error(`逐词信息格式错误：${message}`);
    return null;
  }
}

function parsePracticeUnitsJson(raw: string | undefined) {
  const source = (raw || '').trim();
  if (!source) return undefined;
  try {
    const parsed = JSON.parse(source);
    if (!Array.isArray(parsed)) {
      ElMessage.error('练习单元格式不正确：必须是数组');
      return null;
    }

    const normalized = parsed.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new Error(`第${index + 1}项不是对象`);
      }
      const row = item as Record<string, unknown>;
      const type = String(row.type || '').trim();
      const text = String(row.text || '').trim();
      const answerText = String(row.answerText || '').trim();
      if (!['sentence', 'chunk', 'combo_chunk', 'phrase_word'].includes(type)) {
        throw new Error(`第${index + 1}项type不合法`);
      }
      if (!text || !answerText) {
        throw new Error(`第${index + 1}项缺少text或answerText`);
      }
      return {
        type: type as PracticeUnit['type'],
        text,
        answerText,
        order: Number.isInteger(row.order) ? Number(row.order) : index,
        meta: row.meta && typeof row.meta === 'object' ? (row.meta as Record<string, unknown>) : undefined,
      } satisfies PracticeUnit;
    });
    return normalized;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'JSON解析失败';
    ElMessage.error(`练习单元格式错误：${message}`);
    return null;
  }
}

function buildLearningUnitsFromPracticeUnits(practiceUnits?: PracticeUnit[] | null) {
  if (!practiceUnits || !practiceUnits.length) return undefined;
  const sorted = [...practiceUnits].sort((a, b) => a.order - b.order);
  const normalized: LearningUnit[] = [];

  for (const [index, item] of sorted.entries()) {
    const text = item.text.trim();
    if (!text) continue;

    const stage = (() => {
      if (item.type === 'sentence') return 'sentence';
      if (item.type === 'chunk' || item.type === 'combo_chunk') return 'phrase';
      const compact = text.replace(/[.,!?;:'"()\-]/g, ' ').trim();
      return compact && compact.split(/\s+/).length === 1 ? 'word' : 'phrase';
    })();

    const meta = (item.meta || {}) as Record<string, unknown>;
    const chineseText =
      (typeof meta.meaning === 'string' ? meta.meaning : '') ||
      (typeof meta.chineseText === 'string' ? meta.chineseText : '') ||
      undefined;

    normalized.push({
      id: `u${index + 1}`,
      stage,
      text,
      chineseText,
      usPhonetic: typeof meta.usPhonetic === 'string' ? meta.usPhonetic : undefined,
      ukPhonetic: typeof meta.ukPhonetic === 'string' ? meta.ukPhonetic : undefined,
      order: index + 1,
      source: typeof meta.source === 'string' ? meta.source : undefined,
      role: typeof meta.role === 'string' ? meta.role : undefined,
    });
  }

  return normalized.length ? normalized : undefined;
}

function toAiRequestWordMeta(wordMeta?: SentenceWordMeta[] | null) {
  if (!wordMeta?.length) return undefined;
  return wordMeta.map((item) => ({
    word: item.word,
    meaning: item.meaning || undefined,
    pos: item.pos || undefined,
    tag: item.tag || undefined,
    entType: item.entType || undefined,
    usPhonetic: item.usPhonetic || undefined,
    ukPhonetic: item.ukPhonetic || undefined,
  }));
}

function toAiRequestLearningUnits(learningUnits?: LearningUnit[] | null) {
  if (!learningUnits?.length) return undefined;
  return learningUnits.map((unit) => ({
    id: unit.id,
    stage: unit.stage,
    text: unit.text,
    chineseText: unit.chineseText || undefined,
    usPhonetic: unit.usPhonetic || undefined,
    ukPhonetic: unit.ukPhonetic || undefined,
    order: unit.order,
    source: unit.source || undefined,
    role: unit.role || undefined,
  }));
}

function toPracticeUnitsJsonFromLearningUnits(learningUnits?: LearningUnit[] | null) {
  return JSON.stringify(
    (learningUnits || []).map((unit) => ({
      type: unit.stage === 'sentence' ? 'sentence' : unit.stage === 'phrase' ? 'chunk' : 'phrase_word',
      text: unit.text,
      answerText: unit.text,
      order: unit.order,
      meta: {
        meaning: unit.chineseText,
        usPhonetic: unit.usPhonetic,
        ukPhonetic: unit.ukPhonetic,
        source: unit.source,
        role: unit.role,
      },
    })),
    null,
    2,
  );
}

function applyAiPayloadToItem(item: WorkspaceSentence, result: AiWordMetaResultPayload) {
  item.chineseText = result.chineseText || '';
  item.wordMetaJson = JSON.stringify(result.wordMeta || [], null, 2);
  item.practiceUnitsJson = toPracticeUnitsJsonFromLearningUnits(result.learningUnits || []);
}

function deserializeWordMeta(raw: string | undefined) {
  const parsed = parseWordMetaJson(raw);
  if (!parsed) return [];
  return parsed.map((item) => ({
    key: createEditorEntryKey('word'),
    expanded: true,
    word: item.word || '',
    usPhonetic: item.usPhonetic || '',
    ukPhonetic: item.ukPhonetic || '',
    pos: normalizePos(item.pos),
    tag: normalizeTag(item.tag),
    entType: normalizeEntType(item.entType),
    meaning: item.meaning || '',
  }));
}

function normalizePos(value: unknown) {
  const code = String(value || '')
    .trim()
    .toUpperCase();
  return POS_OPTIONS.some((item) => item.value === code) ? code : '';
}

function normalizeTag(value: unknown) {
  const code = String(value || '')
    .trim()
    .toUpperCase();
  return TAG_OPTIONS.some((item) => item.value === code) ? code : '';
}

function normalizeEntType(value: string | null | undefined): EditableWordMeta['entType'] {
  const code = String(value || '')
    .trim()
    .toUpperCase();
  return ENT_TYPE_OPTIONS.some((item) => item.value === code)
    ? (code as EditableWordMeta['entType'])
    : '';
}

function deserializePracticeUnits(raw: string | undefined) {
  const parsed = parsePracticeUnitsJson(raw);
  if (!parsed) return [];
  return parsed.map((item) => ({
    key: createEditorEntryKey('unit'),
    expanded: true,
    type: item.type,
    text: item.text || '',
    answerText: item.answerText || '',
    meaning:
      typeof item.meta?.meaning === 'string'
        ? item.meta.meaning
        : typeof item.meta?.chineseText === 'string'
          ? item.meta.chineseText
          : '',
  }));
}

function serializeWordMetaEntries() {
  const normalized = wordMetaEntries.value
    .map((item) => ({
      word: item.word.trim(),
      usPhonetic: item.usPhonetic.trim() || undefined,
      ukPhonetic: item.ukPhonetic.trim() || undefined,
      pos: normalizePos(item.pos) || undefined,
      tag: normalizeTag(item.tag) || undefined,
      entType: item.entType || undefined,
      meaning: item.meaning.trim() || undefined,
    }))
    .filter((item) => item.word);
  return normalized.length ? JSON.stringify(normalized, null, 2) : '';
}

function serializePracticeUnitEntries() {
  const normalized = practiceUnitEntries.value
    .map((item, index) => ({
      type: item.type,
      text: item.text.trim(),
      answerText: item.answerText.trim(),
      order: index,
      meta: item.meaning.trim() ? { meaning: item.meaning.trim() } : undefined,
    }))
    .filter((item) => item.text && item.answerText);
  return normalized.length ? JSON.stringify(normalized, null, 2) : '';
}

function loadStructuredEditors(item: WorkspaceSentence | null) {
  wordMetaEntries.value = deserializeWordMeta(item?.wordMetaJson);
  practiceUnitEntries.value = deserializePracticeUnits(item?.practiceUnitsJson);
}

function syncStructuredEditorsToItem(item: WorkspaceSentence) {
  item.wordMetaJson = serializeWordMetaEntries();
  item.practiceUnitsJson = serializePracticeUnitEntries();

  if (editorFormRef.value) {
    editorFormRef.value.setFieldValue('wordMetaJson', item.wordMetaJson);
    editorFormRef.value.setFieldValue('practiceUnitsJson', item.practiceUnitsJson);
  }
}

function addWordMetaEntry() {
  wordMetaEntries.value.push({
    key: createEditorEntryKey('word'),
    expanded: true,
    word: '',
    usPhonetic: '',
    ukPhonetic: '',
    pos: '',
    tag: '',
    entType: '',
    meaning: '',
  });
}

function removeWordMetaEntry(key: string) {
  wordMetaEntries.value = wordMetaEntries.value.filter((item) => item.key !== key);
}

function addPracticeUnitEntry() {
  practiceUnitEntries.value.push({
    key: createEditorEntryKey('unit'),
    expanded: true,
    type: 'chunk',
    text: '',
    answerText: '',
    meaning: '',
  });
}

function removePracticeUnitEntry(key: string) {
  practiceUnitEntries.value = practiceUnitEntries.value.filter((item) => item.key !== key);
}

function toggleWordMetaSection() {
  wordMetaSectionExpanded.value = !wordMetaSectionExpanded.value;
}

function togglePracticeUnitSection() {
  practiceUnitSectionExpanded.value = !practiceUnitSectionExpanded.value;
}

function toggleWordMetaEntry(key: string) {
  const target = wordMetaEntries.value.find((item) => item.key === key);
  if (target) target.expanded = !target.expanded;
}

function togglePracticeUnitEntry(key: string) {
  const target = practiceUnitEntries.value.find((item) => item.key === key);
  if (target) target.expanded = !target.expanded;
}

function getWordMetaSummary(item: EditableWordMeta) {
  return item.word.trim() || item.meaning.trim() || '未命名单词';
}

function getPracticeUnitTypeLabel(type: PracticeUnit['type']) {
  if (type === 'sentence') return '整句';
  if (type === 'chunk') return '语块';
  if (type === 'combo_chunk') return '组合语块';
  return '短语/单词';
}

function getPracticeUnitSummary(item: EditablePracticeUnit) {
  const text = item.text.trim() || item.answerText.trim();
  if (!text) return `${getPracticeUnitTypeLabel(item.type)} · 未命名单元`;
  return `${getPracticeUnitTypeLabel(item.type)} · ${text}`;
}

function toWorkspaceSentence(sentence: Sentence): WorkspaceSentence {
  return {
    key: `saved-${sentence.id}`,
    id: sentence.id,
    persisted: true,
    englishText: sentence.englishText,
    chineseText: sentence.chineseText || '',
    audioUrl: sentence.audioUrl || '',
    wordMetaJson: stringifyWordMeta(sentence.wordMeta),
    practiceUnitsJson: stringifyPracticeUnits(sentence.practiceUnits),
    order: sentence.order,
    chapterId: sentence.chapterId,
    status: 'saved',
  };
}

function getEditorValuesFromItem(item: WorkspaceSentence | null): EditorValues {
  if (!item) return createEmptyEditorValues();
  return {
    englishText: item.englishText,
    chineseText: item.chineseText,
    audioUrl: item.audioUrl,
    wordMetaJson: item.wordMetaJson,
    practiceUnitsJson: item.practiceUnitsJson,
    order: item.order,
    chapterId: item.chapterId,
  };
}

function applyEditorValuesToItem(item: WorkspaceSentence, values: EditorValues) {
  item.englishText = values.englishText.trim();
  item.chineseText = values.chineseText;
  item.audioUrl = values.audioUrl;
  item.wordMetaJson = values.wordMetaJson;
  item.practiceUnitsJson = values.practiceUnitsJson;
  item.order = values.order;
  item.chapterId = values.chapterId;
}

function readEditorValues(): EditorValues | null {
  if (!editorFormRef.value) return null;
  const values = editorFormRef.value.values;
  return {
    englishText: String(values.englishText || ''),
    chineseText: String(values.chineseText || ''),
    audioUrl: String(values.audioUrl || ''),
    wordMetaJson: String(values.wordMetaJson || ''),
    practiceUnitsJson: String(values.practiceUnitsJson || ''),
    order: Number(values.order ?? nextSentenceOrder()),
    chapterId: values.chapterId !== undefined && values.chapterId !== null ? Number(values.chapterId) : undefined,
  };
}

function syncEditorToActiveItem() {
  if (!activeItem.value) return;
  const values = readEditorValues();
  if (!values) return;
  applyEditorValuesToItem(activeItem.value, values);
  syncStructuredEditorsToItem(activeItem.value);
}

function setActiveItem(key: string | null) {
  syncEditorToActiveItem();
  activeKey.value = key;
  editorInitialValues.value = getEditorValuesFromItem(
    key ? workspaceItems.value.find((item) => item.key === key) || null : null,
  );
}

function nextSentenceOrder() {
  const allOrders = workspaceItems.value.map((item) => item.order);
  return allOrders.length ? Math.max(...allOrders) + 1 : 1;
}

function isActive(item: WorkspaceSentence) {
  return activeKey.value === item.key;
}

function hasDirtyDraftsPromptMessage() {
  return '当前有未保存草稿，切换后将丢失这些内容，是否继续？';
}

function normalizePracticeText(value: string) {
  return value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function parseSplitLineToPracticeUnits(englishText: string, splitLine: string): PracticeUnit[] {
  const pieces = splitLine
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!pieces.length) return [];

  const sentenceCanonical = normalizePracticeText(englishText);
  return pieces.map((piece, index) => {
    const pieceCanonical = normalizePracticeText(piece);
    const isSentence = pieceCanonical && pieceCanonical === sentenceCanonical;
    const type: PracticeUnit['type'] = isSentence
      ? 'sentence'
      : piece.split(/\s+/).filter(Boolean).length > 1
        ? 'chunk'
        : 'phrase_word';
    return {
      type,
      text: piece,
      answerText: piece,
      order: index,
      meta: undefined,
    } satisfies PracticeUnit;
  });
}

function buildSplitPreviewFromLearningUnits(learningUnits: Array<{ text: string; order: number }>) {
  const parts = [...learningUnits]
    .sort((a, b) => a.order - b.order)
    .map((unit) => String(unit.text || '').trim())
    .filter(Boolean);
  return parts.join(' | ');
}

function openBatchDialog() {
  if (!selectedChapterId.value) {
    ElMessage.warning('请先选择章节');
    return;
  }
  batchDialogVisible.value = true;
}

async function runAiSplitForBatch() {
  if (!selectedChapterId.value) {
    ElMessage.warning('请先选择章节');
    return;
  }
  const lines = [...batchSentenceLines.value];
  if (!lines.length) {
    ElMessage.warning('请先输入英文句子，每行一条');
    return;
  }

  batchSplitting.value = true;
  const splitLines: string[] = [];
  const failedIndexes: number[] = [];
  try {
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      try {
        const result = await aiApi.generateWordMeta(line);
        const preview = buildSplitPreviewFromLearningUnits(result.learningUnits || []);
        splitLines.push(preview || line);
      } catch {
        splitLines.push('');
        failedIndexes.push(index + 1);
      }
    }
    batchSplitInput.value = splitLines.join('\n');
    if (!failedIndexes.length) {
      ElMessage.success(`AI拆分完成，共 ${lines.length} 条`);
      return;
    }
    ElMessage.warning(`AI拆分完成，失败 ${failedIndexes.length} 条（第 ${failedIndexes.join('、')} 行）`);
  } finally {
    batchSplitting.value = false;
  }
}

async function loadChapters() {
  chapters.value = await chapterApi.list();
  if (!selectedChapterId.value && chapters.value.length) {
    selectedChapterId.value = chapters.value[0].id;
    chapterSelection.value = chapters.value[0].id;
  }
  if (!chapterSelection.value && selectedChapterId.value) {
    chapterSelection.value = selectedChapterId.value;
  }
}

async function loadSentences(preferredActiveKey?: string | null) {
  loading.value = true;
  try {
    const list = await sentenceApi.list(selectedChapterId.value);
    savedSentences.value = list.map(toWorkspaceSentence);

    const fallbackKey =
      preferredActiveKey && workspaceItems.value.some((item) => item.key === preferredActiveKey)
        ? preferredActiveKey
        : workspaceItems.value[0]?.key || null;

    activeKey.value = fallbackKey;
    editorInitialValues.value = getEditorValuesFromItem(
      fallbackKey ? workspaceItems.value.find((item) => item.key === fallbackKey) || null : null,
    );
  } catch (error) {
    ElMessage.error(resolveApiError(error));
    savedSentences.value = [];
  } finally {
    loading.value = false;
  }
}

async function handleChapterChange(value: number) {
  if (value === selectedChapterId.value) return;

  if (hasUnsavedDrafts.value) {
    try {
      await ElMessageBox.confirm(hasDirtyDraftsPromptMessage(), '切换章节', {
        type: 'warning',
        confirmButtonText: '放弃草稿并切换',
        cancelButtonText: '继续当前编辑',
      });
    } catch {
      chapterSelection.value = selectedChapterId.value;
      return;
    }
  }

  draftSentences.value = [];
  batchInput.value = '';
  batchSplitInput.value = '';
  selectedChapterId.value = value;
  chapterSelection.value = value;
  activeKey.value = null;
  editorInitialValues.value = createEmptyEditorValues();
  await loadSentences();
}

function buildDraftsFromBatch(lines: string[], splitLines: string[]) {
  const startOrder = nextSentenceOrder();
  return lines.map((line, index) => ({
    key: createDraftKey(),
    persisted: false,
    englishText: line,
    chineseText: '',
    audioUrl: '',
    wordMetaJson: '',
    practiceUnitsJson: (() => {
      const parsed = parseSplitLineToPracticeUnits(line, splitLines[index] || '');
      return parsed.length ? JSON.stringify(parsed, null, 2) : '';
    })(),
    order: startOrder + index,
    chapterId: selectedChapterId.value,
    status: 'draft' as WorkspaceStatus,
  }));
}

async function generateDraftsFromBatch() {
  if (!selectedChapterId.value) {
    ElMessage.warning('请先选择章节');
    return;
  }

  const lines = [...batchSentenceLines.value];

  if (!lines.length) {
    ElMessage.warning('请先输入英文句子，每行一条');
    return;
  }

  const splitLines = batchSplitInput.value
    .split(/\r?\n/)
    .map((line) => line.trim());
  const drafts = buildDraftsFromBatch(lines, splitLines);
  draftSentences.value = [...drafts, ...draftSentences.value];
  batchInput.value = '';
  batchSplitInput.value = '';
  batchDialogVisible.value = false;
  setActiveItem(drafts[0].key);
  ElMessage.success(`已生成 ${drafts.length} 条草稿，可在左侧继续编辑或手动批量AI补全`);
}

async function runAiForItem(item: WorkspaceSentence, notify = true) {
  if (!item.englishText.trim()) return;
  item.status = 'generating';
  try {
    const result = await aiApi.generateWordMeta(item.englishText.trim());
    item.chineseText = result.chineseText || '';
    item.wordMetaJson = JSON.stringify(result.wordMeta || [], null, 2);
    item.practiceUnitsJson = JSON.stringify(
      (result.learningUnits || [])
        .filter((unit) => unit.stage === 'word' || unit.stage === 'phrase' || unit.stage === 'sentence')
        .map((unit) => ({
          type: unit.stage === 'sentence' ? 'sentence' : unit.stage === 'phrase' ? 'chunk' : 'phrase_word',
          text: unit.text,
          answerText: unit.text,
          order: unit.order,
          meta: {
            meaning: unit.chineseText,
            usPhonetic: unit.usPhonetic,
            ukPhonetic: unit.ukPhonetic,
            source: unit.source,
            role: unit.role,
          },
        })),
      null,
      2,
    );
    item.status = item.persisted ? 'saved' : 'draft';

    if (isActive(item) && editorFormRef.value) {
      editorFormRef.value.setFieldValue('chineseText', item.chineseText);
      editorFormRef.value.setFieldValue('wordMetaJson', item.wordMetaJson);
      editorFormRef.value.setFieldValue('practiceUnitsJson', item.practiceUnitsJson);
      loadStructuredEditors(item);
    }

    if (notify) {
      ElMessage.success('AI生成完成，请确认后保存');
    }
  } catch (error) {
    item.status = item.persisted ? 'saved' : 'ai_failed';
    if (notify) {
      ElMessage.error(resolveApiError(error));
    }
  }
}

async function generateAiForCurrent() {
  if (!activeItem.value || currentGenerating.value) return;
  syncEditorToActiveItem();
  if (!activeItem.value.englishText.trim()) {
    ElMessage.warning('请先输入英文句子');
    return;
  }
  currentGenerating.value = true;
  try {
    await runAiForItem(activeItem.value, true);
  } finally {
    currentGenerating.value = false;
  }
}

async function generateAiForDrafts(keys?: string[]) {
  if (batchGenerating.value) return;
  syncEditorToActiveItem();
  const targets = draftSentences.value.filter((item) => (keys ? keys.includes(item.key) : true));
  if (!targets.length) {
    ElMessage.info('当前没有可生成的草稿');
    return;
  }

  batchGenerating.value = true;
  try {
    const requestItems: Parameters<typeof aiApi.generateWordMetaBatch>[0] = [];
    const precheckFailedKeys = new Set<string>();

    for (const item of targets) {
      const englishText = item.englishText.trim();
      if (!englishText) {
        item.status = 'ai_failed';
        precheckFailedKeys.add(item.key);
        continue;
      }

      const wordMeta = parseWordMetaJson(item.wordMetaJson);
      if (wordMeta === null) {
        item.status = 'ai_failed';
        precheckFailedKeys.add(item.key);
        continue;
      }

      const practiceUnits = parsePracticeUnitsJson(item.practiceUnitsJson);
      if (practiceUnits === null) {
        item.status = 'ai_failed';
        precheckFailedKeys.add(item.key);
        continue;
      }

      const learningUnits = buildLearningUnitsFromPracticeUnits(practiceUnits);
      requestItems.push({
        key: item.key,
        englishText,
        chineseText: item.chineseText.trim() || undefined,
        wordMeta: toAiRequestWordMeta(wordMeta),
        learningUnits: toAiRequestLearningUnits(learningUnits),
      });
      item.status = 'generating';
    }

    if (!requestItems.length) {
      ElMessage.warning('没有可补全的数据，请先修复 JSON 格式或补充英文句子');
      return;
    }

    const response = await aiApi.generateWordMetaBatch(requestItems);
    const responseByKey = new Map(response.items.map((item) => [item.key, item]));
    let successCount = 0;
    let failedCount = precheckFailedKeys.size;

    for (const item of targets) {
      if (precheckFailedKeys.has(item.key)) continue;

      const row = responseByKey.get(item.key);
      if (!row?.success || !row.data) {
        item.status = 'ai_failed';
        failedCount += 1;
        continue;
      }

      applyAiPayloadToItem(item, row.data as AiWordMetaResultPayload);
      item.status = item.persisted ? 'saved' : 'draft';
      successCount += 1;

      if (isActive(item) && editorFormRef.value) {
        editorFormRef.value.setFieldValue('chineseText', item.chineseText);
        editorFormRef.value.setFieldValue('wordMetaJson', item.wordMetaJson);
        editorFormRef.value.setFieldValue('practiceUnitsJson', item.practiceUnitsJson);
        loadStructuredEditors(item);
      }
    }

    if (failedCount > 0) {
      ElMessage.warning(`批量 AI 完成，成功 ${successCount} 条，失败 ${failedCount} 条`);
      return;
    }
    ElMessage.success(`批量 AI 生成完成，共 ${successCount} 条`);
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  } finally {
    batchGenerating.value = false;
  }
}

function persistWorkspaceOrder(items: WorkspaceSentence[]) {
  draftSentences.value = items
    .filter((item) => !item.persisted)
    .map((item) => ({ ...item }));
  savedSentences.value = items
    .filter((item) => item.persisted)
    .map((item) => ({ ...item }));
}

async function applyReorderedItems(nextItems: WorkspaceSentence[]) {
  const previousSaved = new Map(savedSentences.value.map((item) => [item.key, item.order]));
  nextItems.forEach((item, index) => {
    item.order = index + 1;
  });
  persistWorkspaceOrder(nextItems);

  const changedSaved = nextItems.filter(
    (item) => item.persisted && item.id && previousSaved.get(item.key) !== item.order,
  );

  if (!changedSaved.length) return;

  reordering.value = true;
  try {
    await Promise.all(
      changedSaved.map((item) =>
        sentenceApi.update(item.id as number, {
          order: item.order,
        }),
      ),
    );
    ElMessage.success('句子排序已更新');
  } catch (error) {
    ElMessage.error(`排序保存失败：${resolveApiError(error)}`);
    await loadSentences(activeKey.value);
  } finally {
    reordering.value = false;
  }
}

function validateDraftPayload(item: WorkspaceSentence) {
  const wordMeta = parseWordMetaJson(item.wordMetaJson);
  if (wordMeta === null) return null;

  const payload = {
    englishText: item.englishText.trim(),
    chineseText: item.chineseText || undefined,
    audioUrl: item.audioUrl || undefined,
    wordMeta,
    order: item.order,
    chapterId: item.chapterId,
  };

  const parsed = createSentenceSchema.safeParse(payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    ElMessage.error(issue?.message || '句子数据不完整，无法保存');
    return null;
  }

  return payload;
}

async function saveCurrent() {
  if (!editorFormRef.value || !activeItem.value || savingCurrent.value) return;
  savingCurrent.value = true;
  try {
    const values = await editorFormRef.value.submit<EditorValues>();
    applyEditorValuesToItem(activeItem.value, values);
    syncStructuredEditorsToItem(activeItem.value);

    const payload = validateDraftPayload(activeItem.value);
    if (!payload) return;

    if (activeItem.value.persisted && activeItem.value.id) {
      activeItem.value.status = 'saving';
      await sentenceApi.update(activeItem.value.id, payload);
      activeItem.value.status = 'saved';
      ElMessage.success('句子更新成功');
      await loadSentences(activeItem.value.key);
      return;
    }

    activeItem.value.status = 'saving';
    const created = (await sentenceApi.create(payload)) as Sentence;
    draftSentences.value = draftSentences.value.filter((item) => item.key !== activeItem.value?.key);
    ElMessage.success('句子创建成功');
    await loadSentences(`saved-${created.id}`);
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    ElMessage.error(resolveApiError(error));
  } finally {
    savingCurrent.value = false;
  }
}

async function saveAllDrafts() {
  if (savingAll.value) return;
  syncEditorToActiveItem();

  const drafts = [...draftSentences.value];
  if (!drafts.length) {
    ElMessage.info('当前没有未保存草稿');
    return;
  }

  savingAll.value = true;
  let successCount = 0;
  const failedKeys = new Set<string>();

  for (const item of drafts) {
    const payload = validateDraftPayload(item);
    if (!payload) {
      failedKeys.add(item.key);
      if (!activeKey.value || !failedKeys.size) setActiveItem(item.key);
      continue;
    }

    try {
      item.status = 'saving';
      await sentenceApi.create(payload);
      successCount += 1;
    } catch (error) {
      item.status = 'draft';
      failedKeys.add(item.key);
      ElMessage.error(`${item.englishText.slice(0, 24)} 保存失败：${resolveApiError(error)}`);
    }
  }

  savingAll.value = false;

  if (successCount > 0) {
    draftSentences.value = draftSentences.value.filter((item) => failedKeys.has(item.key));
    await loadSentences(activeKey.value);
  }

  if (failedKeys.size > 0) {
    const failedDraft = draftSentences.value.find((item) => failedKeys.has(item.key));
    if (failedDraft) setActiveItem(failedDraft.key);
    ElMessage.warning(`批量保存完成，成功 ${successCount} 条，失败 ${failedKeys.size} 条`);
    return;
  }

  ElMessage.success(`已保存 ${successCount} 条句子`);
}

async function removeCurrent() {
  if (!activeItem.value) return;

  if (!activeItem.value.persisted) {
    draftSentences.value = draftSentences.value.filter((item) => item.key !== activeItem.value?.key);
    const nextKey = workspaceItems.value[0]?.key || null;
    setActiveItem(nextKey);
    ElMessage.success('草稿已移除');
    return;
  }

  if (!activeItem.value.id) return;
  try {
    const removingId = activeItem.value.id;
    const removingKey = activeItem.value.key;
    await ElMessageBox.confirm('确认删除该句子吗？', '删除确认', { type: 'warning' });
    await sentenceApi.remove(removingId);
    savedSentences.value = savedSentences.value.filter((sentence) => sentence.id !== removingId);
    if (activeKey.value === removingKey) {
      setActiveItem(workspaceItems.value[0]?.key || null);
    }
    ElMessage.success('句子删除成功');
    await loadSentences(activeKey.value);
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

async function quickRemove(item: WorkspaceSentence) {
  if (!item.persisted) {
    draftSentences.value = draftSentences.value.filter((draft) => draft.key !== item.key);
    if (activeKey.value === item.key) {
      setActiveItem(workspaceItems.value[0]?.key || null);
    }
    ElMessage.success('草稿已移除');
    return;
  }

  if (!item.id) return;
  try {
    const removingId = item.id;
    const removingKey = item.key;
    await ElMessageBox.confirm('确认删除该句子吗？', '删除确认', { type: 'warning' });
    await sentenceApi.remove(removingId);
    savedSentences.value = savedSentences.value.filter((sentence) => sentence.id !== removingId);
    if (activeKey.value === removingKey) {
      setActiveItem(workspaceItems.value[0]?.key || null);
    }
    ElMessage.success('句子删除成功');
    await loadSentences(activeKey.value);
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (!hasUnsavedDrafts.value) return;
  event.preventDefault();
  event.returnValue = '';
}

onBeforeRouteLeave(async () => {
  if (!hasUnsavedDrafts.value) return true;
  try {
    await ElMessageBox.confirm(hasDirtyDraftsPromptMessage(), '离开页面', {
      type: 'warning',
      confirmButtonText: '放弃草稿并离开',
      cancelButtonText: '继续编辑',
    });
    return true;
  } catch {
    return false;
  }
});

onMounted(async () => {
  window.addEventListener('beforeunload', handleBeforeUnload);
  try {
    await loadChapters();
    await loadSentences();
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload);
});

watch(
  () => activeItem.value?.key ?? null,
  () => {
    loadStructuredEditors(activeItem.value);
  },
  { immediate: true },
);
</script>

<template>
  <section class="table-page sentence-workspace-page">
    <header class="table-header">
      <div class="table-actions">
        <el-select
          v-model="chapterSelection"
          placeholder="按章节筛选"
          style="width: 260px"
          @change="handleChapterChange"
        >
          <el-option v-for="chapter in chapters" :key="chapter.id" :value="chapter.id" :label="chapter.title" />
        </el-select>
        <el-button type="primary" @click="openBatchDialog">批量录入</el-button>
      </div>
    </header>

    <div class="sentence-workspace">
      <aside class="sentence-list-panel">
        <div class="panel-heading">
          <div>
            <h3>{{ activeChapterTitle }}</h3>
            <p>已保存 {{ savedCount }} 条，草稿 {{ draftCount }} 条</p>
          </div>
          <el-button
            type="primary"
            plain
            :disabled="!draftCount || batchGenerating"
            :loading="batchGenerating"
            @click="generateAiForDrafts()"
          >
            批量AI补全
          </el-button>
        </div>

        <div v-if="loading" class="panel-state">
          <el-skeleton animated :rows="8" />
        </div>
        <el-empty
          v-else-if="!workspaceItems.length"
          description="当前章节还没有句子，先在右侧批量输入"
          class="panel-empty"
        />
        <VueDraggable
          v-else
          v-model="draggableItems"
          class="sentence-list"
          item-key="key"
          handle=".drag-handle"
          ghost-class="sentence-list-item--ghost"
          chosen-class="sentence-list-item--chosen"
          drag-class="sentence-list-item--drag"
          :animation="180"
          :disabled="reordering"
        >
          <button
            v-for="item in workspaceItems"
            :key="item.key"
            type="button"
            class="sentence-list-item"
            :class="{
              active: isActive(item),
              draft: !item.persisted,
              failed: item.status === 'ai_failed',
            }"
            @click="setActiveItem(item.key)"
          >
            <div class="sentence-list-item__top">
              <div class="sentence-list-item__meta">
                <button type="button" class="drag-handle" @click.stop>
                  <el-icon><Rank /></el-icon>
                </button>
                <span class="sentence-order">#{{ item.order }}</span>
              </div>
              <button type="button" class="quick-remove" @click.stop="quickRemove(item)">
                <el-icon><Delete /></el-icon>
              </button>
            </div>
            <div class="sentence-list-item__top sentence-list-item__top--content">
              <span class="sentence-status" :class="item.status">
                {{
                  item.status === 'saved'
                    ? '已保存'
                    : item.status === 'ai_failed'
                      ? 'AI失败'
                      : item.status === 'generating'
                        ? 'AI处理中'
                        : item.status === 'saving'
                          ? '保存中'
                          : '未保存'
                }}
              </span>
            </div>
            <p class="sentence-list-item__title">
              {{ item.englishText || '未填写英文句子' }}
            </p>
          </button>
        </VueDraggable>
      </aside>

      <div class="sentence-editor-panel">
        <section class="editor-card editor-card--form">
          <div class="editor-card__header">
            <div>
              <h3>句子详情</h3>
              <p v-if="activeItem">
                {{ activeItem.persisted ? '正在编辑已保存句子' : '正在编辑未保存草稿' }}
              </p>
              <p v-else>先从左侧选择一句，或在上方生成草稿。</p>
            </div>
            <div class="editor-actions">
              <el-button :disabled="!activeItem || currentGenerating" :loading="currentGenerating" @click="generateAiForCurrent">
                AI生成当前句子
              </el-button>
              <el-button :disabled="!activeItem" @click="removeCurrent">
                {{ activeItem?.persisted ? '删除句子' : '移除草稿' }}
              </el-button>
            </div>
          </div>

          <el-empty v-if="!activeItem" description="请选择一句句子开始编辑" />

          <template v-else>
            <VForm
              :key="activeItem.key"
              ref="editorFormRef"
              :schema="sentenceEditorSchema"
              :initial-values="editorInitialValues"
            >
              <VInput name="englishText" label="英文句子" type="textarea" placeholder="请输入英文句子" :rows="3" required />
              <VInput name="chineseText" label="中文释义" placeholder="请输入中文释义" />
              <VInput name="audioUrl" label="音频链接" placeholder="https://..." />
              <section class="structured-editor-section">
                <div class="structured-editor-section__header">
                  <div>
                    <h4>逐词信息</h4>
                    <p>按卡片编辑单词、音标、词性和词义。</p>
                  </div>
                  <div class="structured-editor-section__actions">
                    <button type="button" class="structured-editor-section__toggle" @click="toggleWordMetaSection">
                      <el-icon>
                        <component :is="wordMetaSectionExpanded ? ArrowDown : ArrowRight" />
                      </el-icon>
                      <span>{{ wordMetaSectionExpanded ? '收起' : '展开' }}</span>
                    </button>
                    <el-button plain @click="addWordMetaEntry">新增逐词信息</el-button>
                  </div>
                </div>
                <el-empty
                  v-if="wordMetaSectionExpanded && !wordMetaEntries.length"
                  description="当前没有逐词信息"
                  class="structured-editor-empty"
                />
                <VueDraggable
                  v-else-if="wordMetaSectionExpanded"
                  v-model="wordMetaEntries"
                  item-key="key"
                  class="structured-card-list"
                  handle=".structured-card__handle"
                  ghost-class="structured-card--ghost"
                  chosen-class="structured-card--chosen"
                  drag-class="structured-card--drag"
                  :animation="180"
                >
                  <article v-for="item in wordMetaEntries" :key="item.key" class="structured-card">
                    <div class="structured-card__toolbar">
                      <button type="button" class="structured-card__handle">
                        <el-icon><Rank /></el-icon>
                      </button>
                      <button type="button" class="structured-card__summary" @click="toggleWordMetaEntry(item.key)">
                        <span class="structured-card__summary-title">{{ getWordMetaSummary(item) }}</span>
                        <el-icon class="structured-card__summary-icon">
                          <component :is="item.expanded ? ArrowDown : ArrowRight" />
                        </el-icon>
                      </button>
                      <button type="button" class="structured-card__remove" @click="removeWordMetaEntry(item.key)">
                        <el-icon><Delete /></el-icon>
                      </button>
                    </div>
                    <div v-if="item.expanded" class="structured-card__grid">
                      <label class="structured-field">
                        <span class="structured-field__label">单词</span>
                        <el-input v-model="item.word" placeholder="请输入单词" />
                      </label>
                      <label class="structured-field">
                        <span class="structured-field__label">词性</span>
                        <el-select v-model="item.pos" placeholder="请选择词性" filterable clearable>
                          <el-option
                            v-for="option in POS_OPTIONS"
                            :key="option.value"
                            :label="option.label"
                            :value="option.value"
                          />
                        </el-select>
                      </label>
                      <label class="structured-field">
                        <span class="structured-field__label">TAG</span>
                        <el-select v-model="item.tag" placeholder="请选择TAG" filterable clearable>
                          <el-option
                            v-for="option in TAG_OPTIONS"
                            :key="option.value"
                            :label="option.label"
                            :value="option.value"
                          />
                        </el-select>
                      </label>
                      <label class="structured-field">
                        <span class="structured-field__label">实体类型</span>
                        <el-select v-model="item.entType" placeholder="请选择实体类型" filterable clearable>
                          <el-option
                            v-for="option in ENT_TYPE_OPTIONS"
                            :key="option.value"
                            :label="option.label"
                            :value="option.value"
                          />
                        </el-select>
                      </label>
                      <label class="structured-field">
                        <span class="structured-field__label">美式音标</span>
                        <el-input v-model="item.usPhonetic" placeholder="请输入美式音标" />
                      </label>
                      <label class="structured-field">
                        <span class="structured-field__label">英式音标</span>
                        <el-input v-model="item.ukPhonetic" placeholder="请输入英式音标" />
                      </label>
                      <label class="structured-field structured-card__full">
                        <span class="structured-field__label">词义</span>
                        <el-input
                          v-model="item.meaning"
                          type="textarea"
                          :rows="2"
                          placeholder="请输入中文词义"
                        />
                      </label>
                    </div>
                  </article>
                </VueDraggable>
              </section>

              <section class="structured-editor-section">
                <div class="structured-editor-section__header">
                  <div>
                    <h4>练习单元</h4>
                    <p>按卡片编辑类型、展示文本、答案和中文提示。</p>
                  </div>
                  <div class="structured-editor-section__actions">
                    <button type="button" class="structured-editor-section__toggle" @click="togglePracticeUnitSection">
                      <el-icon>
                        <component :is="practiceUnitSectionExpanded ? ArrowDown : ArrowRight" />
                      </el-icon>
                      <span>{{ practiceUnitSectionExpanded ? '收起' : '展开' }}</span>
                    </button>
                    <el-button plain @click="addPracticeUnitEntry">新增练习单元</el-button>
                  </div>
                </div>
                <el-empty
                  v-if="practiceUnitSectionExpanded && !practiceUnitEntries.length"
                  description="当前没有练习单元"
                  class="structured-editor-empty"
                />
                <VueDraggable
                  v-else-if="practiceUnitSectionExpanded"
                  v-model="practiceUnitEntries"
                  item-key="key"
                  class="structured-card-list"
                  handle=".structured-card__handle"
                  ghost-class="structured-card--ghost"
                  chosen-class="structured-card--chosen"
                  drag-class="structured-card--drag"
                  :animation="180"
                >
                  <article v-for="item in practiceUnitEntries" :key="item.key" class="structured-card">
                    <div class="structured-card__toolbar">
                      <button type="button" class="structured-card__handle">
                        <el-icon><Rank /></el-icon>
                      </button>
                      <button type="button" class="structured-card__summary" @click="togglePracticeUnitEntry(item.key)">
                        <span class="structured-card__summary-title">{{ getPracticeUnitSummary(item) }}</span>
                        <el-icon class="structured-card__summary-icon">
                          <component :is="item.expanded ? ArrowDown : ArrowRight" />
                        </el-icon>
                      </button>
                      <button type="button" class="structured-card__remove" @click="removePracticeUnitEntry(item.key)">
                        <el-icon><Delete /></el-icon>
                      </button>
                    </div>
                    <div v-if="item.expanded" class="structured-card__grid">
                      <label class="structured-field">
                        <span class="structured-field__label">类型</span>
                        <el-select v-model="item.type" placeholder="请选择类型">
                          <el-option label="整句" value="sentence" />
                          <el-option label="语块" value="chunk" />
                          <el-option label="组合语块" value="combo_chunk" />
                          <el-option label="短语/单词" value="phrase_word" />
                        </el-select>
                      </label>
                      <label class="structured-field structured-card__full">
                        <span class="structured-field__label">展示文本</span>
                        <el-input v-model="item.text" placeholder="请输入展示文本" />
                      </label>
                      <label class="structured-field structured-card__full">
                        <span class="structured-field__label">标准答案</span>
                        <el-input v-model="item.answerText" placeholder="请输入标准答案" />
                      </label>
                      <label class="structured-field structured-card__full">
                        <span class="structured-field__label">中文提示</span>
                        <el-input
                          v-model="item.meaning"
                          type="textarea"
                          :rows="2"
                          placeholder="请输入中文提示"
                        />
                      </label>
                    </div>
                  </article>
                </VueDraggable>
              </section>

              <div class="inline-fields">
                <VNumber name="order" label="排序" :min="0" />
                <VSelect name="chapterId" label="所属章节" :options="chapterOptions" placeholder="请选择章节" required />
              </div>
            </VForm>

            <div class="editor-footer">
              <el-button type="primary" :loading="savingCurrent" @click="saveCurrent">保存当前句子</el-button>
              <el-button
                type="success"
                plain
                :disabled="!draftCount"
                :loading="savingAll"
                @click="saveAllDrafts"
              >
                全部保存未保存草稿
              </el-button>
            </div>
          </template>
        </section>
      </div>
    </div>

    <el-dialog
      v-model="batchDialogVisible"
      title="批量录入句子"
      width="980px"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
    >
      <div class="batch-dialog-layout">
        <div class="batch-dialog-column">
          <div class="batch-dialog-column__title">英文句子（每行一条）</div>
          <el-input
            v-model="batchInput"
            type="textarea"
            :rows="12"
            resize="vertical"
            placeholder="每行一条英文句子，例如：&#10;Hello, how are you?&#10;Nice to meet you.&#10;What is your name?"
          />
        </div>
        <div class="batch-dialog-middle">
          <el-button type="primary" :loading="batchSplitting" :disabled="!canRunBatchSplit" @click="runAiSplitForBatch">
            AI拆分
          </el-button>
        </div>
        <div class="batch-dialog-column">
          <div class="batch-dialog-column__title">拆分练习单元（每行对应一句，单元用 | 分割）</div>
          <el-input
            v-model="batchSplitInput"
            type="textarea"
            :rows="12"
            resize="vertical"
            placeholder="例如：&#10;Hello | how are you | Hello, how are you?&#10;Nice to meet you | Nice to meet you."
          />
        </div>
      </div>
      <template #footer>
        <el-button @click="batchDialogVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!canGenerateDrafts" @click="generateDraftsFromBatch">
          保存
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.sentence-workspace-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
}

.sentence-workspace {
  flex: 1;
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 20px;
  min-height: 0;
  overflow: hidden;
}

.sentence-list-panel,
.editor-card {
  border: 1px solid var(--el-border-color-light);
  border-radius: 18px;
  background: var(--el-bg-color);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.06);
}

.sentence-list-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.panel-heading,
.editor-card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 20px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.panel-heading h3,
.editor-card__header h3 {
  margin: 0;
  font-size: 18px;
}

.panel-heading p,
.editor-card__header p {
  margin: 6px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.panel-state,
.panel-empty {
  padding: 18px;
}

.sentence-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  overflow-y: auto;
}

.sentence-list-item {
  width: 100%;
  border: 1px solid var(--el-border-color-light);
  border-radius: 14px;
  background: var(--el-fill-color-blank);
  padding: 14px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease, transform 0.2s ease;
}

.sentence-list-item:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.sentence-list-item.active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.sentence-list-item.failed {
  border-color: var(--el-color-danger-light-5);
}

.sentence-list-item__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.sentence-list-item__top--content {
  margin-bottom: 0;
}

.sentence-list-item__meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.sentence-order {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.sentence-status {
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 12px;
  line-height: 1.2;
}

.sentence-status.saved {
  color: var(--el-color-success);
  background: var(--el-color-success-light-9);
}

.sentence-status.draft {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.sentence-status.ai_failed {
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
}

.sentence-status.generating,
.sentence-status.saving {
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
}

.sentence-list-item__title {
  margin: 0;
  line-height: 1.5;
  color: var(--el-text-color-primary);
  word-break: break-word;
}

.drag-handle,
.quick-remove {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-secondary);
  transition: background-color 0.2s ease, color 0.2s ease;
}

.drag-handle {
  cursor: grab;
}

.drag-handle:hover,
.quick-remove:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.drag-handle:active {
  cursor: grabbing;
}

.quick-remove {
  cursor: pointer;
}

.quick-remove:hover {
  color: var(--el-color-danger);
}

.sentence-list-item--ghost {
  opacity: 0.35;
}

.sentence-list-item--chosen {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.sentence-list-item--drag {
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.14);
  transform: rotate(1deg);
}

.sentence-editor-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
}

.editor-card {
  display: flex;
  min-height: 0;
  flex-direction: column;
  padding: 0 20px 20px;
}

.editor-card :deep(.el-textarea__inner) {
  font-family: inherit;
}

.editor-card--form {
  flex: 1;
  overflow: auto;
}

.editor-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 16px;
}

.editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 20px;
}

.structured-editor-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 6px;
}

.structured-editor-section__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.structured-editor-section__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.structured-editor-section__toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  padding: 0;
}

.structured-editor-section__toggle:hover {
  color: var(--el-color-primary);
}

.structured-editor-section__header h4 {
  margin: 0;
  font-size: 15px;
}

.structured-editor-section__header p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.structured-editor-empty {
  padding: 0;
}

.structured-card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.structured-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-fill-color-blank);
  padding: 14px;
}

.structured-card__toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.structured-card__handle,
.structured-card__remove {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-secondary);
  transition: background-color 0.2s ease, color 0.2s ease;
}

.structured-card__handle {
  cursor: grab;
}

.structured-card__summary {
  flex: 1;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 0;
  background: transparent;
  color: var(--el-text-color-primary);
  cursor: pointer;
  padding: 0;
  text-align: left;
}

.structured-card__summary-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
}

.structured-card__summary-icon {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
}

.structured-card__handle:active {
  cursor: grabbing;
}

.structured-card__handle:hover,
.structured-card__remove:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.structured-card__remove:hover {
  color: var(--el-color-danger);
}

.structured-card__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.structured-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.structured-field__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  line-height: 1.2;
}

.structured-card__full {
  grid-column: 1 / -1;
}

.structured-card--ghost {
  opacity: 0.35;
}

.structured-card--chosen {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.batch-dialog-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 12px;
  align-items: stretch;
}

.batch-dialog-column {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.batch-dialog-column__title {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.batch-dialog-middle {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
}

.structured-card--drag {
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.14);
}

@media (max-width: 1200px) {
  .sentence-workspace {
    grid-template-columns: 1fr;
  }

  .structured-card__grid {
    grid-template-columns: 1fr;
  }
}
</style>
