<script setup lang="ts">
import { createChapterSchema, updateChapterSchema } from '@english/schemas';
import { ArrowLeft, Delete, EditPen, Files, Plus } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { chapterApi, courseApi } from '../../api/content';
import { resolveApiError } from '../../api/http';
import type { Chapter, Course } from '../../api/types';
import CourseStudioShell from '../../components/course-studio/CourseStudioShell.vue';
import VForm from '../../components/form/VForm.vue';
import VInput from '../../components/form/VInput.vue';
import VNumber from '../../components/form/VNumber.vue';

interface FormExpose {
  submit: <T = Record<string, unknown>>() => Promise<T>;
  reset: (values?: Record<string, unknown>) => void;
}

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const courses = ref<Course[]>([]);
const chapters = ref<Chapter[]>([]);
const createDialogVisible = ref(false);
const editDialogVisible = ref(false);
const editingId = ref<number | null>(null);
const createFormRef = ref<FormExpose | null>(null);
const editFormRef = ref<FormExpose | null>(null);
const editInitialValues = ref<{
  title: string;
  description: string;
  order: number;
  courseId: number | undefined;
}>({
  title: '',
  description: '',
  order: 1,
  courseId: undefined,
});

const currentCourseId = computed(() => Number(route.params.courseId));
const currentCourse = computed(() => courses.value.find((item) => item.id === currentCourseId.value) || null);

async function load() {
  loading.value = true;
  try {
    const [courseList, chapterList] = await Promise.all([courseApi.list(), chapterApi.list(currentCourseId.value)]);
    courses.value = courseList;
    chapters.value = [...chapterList].sort((a, b) => a.order - b.order);
  } finally {
    loading.value = false;
  }
}

function backToCourses() {
  router.push({ name: 'course-studio' });
}

function openChapter(chapterId: number) {
  router.push({ name: 'course-studio-chapter', params: { courseId: currentCourseId.value, chapterId } });
}

function openCreate() {
  createDialogVisible.value = true;
  nextTick(() => {
    createFormRef.value?.reset({
      title: '',
      description: '',
      order: chapters.value.length + 1,
      courseId: currentCourseId.value,
    });
  });
}

async function submitCreate() {
  if (!createFormRef.value) return;
  try {
    const values = await createFormRef.value.submit<{
      title: string;
      description?: string;
      order?: number;
      courseId: number;
    }>();
    await chapterApi.create({
      ...values,
      courseId: currentCourseId.value,
    });
    ElMessage.success('章节创建成功');
    createDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    ElMessage.error(resolveApiError(error));
  }
}

async function openEdit(chapter: Chapter) {
  editingId.value = chapter.id;
  editInitialValues.value = {
    title: chapter.title,
    description: chapter.description || '',
    order: chapter.order,
    courseId: chapter.courseId,
  };
  editDialogVisible.value = true;
  await nextTick();
  editFormRef.value?.reset(editInitialValues.value);
}

async function submitEdit() {
  if (!editFormRef.value || !editingId.value) return;
  try {
    const values = await editFormRef.value.submit<{
      title?: string;
      description?: string;
      order?: number;
      courseId?: number;
    }>();
    await chapterApi.update(editingId.value, {
      ...values,
      courseId: currentCourseId.value,
    });
    ElMessage.success('章节更新成功');
    editDialogVisible.value = false;
    await load();
  } catch (error) {
    if (error instanceof Error && error.message === 'FORM_INVALID') return;
    ElMessage.error(resolveApiError(error));
  }
}

async function removeChapter(chapter: Chapter) {
  try {
    await ElMessageBox.confirm(`确认删除章节「${chapter.title}」吗？`, '删除确认', { type: 'warning' });
    await chapterApi.remove(chapter.id);
    ElMessage.success('章节删除成功');
    await load();
  } catch (error) {
    if (error === 'cancel' || (error instanceof Error && error.message === 'cancel')) return;
    ElMessage.error(resolveApiError(error));
  }
}

onMounted(load);

watch(
  () => route.params.courseId,
  async () => {
    await load();
  },
);
</script>

