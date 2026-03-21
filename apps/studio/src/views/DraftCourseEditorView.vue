<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Icon } from '@iconify/vue';
import { catalogApi, studioApi } from '../api/studio';
import { resolveApiError } from '../api/http';
import type {
  CourseCategory,
  StudioChapterDraft,
  StudioCourseDraft,
  StudioKnowledgePoint,
  StudioSentenceChunk,
  StudioSentenceDraft,
  StudioStoryDraft,
} from '../api/types';

type SentenceAiStatus = StudioSentenceDraft['aiStatus'];
type SentenceWordMeta = Array<Record<string, any>>;
type SentenceKeyPhrase = Array<Record<string, unknown>>;
type SentenceFormState = {
  id: number;
  englishText: string;
  chineseText: string;
  audioUrl: string;
  order: number;
  phonetics: { wordMeta: SentenceWordMeta };
  keyPhrases: SentenceKeyPhrase;
  chunks: StudioSentenceChunk[];
  knowledgePoints: StudioKnowledgePoint[];
  aiStatus: SentenceAiStatus;
  aiError: string;
};

const route = useRoute();
const router = useRouter();
const draftCourseId = computed(() => Number(route.params.draftCourseId));

const loading = ref(true);
const savingCourse = ref(false);
const savingSentence = ref(false);
const draft = ref<StudioCourseDraft | null>(null);
const categories = ref<CourseCategory[]>([]);
const selectedChapterId = ref<number | null>(null);
const selectedSentenceId = ref<number | null>(null);
const activeTab = ref<'chunks' | 'knowledge' | 'import' | 'story'>('chunks');
const errorMessage = ref('');
const toast = reactive({ visible: false, message: '', tone: 'success' as 'success' | 'error' });
const chapterModalOpen = ref(false);
const chapterSaving = ref(false);
const importText = ref('');
const importing = ref(false);
const generating = reactive({ language: false, chunks: false, knowledge: false, story: false });
const storyWords = ref('');
const chapterForm = reactive({ title: '', description: '' });

const courseForm = reactive({ title: '', description: '', categoryId: '' });
const sentenceForm = reactive<SentenceFormState>({
  id: 0,
  englishText: '',
  chineseText: '',
  audioUrl: '',
  order: 0,
  phonetics: { wordMeta: [] as SentenceWordMeta },
  keyPhrases: [] as SentenceKeyPhrase,
  chunks: [] as StudioSentenceChunk[],
  knowledgePoints: [] as StudioKnowledgePoint[],
  aiStatus: 'idle',
  aiError: '',
});

function showToast(message: string, tone: 'success' | 'error' = 'success') {
  toast.visible = true;
  toast.message = message;
  toast.tone = tone;
  window.setTimeout(() => {
    toast.visible = false;
  }, 2200);
}

const chapters = computed(() => draft.value?.chapters ?? []);
const selectedChapter = computed(() => chapters.value.find((chapter) => chapter.id === selectedChapterId.value) ?? null);
const selectedSentence = computed(
  () => selectedChapter.value?.sentences.find((sentence) => sentence.id === selectedSentenceId.value) ?? null,
);
const selectedStories = computed(() => selectedChapter.value?.stories ?? []);
const wordMetaRows = computed(() => {
  const rows = Array.isArray(sentenceForm.phonetics.wordMeta) ? sentenceForm.phonetics.wordMeta : [];
  return rows as Array<Record<string, any>>;
});

function syncCourseForm(nextDraft: StudioCourseDraft | null) {
  courseForm.title = nextDraft?.title || '';
  courseForm.description = nextDraft?.description || '';
  courseForm.categoryId = nextDraft?.categoryId ? String(nextDraft.categoryId) : '';
}

