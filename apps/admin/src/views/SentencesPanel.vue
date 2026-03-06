<script setup lang="ts">
import { createSentenceSchema, updateSentenceSchema } from '@english/schemas';
import { ElMessage, ElMessageBox } from 'element-plus';
import { AxiosError } from 'axios';
import { computed, nextTick, onMounted, ref } from 'vue';
import { aiApi, chapterApi, sentenceApi } from '../api/content';
import type { Chapter, Sentence, SentenceWordMeta } from '../api/types';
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

const loading = ref(false);
const chapters = ref<Chapter[]>([]);
const sentences = ref<Sentence[]>([]);
const selectedChapterId = ref<number | undefined>();
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);
const generatingCreate = ref(false);
const generatingEdit = ref(false);
const editInitialValues = ref({
  englishText: '',
  chineseText: '',
  audioUrl: '',
  wordMetaJson: '',
  order: 1,
  chapterId: undefined as number | undefined,
});

const chapterOptions = computed(() => chapters.value.map((c) => ({ label: c.title, value: c.id })));

function resolveApiError(error: unknown) {
  if (error instanceof AxiosError) {
    const responseMessage = (error.response?.data as { message?: string } | undefined)?.message;
    return responseMessage || error.message || 'AI生成失败';
  }
  if (error instanceof Error) return error.message;
  return 'AI生成失败';
}

