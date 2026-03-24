<script setup lang="ts">
import { ArrowLeft } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { chapterApi, courseApi } from '../../api/content';
import { resolveApiError } from '../../api/http';
import type { Chapter, Course } from '../../api/types';
import CourseStudioShell from '../../components/course-studio/CourseStudioShell.vue';
import SentenceWorkspace from '../../components/course-studio/SentenceWorkspace.vue';

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const courses = ref<Course[]>([]);
const chapters = ref<Chapter[]>([]);

const currentCourseId = computed(() => Number(route.params.courseId));
const currentChapterId = computed(() => Number(route.params.chapterId));
const currentCourse = computed(() => courses.value.find((item) => item.id === currentCourseId.value) || null);
const currentChapter = computed(() => chapters.value.find((item) => item.id === currentChapterId.value) || null);

async function load() {
  loading.value = true;
  try {
    const [courseList, chapterList] = await Promise.all([courseApi.list(), chapterApi.list(currentCourseId.value)]);
    courses.value = courseList;
    chapters.value = [...chapterList].sort((a, b) => a.order - b.order);
  } catch (error) {
    ElMessage.error(resolveApiError(error));
  } finally {
    loading.value = false;
  }
}

function backToChapters() {
  router.push({ name: 'course-studio-course', params: { courseId: currentCourseId.value } });
}

onMounted(load);

watch(
  () => [route.params.courseId, route.params.chapterId],
  async () => {
    await load();
  },
);
</script>

<template>
  <CourseStudioShell
    class="workspace-shell"
    eyebrow="Sentence Studio"
    title="句子工作台"
    description="章节层级固定在左侧，右侧专心完成句子编辑、AI 辅助和练习结构搭建。"
    sidebarless
  >
    <SentenceWorkspace v-if="currentChapter" :chapter-id="currentChapter.id" :chapter-title="currentChapter.title" :course-title="currentCourse?.title" @back="backToChapters" />
    <div v-else class="empty-stage">
      <span class="empty-stage__eyebrow">章节不存在</span>
      <h3>没有找到这一个章节。</h3>
      <p>你可以返回章节层重新选择，也可能是当前章节已经被删除。</p>
      <el-button type="primary" :icon="ArrowLeft" @click="backToChapters">返回章节层</el-button>
    </div>
  </CourseStudioShell>
</template>

<style scoped>
.workspace-shell {
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.workspace-shell :deep(.studio-shell) {
  height: 100%;
  min-height: 0;
}

.workspace-shell :deep(.studio-shell__main) {
  gap: 0;
  min-height: 0;
}

.workspace-shell :deep(.studio-shell__stage) {
  height: 100%;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.studio-list {
  display: grid;
  gap: 14px;
}

.studio-nav-card {
  width: 100%;
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  padding: 15px;
  border: 1px solid rgba(223, 230, 241, 0.92);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.92);
  cursor: pointer;
  text-align: left;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.studio-nav-card:hover,
.studio-nav-card--active {
  transform: translateY(-1px);
  border-color: rgba(78, 110, 215, 0.45);
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.08);
}

.studio-nav-card--active {
  background: #f3f7ff;
}

.studio-nav-card__order {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20px;
  background: linear-gradient(135deg, #eef2ff, #e3ebff);
  color: #3353a3;
  font-size: 22px;
  font-weight: 800;
}

.studio-nav-card__content h3,
.empty-stage h3 {
  margin: 0;
}

.studio-nav-card__content p,
.empty-stage p {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.75;
}

.studio-nav-card__icon {
  color: var(--primary-strong);
}

.empty-stage {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 16px;
  padding: 40px;
}

.empty-stage__eyebrow {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  border-radius: 999px;
  padding: 6px 12px;
  background: rgba(247, 134, 49, 0.12);
  color: var(--primary-strong);
  font-size: 12px;
  font-weight: 700;
}

.stage-pill {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  border-radius: 999px;
  padding: 6px 12px;
  background: rgba(78, 110, 215, 0.1);
  color: #3353a3;
  font-size: 12px;
  font-weight: 700;
}

.studio-list__loading {
  padding: 8px;
}
</style>