function syncSentenceForm(sentence: StudioSentenceDraft | null) {
  sentenceForm.id = sentence?.id || 0;
  sentenceForm.englishText = sentence?.englishText || '';
  sentenceForm.chineseText = sentence?.chineseText || '';
  sentenceForm.audioUrl = sentence?.audioUrl || '';
  sentenceForm.order = sentence?.order ?? 0;
  sentenceForm.phonetics = { wordMeta: Array.isArray(sentence?.phonetics?.wordMeta) ? [...(sentence?.phonetics?.wordMeta as Array<Record<string, any>>)] : [] };
  sentenceForm.keyPhrases = Array.isArray(sentence?.keyPhrases) ? JSON.parse(JSON.stringify(sentence.keyPhrases)) : [];
  sentenceForm.chunks = sentence?.chunks ? JSON.parse(JSON.stringify(sentence.chunks)) : [];
  sentenceForm.knowledgePoints = sentence?.knowledgePoints ? JSON.parse(JSON.stringify(sentence.knowledgePoints)) : [];
    sentenceForm.aiStatus = (sentence?.aiStatus || 'idle') as SentenceAiStatus;
  sentenceForm.aiError = sentence?.aiError || '';
}

function ensureSelection() {
  if (!chapters.value.length) {
    selectedChapterId.value = null;
    selectedSentenceId.value = null;
    syncSentenceForm(null);
    return;
  }

  if (!selectedChapter.value) {
    selectedChapterId.value = chapters.value[0]?.id ?? null;
  }

  const chapter = chapters.value.find((item) => item.id === selectedChapterId.value) ?? chapters.value[0];
  if (!chapter) return;

  if (!chapter.sentences.length) {
    selectedSentenceId.value = null;
    syncSentenceForm(null);
    return;
  }

  const sentence = chapter.sentences.find((item) => item.id === selectedSentenceId.value) ?? chapter.sentences[0];
  selectedSentenceId.value = sentence.id;
  syncSentenceForm(sentence);
}

async function loadDraft() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const [draftDetail, categoryList] = await Promise.all([
      studioApi.getCourseDraft(draftCourseId.value),
      catalogApi.listCategories(),
    ]);
    draft.value = draftDetail;
    categories.value = categoryList;
    syncCourseForm(draftDetail);
    ensureSelection();
  } catch (error) {
    errorMessage.value = resolveApiError(error);
  } finally {
    loading.value = false;
  }
}

watch(selectedSentence, (value) => {
  syncSentenceForm(value ?? null);
});

async function saveCourseMeta() {
  if (!draft.value || savingCourse.value) return;
  savingCourse.value = true;
  try {
    draft.value = await studioApi.updateCourseDraft(draft.value.id, {
      title: courseForm.title.trim(),
      description: courseForm.description.trim() || undefined,
      categoryId: courseForm.categoryId ? Number(courseForm.categoryId) : undefined,
    });
    showToast('课程信息已保存');
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    savingCourse.value = false;
  }
}

async function addChapter() {
  if (!draft.value || !chapterForm.title.trim() || chapterSaving.value) return;
  chapterSaving.value = true;
  try {
    await studioApi.createChapterDraft({
      title: chapterForm.title.trim(),
      description: chapterForm.description.trim() || undefined,
      courseDraftId: draft.value.id,
      order: draft.value.chapters.length,
    });
    chapterModalOpen.value = false;
    chapterForm.title = '';
    chapterForm.description = '';
    showToast('已新增草稿章节');
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    chapterSaving.value = false;
  }
}

async function addSentence() {
  if (!selectedChapter.value) return;
  try {
    const created = await studioApi.createSentenceDraft({
      chapterDraftId: selectedChapter.value.id,
      englishText: 'New sentence',
      order: selectedChapter.value.sentences.length,
      chunks: [],
      knowledgePoints: [],
    });
    showToast('已新增句子草稿');
    await loadDraft();
    selectedChapterId.value = selectedChapter.value.id;
    selectedSentenceId.value = created.id;
    ensureSelection();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  }
}

async function saveSentence() {
  if (!sentenceForm.id || savingSentence.value) return;
  savingSentence.value = true;
  try {
    await studioApi.updateSentenceDraft(sentenceForm.id, {
      englishText: sentenceForm.englishText.trim(),
      chineseText: sentenceForm.chineseText.trim() || undefined,
      audioUrl: sentenceForm.audioUrl.trim() || undefined,
      order: sentenceForm.order,
      phonetics: sentenceForm.phonetics,
      keyPhrases: sentenceForm.keyPhrases,
      chunks: sentenceForm.chunks,
      knowledgePoints: sentenceForm.knowledgePoints,
      aiStatus: sentenceForm.aiStatus,
      aiError: sentenceForm.aiError || undefined,
    });
    showToast('当前句子已保存');
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    savingSentence.value = false;
  }
}