<template>
  <CourseStudioShell
    eyebrow="Chapter Studio"
    title="章节构建"
    description="像整理页面一样先把章节顺序排好，再进入句子编辑。"
    sidebarless
  >
    <template #toolbar>
      <div class="stage-toolbar__meta">
        <span class="stage-pill">当前课程</span>
        <h3>{{ currentCourse?.title || '未找到课程' }}</h3>
        <p>{{ currentCourse?.description || '这门课程还没有补充描述，先把章节结构搭起来。' }}</p>
      </div>
      <div class="toolbar-actions">
        <el-button :icon="ArrowLeft" @click="backToCourses">返回课程</el-button>
        <el-button type="primary" :icon="Files" @click="openCreate">新增章节</el-button>
      </div>
    </template>

    <div v-if="loading" class="studio-grid__loading">
      <el-skeleton animated :rows="10" />
    </div>
    <div v-else-if="!currentCourse" class="empty-stage">
      <span class="empty-stage__eyebrow">课程不存在</span>
      <h3>我们没有找到这门课程。</h3>
      <p>可能是课程已删除，或者当前链接已经失效。先回到课程一体化总览重新选择一门课程。</p>
      <el-button type="primary" :icon="ArrowLeft" @click="backToCourses">返回课程总览</el-button>
    </div>
    <div v-else-if="!chapters.length" class="empty-stage">
      <span class="empty-stage__eyebrow">章节骨架</span>
      <h3>这门课程还没有章节，先搭起 Part A、Part B 这样的主骨架。</h3>
      <p>先把章节顺序搭好，后面的句子录入会更顺。</p>
      <el-button type="primary" size="large" :icon="Plus" @click="openCreate">创建第一个章节</el-button>
    </div>
    <div v-else class="chapter-grid">
      <article v-for="(chapter, index) in chapters" :key="chapter.id" class="chapter-card">
        <div class="chapter-card__hero" @click="openChapter(chapter.id)">
          <div class="chapter-card__order">{{ index + 1 }}</div>
          <div class="chapter-card__body">
            <div class="chapter-card__head">
              <h3 :title="chapter.title">{{ chapter.title }}</h3>
              <span class="chapter-card__pill">章节 {{ index + 1 }}</span>
            </div>
            <div class="chapter-card__summary">
              <p :title="chapter.description || '进入这一章，开始搭建句子内容和练习结构。'">
                {{ chapter.description || '进入这一章，开始搭建句子内容和练习结构。' }}
              </p>
            </div>
          </div>
        </div>
        <div class="chapter-card__footer">
          <div class="card-actions">
            <el-button text :icon="EditPen" @click="openEdit(chapter)">编辑</el-button>
            <el-button text type="danger" :icon="Delete" @click="removeChapter(chapter)">删除</el-button>
          </div>
          <el-button type="primary" plain @click="openChapter(chapter.id)">进入句子</el-button>
        </div>
      </article>
    </div>

    <el-dialog v-model="createDialogVisible" title="新建章节" width="620px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm
        ref="createFormRef"
        :schema="createChapterSchema"
        :initial-values="{ title: '', description: '', order: chapters.length + 1, courseId: currentCourseId }"
      >
        <VInput name="title" label="章节标题" placeholder="例如：Unit 1 Part A" required />
        <VInput name="description" label="章节描述" type="textarea" placeholder="补充这一章的练习目标或内容范围。" :rows="4" />
        <VNumber name="order" label="排序" :min="0" />
      </VForm>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">保存章节</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogVisible" title="编辑章节" width="620px" :close-on-click-modal="false" :close-on-press-escape="false">
      <VForm ref="editFormRef" :schema="updateChapterSchema" :initial-values="editInitialValues">
        <VInput name="title" label="章节标题" placeholder="例如：Unit 1 Part A" required />
        <VInput name="description" label="章节描述" type="textarea" placeholder="补充这一章的练习目标或内容范围。" :rows="4" />
        <VNumber name="order" label="排序" :min="0" />
      </VForm>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">更新章节</el-button>
      </template>
    </el-dialog>
  </CourseStudioShell>
</template>

<style scoped>
.stage-toolbar__meta h3,
.empty-stage h3,
.chapter-card__body h3 {
  margin: 0;
}

.stage-toolbar__meta p {
  margin: 6px 0 0;
  color: #6b7280;
  font-size: 13px;
  line-height: 1.75;
}

.stage-toolbar__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: flex-end;
}

.stage-pill,
.empty-stage__eyebrow,
.chapter-card__pill {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  border-radius: 999px;
  padding: 3px 10px;
  background: #f3f4f6;
  color: #4b5563;
  font-size: 12px;
  font-weight: 600;
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.chapter-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
  min-height: 188px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #e5e7eb;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.chapter-card:hover {
  background: #fafafa;
  border-color: #d1d5db;
}

.chapter-card__hero {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  gap: 10px;
  align-items: flex-start;
  padding: 12px;
  cursor: pointer;
  flex: 1 1 auto;
  min-width: 0;
}

.chapter-card__order {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: #f3f4f6;
  color: #606266;
  font-size: 14px;
  font-weight: 700;
  flex-shrink: 0;
}

.chapter-card__body {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.chapter-card__head {
  display: flex;
  min-width: 0;
  align-items: flex-start;
  flex-direction: column;
  gap: 6px;
}

.chapter-card__body h3 {
  display: -webkit-box;
  overflow: hidden;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.chapter-card__summary {
  flex: 1;
  min-height: 0;
}

.chapter-card__body p {
  margin: 0;
  display: -webkit-box;
  color: #6b7280;
  font-size: 12px;
  line-height: 1.65;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.chapter-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid #f3f4f6;
  background: #fff;
  flex-shrink: 0;
}

.card-actions {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 2px;
}

.empty-stage {
  display: flex;
  min-height: 360px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 12px;
  padding: 36px;
  border-radius: 16px;
  background: #fff;
  border: 1px dashed #d1d5db;
}

.empty-stage p {
  max-width: 520px;
  margin: 0;
  color: #6b7280;
  line-height: 1.7;
}

.studio-list__loading,
.studio-grid__loading {
  padding: 8px;
}

@media (max-width: 1360px) {
  .chapter-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .chapter-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .chapter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .chapter-grid {
    grid-template-columns: 1fr;
  }
}
</style>