function stringifyWordMeta(wordMeta?: SentenceWordMeta[] | null) {
  if (!wordMeta || wordMeta.length === 0) return '';
  return JSON.stringify(wordMeta, null, 2);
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
        pos: String((item as Record<string, unknown>).pos || '').trim() || undefined,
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

async function loadChapters() {
  try {
    chapters.value = await chapterApi.list();
    if (!selectedChapterId.value && chapters.value.length) {
      selectedChapterId.value = chapters.value[0].id;
    }
  } catch (error) {
    ElMessage.error(resolveApiError(error));
    chapters.value = [];
  }
}

async function loadSentences() {
  loading.value = true;
  try {
    sentences.value = await sentenceApi.list(selectedChapterId.value);
  } catch (error) {
    ElMessage.error(resolveApiError(error));
    sentences.value = [];
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  createFormRef.value?.reset({
    englishText: '',
    chineseText: '',
    audioUrl: '',
    wordMetaJson: '',
    order: 1,
    chapterId: selectedChapterId.value,
  });
  createDialogVisible.value = true;
}

async function generateForCreate() {
  if (!createFormRef.value || generatingCreate.value) return;
  const englishText = String(createFormRef.value.values.englishText || '').trim();
  if (!englishText) {
    ElMessage.warning('请先输入英文句子');
    return;
  }
  generatingCreate.value = true;
  try {
    const result = await aiApi.generateWordMeta(englishText);
    createFormRef.value.setFieldValue('chineseText', result.chineseText || '');
    createFormRef.value.setFieldValue('wordMetaJson', JSON.stringify(result.wordMeta || [], null, 2));
    ElMessage.success('AI生成完成，请确认后保存');
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  } finally {
    generatingCreate.value = false;
  }
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{
      englishText: string;
      chineseText?: string;
      audioUrl?: string;
      wordMetaJson?: string;
      order?: number;
      chapterId: number;
    }>();
    const wordMeta = parseWordMetaJson(values.wordMetaJson);
    if (wordMeta === null) return;
    await sentenceApi.create({
      englishText: values.englishText,
      chineseText: values.chineseText,
      audioUrl: values.audioUrl,
      wordMeta,
      order: values.order,
      chapterId: values.chapterId,
    });
    ElMessage.success('句子创建成功');
    createDialogVisible.value = false;
    await loadSentences();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function openEdit(row: Sentence) {
  editingId.value = row.id;
  editInitialValues.value = {
    englishText: row.englishText,
    chineseText: row.chineseText || '',
    audioUrl: row.audioUrl || '',
    wordMetaJson: stringifyWordMeta(row.wordMeta),
    order: row.order,
    chapterId: row.chapterId,
  };
  editDialogVisible.value = true;
  await nextTick();
  editFormRef.value?.reset(editInitialValues.value);
  editFormRef.value?.setValues(editInitialValues.value);
}

async function generateForEdit() {
  if (!editFormRef.value || generatingEdit.value) return;
  const englishText = String(editFormRef.value.values.englishText || '').trim();
  if (!englishText) {
    ElMessage.warning('请先输入英文句子');
    return;
  }
  generatingEdit.value = true;
  try {
    const result = await aiApi.generateWordMeta(englishText);
    editFormRef.value.setFieldValue('chineseText', result.chineseText || '');
    editFormRef.value.setFieldValue('wordMetaJson', JSON.stringify(result.wordMeta || [], null, 2));
    ElMessage.success('AI生成完成，请确认后保存');
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  } finally {
    generatingEdit.value = false;
  }
}

async function submitEdit() {
  if (!editFormRef.value || !editingId.value) return;
  try {
    const values = await editFormRef.value.submit<{
      englishText?: string;
      chineseText?: string;
      audioUrl?: string;
      wordMetaJson?: string;
      order?: number;
      chapterId?: number;
    }>();
    const wordMeta = parseWordMetaJson(values.wordMetaJson);
    if (wordMeta === null) return;
    await sentenceApi.update(editingId.value, {
      englishText: values.englishText,
      chineseText: values.chineseText,
      audioUrl: values.audioUrl,
      wordMeta,
      order: values.order,
      chapterId: values.chapterId,
    });
    ElMessage.success('句子更新成功');
    editDialogVisible.value = false;
    await loadSentences();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    throw error;
  }
}

async function removeSentence(row: Sentence) {
  await ElMessageBox.confirm('确认删除该句子吗？', '删除确认', { type: 'warning' });
  await sentenceApi.remove(row.id);
  ElMessage.success('句子删除成功');
  await loadSentences();
}

onMounted(async () => {
  try {
    await loadChapters();
    await loadSentences();
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  }
});
</script>

<template>
  <section class="table-page">
    <header class="table-header">
      <div>
        <h2>句子管理</h2>
        <p>维护章节下的句子、翻译与音频链接</p>
      </div>
      <div class="table-actions">
        <el-select v-model="selectedChapterId" placeholder="按章节筛选" style="width: 240px" @change="loadSentences">
          <el-option v-for="chapter in chapters" :key="chapter.id" :value="chapter.id" :label="chapter.title" />
        </el-select>
        <el-button type="primary" @click="openCreate">新增句子</el-button>
      </div>
    </header>

    <el-table :data="sentences" v-loading="loading" border class="admin-table">
      <el-table-column type="index" label="序号" width="80" fixed="left" />
      <el-table-column prop="englishText" label="英文句子" min-width="300" />
      <el-table-column prop="chineseText" label="中文释义" min-width="220" />
      <el-table-column label="逐词信息" width="110">
        <template #default="{ row }">
          {{ row.wordMeta?.length || 0 }} 项
        </template>
      </el-table-column>
      <el-table-column prop="audioUrl" label="音频链接" min-width="220" show-overflow-tooltip />
      <el-table-column prop="order" label="排序" width="110" />
      <el-table-column label="章节" min-width="180">
        <template #default="{ row }">
          {{ chapters.find((item) => item.id === row.chapterId)?.title || '-' }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-button size="small" type="primary" plain @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" plain @click="removeSentence(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="createDialogVisible" title="新增句子" width="700px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="createFormRef"
        :schema="createSentenceSchema"
        :initial-values="{ englishText: '', chineseText: '', audioUrl: '', wordMetaJson: '', order: 1, chapterId: selectedChapterId }"
      >
        <VInput name="englishText" label="英文句子" type="textarea" placeholder="请输入英文句子" :rows="3" required />
        <div class="ai-actions">
          <el-button :loading="generatingCreate" @click="generateForCreate">AI生成中文/词性/音标/释义</el-button>
        </div>
        <VInput name="chineseText" label="中文释义" placeholder="请输入中文释义" />
        <VInput name="audioUrl" label="音频链接" placeholder="https://..." />
        <VInput
          name="wordMetaJson"
          label="逐词信息(JSON)"
          type="textarea"
          :rows="6"
          placeholder='示例: [{"word":"Nice","usPhonetic":"naɪs","ukPhonetic":"naɪs","pos":"形容词","meaning":"好的"}]'
        />
        <div class="inline-fields">
          <VNumber name="order" label="排序" :min="0" />
          <VSelect name="chapterId" label="所属章节" :options="chapterOptions" placeholder="请选择章节" required />
        </div>
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑句子" width="700px" :close-on-click-modal="false" :close-on-press-escape="false" destroy-on-close>
      <VForm
        :key="String(editingId ?? 'new')"
        ref="editFormRef"
        :schema="updateSentenceSchema"
        :initial-values="editInitialValues"
      >
        <VInput name="englishText" label="英文句子" type="textarea" placeholder="请输入英文句子" :rows="3" required />
        <div class="ai-actions">
          <el-button :loading="generatingEdit" @click="generateForEdit">AI生成中文/词性/音标/释义</el-button>
        </div>
        <VInput name="chineseText" label="中文释义" placeholder="请输入中文释义" />
        <VInput name="audioUrl" label="音频链接" placeholder="https://..." />
        <VInput
          name="wordMetaJson"
          label="逐词信息(JSON)"
          type="textarea"
          :rows="6"
          placeholder='示例: [{"word":"Nice","usPhonetic":"naɪs","ukPhonetic":"naɪs","pos":"形容词","meaning":"好的"}]'
        />
        <div class="inline-fields">
          <VNumber name="order" label="排序" :min="0" />
          <VSelect name="chapterId" label="所属章节" :options="chapterOptions" placeholder="请选择章节" required />
        </div>
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.ai-actions {
  margin-bottom: 10px;
}
</style>