async function removeSentence() {
  if (!sentenceForm.id) return;
  const confirmed = window.confirm('确定删除当前句子草稿吗？');
  if (!confirmed) return;
  try {
    await studioApi.removeSentenceDraft(sentenceForm.id);
    showToast('句子草稿已删除');
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  }
}

async function generateLanguageInfo() {
  if (!sentenceForm.englishText.trim() || generating.language) return;
  generating.language = true;
  try {
    const result = await studioApi.generateLanguageInfo(sentenceForm.englishText.trim());
    sentenceForm.chineseText = result.chineseText || sentenceForm.chineseText;
    sentenceForm.phonetics = result.phonetics || { wordMeta: [] };
    sentenceForm.keyPhrases = result.keyPhrases || [];
    sentenceForm.chunks = result.chunks || [];
    sentenceForm.knowledgePoints = result.knowledgePoints || [];
    sentenceForm.aiStatus = 'success';
    sentenceForm.aiError = '';
    showToast('已一次性补全翻译、音标、语块、词组和知识点');
  } catch (error) {
    sentenceForm.aiStatus = 'failed';
    sentenceForm.aiError = resolveApiError(error);
    showToast(sentenceForm.aiError, 'error');
  } finally {
    generating.language = false;
  }
}

async function generateChunks() {
  if (!sentenceForm.englishText.trim() || generating.chunks) return;
  generating.chunks = true;
  try {
    const result = await studioApi.generateChunks(sentenceForm.englishText.trim());
    sentenceForm.chunks = result.chunks;
    showToast('拆句结果已更新');
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    generating.chunks = false;
  }
}

async function generateKnowledgePoints() {
  if (!sentenceForm.englishText.trim() || generating.knowledge) return;
  generating.knowledge = true;
  try {
    const result = await studioApi.generateKnowledgePoints(sentenceForm.englishText.trim(), sentenceForm.chineseText.trim() || undefined);
    sentenceForm.knowledgePoints = result.knowledgePoints;
    showToast('知识点解析已更新');
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    generating.knowledge = false;
  }
}

async function importToChapter() {
  if (!selectedChapter.value || !importText.value.trim() || importing.value) return;
  importing.value = true;
  try {
    const result = await studioApi.importFormat(selectedChapter.value.id, importText.value);
    importText.value = '';
    showToast(`已导入 ${result.importedCount} 条句子`);
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    importing.value = false;
  }
}

async function generateStory() {
  if (!selectedChapter.value || !storyWords.value.trim() || generating.story) return;
  generating.story = true;
  try {
    await studioApi.generateStory(
      selectedChapter.value.id,
      storyWords.value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean),
      selectedChapter.value.title + ' 趣味故事',
    );
    storyWords.value = '';
    showToast('趣味故事已生成到当前章节');
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  } finally {
    generating.story = false;
  }
}

async function insertStoryAsSentences(story: StudioStoryDraft) {
  if (!selectedChapter.value) return;
  const sentences = story.englishContent
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
  if (!sentences.length) {
    showToast('当前故事没有可插入的英文句子', 'error');
    return;
  }
  try {
    for (const [index, text] of sentences.entries()) {
      await studioApi.createSentenceDraft({
        chapterDraftId: selectedChapter.value.id,
        englishText: text,
        order: selectedChapter.value.sentences.length + index,
        chunks: [],
        knowledgePoints: [],
      });
    }
    await studioApi.updateStoryDraft(story.id, { insertedAsSentences: true, status: 'applied' });
    showToast('故事已插入为草稿句子');
    await loadDraft();
  } catch (error) {
    showToast(resolveApiError(error), 'error');
  }
}

function addChunk() {
  sentenceForm.chunks.push({ text: '', meaning: '', order: sentenceForm.chunks.length });
}

function removeChunk(index: number) {
  sentenceForm.chunks.splice(index, 1);
  sentenceForm.chunks.forEach((item, order) => {
    item.order = order;
  });
}

function addKnowledgePoint() {
  sentenceForm.knowledgePoints.push({ type: 'usage', title: '', content: '', order: sentenceForm.knowledgePoints.length });
}

function removeKnowledgePoint(index: number) {
  sentenceForm.knowledgePoints.splice(index, 1);
  sentenceForm.knowledgePoints.forEach((item, order) => {
    item.order = order;
  });
}

function addKeyPhrase() {
  sentenceForm.keyPhrases.push({ text: '', meaning: '', type: 'phrase_word' });
}

function removeKeyPhrase(index: number) {
  sentenceForm.keyPhrases.splice(index, 1);
}

function addWordMeta() {
  sentenceForm.phonetics.wordMeta.push({ word: '', usPhonetic: '', ukPhonetic: '', pos: '', meaning: '' });
}

function removeWordMeta(index: number) {
  sentenceForm.phonetics.wordMeta.splice(index, 1);
}

onMounted(loadDraft);
</script>

<template>
  <div class="studio-shell">
    <div v-if="loading" class="studio-panel flex h-[calc(100vh-3rem)] items-center justify-center">
      <span class="loading loading-spinner loading-lg text-primary" />
    </div>

    <div v-else-if="errorMessage" class="studio-panel p-6">
      <div class="alert alert-error rounded-2xl text-sm">
        <Icon icon="solar:danger-circle-bold" class="text-lg" />
        <span>{{ errorMessage }}</span>
      </div>
    </div>

    <div v-else-if="draft" class="studio-panel flex h-[calc(100vh-3rem)] flex-col overflow-hidden">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-base-300/60 px-6 py-5">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.3em] text-base-content/35">Draft editor</p>
          <h1 class="studio-title mt-2">{{ draft.title }}</h1>
          <p class="studio-muted mt-3 max-w-3xl leading-7">左侧组织草稿结构，中间集中编辑当前课程与句子，右侧用 AI 做拆句、解析、批量导入和趣味故事生成。</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <button class="btn btn-ghost rounded-2xl" type="button" @click="router.push({ name: 'studio-drafts' })">返回总览</button>
          <button class="btn btn-outline rounded-2xl" type="button" @click="chapterModalOpen = true">新增章节</button>
          <button class="btn btn-primary rounded-2xl" type="button" @click="router.push({ name: 'studio-publish', params: { draftCourseId } })">发布预览</button>
        </div>
      </div>

      <div class="grid min-h-0 flex-1 gap-0 xl:grid-cols-[280px_minmax(0,1fr)_360px]">
        <aside class="border-r border-base-300/60 bg-base-200/24 p-4 xl:overflow-y-auto">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <h2 class="text-lg font-black text-base-content">章节树</h2>
              <p class="text-xs text-base-content/42">点击章节或句子快速切换编辑对象</p>
            </div>
            <button class="btn btn-ghost btn-sm rounded-xl" type="button" @click="chapterModalOpen = true">新增</button>
          </div>

          <div class="space-y-3">
            <section v-for="chapter in chapters" :key="chapter.id" class="studio-subpanel overflow-hidden">
              <button class="flex w-full cursor-pointer items-center justify-between gap-3 border-b border-base-300/50 px-4 py-3 text-left" type="button" @click="selectedChapterId = chapter.id">
                <div class="min-w-0">
                  <div class="text-sm font-black text-base-content">{{ chapter.title }}</div>
                  <div class="mt-1 text-xs text-base-content/45">{{ chapter.sentences.length }} 句 · {{ chapter.stories.length }} 个故事</div>
                </div>
                <span class="badge badge-ghost rounded-full">{{ chapter.order + 1 }}</span>
              </button>
              <div class="max-h-[360px] space-y-1 overflow-y-auto p-2">
                <button
                  v-for="sentence in chapter.sentences"
                  :key="sentence.id"
                  class="studio-tree-item w-full text-left"
                  :class="{ 'is-active': selectedSentenceId === sentence.id }"
                  type="button"
                  @click="selectedChapterId = chapter.id; selectedSentenceId = sentence.id"
                >
                  <span class="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-base-200 text-[11px] font-bold text-base-content/55">{{ sentence.order + 1 }}</span>
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold text-base-content">{{ sentence.englishText || '未填写英文句子' }}</div>
                    <div class="mt-1 text-xs text-base-content/42">{{ sentence.aiStatus === 'failed' ? 'AI失败' : sentence.aiStatus === 'success' ? 'AI已生成' : '草稿待完善' }}</div>
                  </div>
                </button>
              </div>
              <div class="border-t border-base-300/50 p-2">
                <button class="btn btn-ghost btn-sm w-full rounded-xl" type="button" @click="selectedChapterId = chapter.id; addSentence()">新增句子</button>
              </div>
            </section>
          </div>
        </aside>

        <main class="min-h-0 overflow-y-auto p-5">
          <div class="grid gap-5">
            <section class="studio-subpanel p-5">
              <div class="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 class="text-xl font-black text-base-content">课程信息</h2>
                  <p class="text-xs text-base-content/45">发布时会把这里的标题、描述、分类同步到正式课程。</p>
                </div>
                <button class="btn btn-primary btn-sm rounded-xl" type="button" :class="{ 'btn-disabled': savingCourse }" @click="saveCourseMeta">
                  {{ savingCourse ? '保存中...' : '保存课程信息' }}
                </button>
              </div>
              <div class="grid gap-4 md:grid-cols-[minmax(0,1.2fr)_220px]">
                <label class="form-control gap-2">
                  <span class="label-text font-semibold">课程标题</span>
                  <input v-model="courseForm.title" class="input input-bordered rounded-2xl" type="text" />
                </label>
                <label class="form-control gap-2">
                  <span class="label-text font-semibold">课程分类</span>
                  <select v-model="courseForm.categoryId" class="select select-bordered rounded-2xl">
                    <option value="">暂不设置</option>
                    <option v-for="category in categories" :key="category.id" :value="String(category.id)">{{ category.name }}</option>
                  </select>
                </label>
              </div>
              <label class="form-control mt-4 gap-2">
                <span class="label-text font-semibold">课程描述</span>
                <textarea v-model="courseForm.description" class="textarea textarea-bordered min-h-[108px] rounded-2xl" />
              </label>
            </section>

            <section v-if="selectedChapter && sentenceForm.id" class="studio-subpanel p-5">
              <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p class="text-xs font-semibold uppercase tracking-[0.25em] text-base-content/35">Sentence editor</p>
                  <h2 class="mt-2 text-xl font-black text-base-content">{{ selectedChapter.title }}</h2>
                  <p class="mt-1 text-xs text-base-content/45">当前句序 {{ sentenceForm.order + 1 }} · {{ selectedSentence?.aiStatus === 'failed' ? 'AI生成失败，请人工修订' : '可直接编辑并保存' }}</p>
                </div>
                <div class="flex items-center gap-2">
                  <button class="btn btn-ghost btn-sm rounded-xl text-error" type="button" @click="removeSentence">删除句子</button>
                  <button class="btn btn-primary btn-sm rounded-xl" type="button" :class="{ 'btn-disabled': savingSentence }" @click="saveSentence">
                    {{ savingSentence ? '保存中...' : '保存当前句子' }}
                  </button>
                </div>
              </div>

              <div class="space-y-5">
                <label class="form-control gap-2">
                  <span class="label-text font-semibold">英文原句</span>
                  <textarea v-model="sentenceForm.englishText" class="textarea textarea-bordered min-h-[120px] rounded-2xl text-base leading-8" />
                </label>
                <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                  <label class="form-control gap-2">
                    <span class="label-text font-semibold">中文翻译</span>
                    <textarea v-model="sentenceForm.chineseText" class="textarea textarea-bordered min-h-[116px] rounded-2xl" />
                  </label>
                  <div class="space-y-4">
                    <label class="form-control gap-2">
                      <span class="label-text font-semibold">音频地址</span>
                      <input v-model="sentenceForm.audioUrl" class="input input-bordered rounded-2xl" type="text" />
                    </label>
                    <label class="form-control gap-2">
                      <span class="label-text font-semibold">排序</span>
                      <input v-model.number="sentenceForm.order" class="input input-bordered rounded-2xl" type="number" min="0" />
                    </label>
                  </div>
                </div>

                <div class="collapse collapse-arrow rounded-2xl border border-base-300/60 bg-base-200/25">
                  <input checked type="checkbox" />
                  <div class="collapse-title text-base font-black text-base-content">音标与逐词信息</div>
                  <div class="collapse-content pt-2">
                    <div class="space-y-3">
                      <div v-for="(row, index) in wordMetaRows" :key="index" class="grid gap-3 rounded-2xl border border-base-300/60 bg-base-100 p-4 md:grid-cols-5">
                        <input v-model="row.word" class="studio-inline-input" type="text" placeholder="单词" />
                        <input v-model="row.usPhonetic" class="studio-inline-input" type="text" placeholder="美式音标" />
                        <input v-model="row.ukPhonetic" class="studio-inline-input" type="text" placeholder="英式音标" />
                        <input v-model="row.pos" class="studio-inline-input" type="text" placeholder="词性" />
                        <div class="flex items-center gap-2">
                          <input v-model="row.meaning" class="studio-inline-input" type="text" placeholder="词义" />
                          <button class="btn btn-ghost btn-xs text-error" type="button" @click="removeWordMeta(index)">删除</button>
                        </div>
                      </div>
                      <button class="btn btn-outline btn-sm rounded-xl" type="button" @click="addWordMeta">新增逐词信息</button>
                    </div>
                  </div>
                </div>

                <div class="collapse collapse-arrow rounded-2xl border border-base-300/60 bg-base-200/25">
                  <input checked type="checkbox" />
                  <div class="collapse-title text-base font-black text-base-content">重点词组标注</div>
                  <div class="collapse-content pt-2">
                    <div class="space-y-3">
                      <div v-for="(phrase, index) in sentenceForm.keyPhrases" :key="index" class="grid gap-3 rounded-2xl border border-base-300/60 bg-base-100 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px]">
                        <input v-model="phrase.text" class="studio-inline-input" type="text" placeholder="词组文本" />
                        <input v-model="phrase.meaning" class="studio-inline-input" type="text" placeholder="中文含义" />
                        <button class="btn btn-ghost btn-sm text-error" type="button" @click="removeKeyPhrase(index)">移除</button>
                      </div>
                      <button class="btn btn-outline btn-sm rounded-xl" type="button" @click="addKeyPhrase">新增重点词组</button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section v-if="selectedChapter" class="studio-subpanel p-5">
              <div class="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 class="text-lg font-black text-base-content">章节故事区</h2>
                  <p class="text-xs text-base-content/45">AI 生成的趣味故事会先停留在这里，由你决定是否插入为草稿句子。</p>
                </div>
                <span class="badge badge-ghost rounded-full px-3 py-3">{{ selectedStories.length }} 个故事</span>
              </div>

              <div v-if="!selectedStories.length" class="rounded-2xl border border-dashed border-base-300/70 bg-base-200/25 px-4 py-10 text-center text-sm text-base-content/45">
                当前章节还没有生成故事。右侧切到“趣味故事”即可开始生成。
              </div>

              <div v-else class="space-y-4">
                <article v-for="story in selectedStories" :key="story.id" class="rounded-[1.2rem] border border-base-300/60 bg-base-100 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 class="text-base font-black text-base-content">{{ story.title }}</h3>
                      <p class="mt-1 text-xs text-base-content/42">{{ story.targetWords?.join('、') || '未记录目标词' }}</p>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="badge rounded-full px-3 py-3" :class="story.insertedAsSentences ? 'badge-success' : 'badge-outline'">{{ story.insertedAsSentences ? '已插入句子' : '待选择' }}</span>
                      <button v-if="!story.insertedAsSentences" class="btn btn-primary btn-sm rounded-xl" type="button" @click="insertStoryAsSentences(story)">插入为草稿句子</button>
                    </div>
                  </div>
                  <p class="mt-3 whitespace-pre-wrap text-sm leading-7 text-base-content/68">{{ story.englishContent }}</p>
                  <p v-if="story.chineseContent" class="mt-3 whitespace-pre-wrap rounded-2xl bg-base-200/45 p-3 text-sm leading-7 text-base-content/58">{{ story.chineseContent }}</p>
                </article>
              </div>
            </section>
          </div>
        </main>

        <aside class="border-l border-base-300/60 bg-base-200/24 p-4 xl:overflow-y-auto">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <h2 class="text-lg font-black text-base-content">AI 工具与属性面板</h2>
              <p class="text-xs text-base-content/42">优先使用一键补全整包生成，拆句和知识点按钮保留给局部重跑。</p>
            </div>
            <button class="btn btn-ghost btn-sm rounded-xl" type="button" :class="{ 'btn-disabled': generating.language }" @click="generateLanguageInfo">
              {{ generating.language ? '补全中...' : '一键补全全部语言信息' }}
            </button>
          </div>

          <div role="tablist" class="tabs tabs-boxed bg-base-100 p-1">
            <button class="tab" :class="{ 'tab-active': activeTab === 'chunks' }" type="button" @click="activeTab = 'chunks'">拆句</button>
            <button class="tab" :class="{ 'tab-active': activeTab === 'knowledge' }" type="button" @click="activeTab = 'knowledge'">知识点</button>
            <button class="tab" :class="{ 'tab-active': activeTab === 'import' }" type="button" @click="activeTab = 'import'">批量导入</button>
            <button class="tab" :class="{ 'tab-active': activeTab === 'story' }" type="button" @click="activeTab = 'story'">趣味故事</button>
          </div>

          <div v-show="activeTab === 'chunks'" class="mt-4 space-y-4">
            <div class="studio-subpanel p-4">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <h3 class="font-black text-base-content">句子 chunk 拆分</h3>
                  <p class="mt-1 text-xs leading-6 text-base-content/45">只拆分原句，不生成额外句子。生成后你可以直接手动改。</p>
                </div>
                <button class="btn btn-primary btn-sm rounded-xl" type="button" :class="{ 'btn-disabled': generating.chunks }" @click="generateChunks">
                  {{ generating.chunks ? '生成中...' : 'AI拆句' }}
                </button>
              </div>
              <div class="mt-4 space-y-3">
                <div v-for="(chunk, index) in sentenceForm.chunks" :key="index" class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-3">
                  <div class="flex items-center justify-between gap-3">
                    <span class="text-xs font-semibold uppercase tracking-[0.18em] text-base-content/35">chunk {{ index + 1 }}</span>
                    <button class="btn btn-ghost btn-xs text-error" type="button" @click="removeChunk(index)">删除</button>
                  </div>
                  <input v-model="chunk.text" class="studio-inline-input mt-2" type="text" placeholder="语块文本" />
                  <input v-model="chunk.meaning" class="studio-inline-input mt-3" type="text" placeholder="中文含义" />
                </div>
                <button class="btn btn-outline btn-sm rounded-xl" type="button" @click="addChunk">新增 chunk</button>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'knowledge'" class="mt-4 space-y-4">
            <div class="studio-subpanel p-4">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <h3 class="font-black text-base-content">知识点解析</h3>
                  <p class="mt-1 text-xs leading-6 text-base-content/45">只解析语法要点、重点词组、搭配和句型，不写成教学文案。</p>
                </div>
                <button class="btn btn-primary btn-sm rounded-xl" type="button" :class="{ 'btn-disabled': generating.knowledge }" @click="generateKnowledgePoints">
                  {{ generating.knowledge ? '生成中...' : 'AI解析' }}
                </button>
              </div>
              <div class="mt-4 space-y-3">
                <div v-for="(point, index) in sentenceForm.knowledgePoints" :key="index" class="rounded-2xl border border-base-300/60 bg-base-100 px-4 py-3">
                  <div class="flex items-center justify-between gap-3">
                    <span class="text-xs font-semibold uppercase tracking-[0.18em] text-base-content/35">{{ point.type }}</span>
                    <button class="btn btn-ghost btn-xs text-error" type="button" @click="removeKnowledgePoint(index)">删除</button>
                  </div>
                  <input v-model="point.title" class="studio-inline-input mt-2" type="text" placeholder="知识点标题" />
                  <textarea v-model="point.content" class="textarea textarea-ghost mt-3 min-h-[96px] rounded-2xl border border-base-300/60 bg-base-200/25 text-sm" placeholder="知识点解析内容" />
                </div>
                <button class="btn btn-outline btn-sm rounded-xl" type="button" @click="addKnowledgePoint">新增知识点</button>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'import'" class="mt-4 space-y-4">
            <div class="studio-subpanel p-4">
              <h3 class="font-black text-base-content">一键格式化导入</h3>
              <p class="mt-1 text-xs leading-6 text-base-content/45">支持“一行英文一行中文”“英文&lt;TAB&gt;中文”和段落自动配对。导入后直接生成当前章节草稿句子。</p>
              <textarea
                v-model="importText"
                class="textarea textarea-bordered mt-4 min-h-[240px] rounded-2xl text-sm leading-7"
                placeholder="例如：
Hello!
你好！

My name is Mike.
我叫 Mike。"
              />
              <button class="btn btn-primary mt-4 w-full rounded-2xl" type="button" :class="{ 'btn-disabled': importing || !selectedChapter }" @click="importToChapter">
                {{ importing ? '导入中...' : '导入到当前章节' }}
              </button>
            </div>
          </div>

          <div v-show="activeTab === 'story'" class="mt-4 space-y-4">
            <div class="studio-subpanel p-4">
              <h3 class="font-black text-base-content">智能练习生成</h3>
              <p class="mt-1 text-xs leading-6 text-base-content/45">输入目标单词，AI 会生成趣味小故事，先放到当前章节故事区，不直接污染练习句子。</p>
              <textarea
                v-model="storyWords"
                class="textarea textarea-bordered mt-4 min-h-[180px] rounded-2xl text-sm leading-7"
                placeholder="每行一个目标词，或使用逗号分隔，例如：
friend
share
hello"
              />
              <button class="btn btn-primary mt-4 w-full rounded-2xl" type="button" :class="{ 'btn-disabled': generating.story || !selectedChapter }" @click="generateStory">
                {{ generating.story ? '生成中...' : '生成趣味故事' }}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>

    <div v-if="chapterModalOpen" class="modal modal-open">
      <div class="modal-box max-w-xl rounded-[1.6rem]">
        <h3 class="text-2xl font-black text-base-content">新增草稿章节</h3>
        <div class="mt-6 space-y-4">
          <label class="form-control gap-2">
            <span class="label-text font-semibold">章节标题</span>
            <input v-model="chapterForm.title" class="input input-bordered rounded-2xl" type="text" placeholder="例如：Unit 1 Part A" />
          </label>
          <label class="form-control gap-2">
            <span class="label-text font-semibold">章节说明</span>
            <textarea v-model="chapterForm.description" class="textarea textarea-bordered min-h-[120px] rounded-2xl" placeholder="可以写教材来源、教学目标或备注" />
          </label>
        </div>
        <div class="modal-action">
          <button class="btn btn-ghost rounded-2xl" type="button" @click="chapterModalOpen = false">取消</button>
          <button class="btn btn-primary rounded-2xl" type="button" :class="{ 'btn-disabled': chapterSaving }" @click="addChapter">
            {{ chapterSaving ? '创建中...' : '创建章节' }}
          </button>
        </div>
      </div>
      <form class="modal-backdrop" method="dialog">
        <button type="button" @click="chapterModalOpen = false">close</button>
      </form>
    </div>

    <div v-if="toast.visible" class="toast toast-top toast-end z-[100]">
      <div class="alert rounded-2xl" :class="toast.tone === 'success' ? 'alert-success' : 'alert-error'">
        <span>{{ toast.message }}</span>
      </div>
    </div>
  </div>
</template>
