<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, ref } from 'vue';
import { useMessage } from 'naive-ui';
import { courseApi, courseCategoryApi, storageApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { Course } from '@/api/types';

const message = useMessage();
const queryClient = useQueryClient();
const editing = ref<Course | null>(null);
const showForm = ref(false);
const coverInputRef = ref<HTMLInputElement | null>(null);
const uploadingCover = ref(false);
const form = reactive({
  title: '',
  description: '',
  coverKey: '',
  coverUrl: '',
  categoryId: null as number | null,
});

const courses = useQuery({ queryKey: ['courses'], queryFn: () => courseApi.list() });
const categories = useQuery({ queryKey: ['categories'], queryFn: () => courseCategoryApi.list() });
const courseRows = computed(() => courses.data.value || []);
const categoryOptions = computed(() => (categories.data.value || []).map((item) => ({ label: item.name, value: item.id })));
const canUploadCover = computed(() => Boolean(editing.value?.publicId));

const saveMutation = useMutation({
  mutationFn: () => {
    const payload = {
      title: form.title,
      description: form.description,
      categoryId: form.categoryId || null,
      coverKey: form.coverKey || undefined,
    };
    return editing.value ? courseApi.update(editing.value.id, payload) : courseApi.create(payload);
  },
  onSuccess: async () => {
    message.success(editing.value ? '课程已更新' : '课程已创建');
    showForm.value = false;
    await queryClient.invalidateQueries({ queryKey: ['courses'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

const publishMutation = useMutation({
  mutationFn: async ({ course, status }: { course: Course; status: number }) =>
    courseApi.update(course.id, { publishStatus: status }),
  onSuccess: async (_data, variables) => {
    message.success(variables.status === 1 ? '课程已发布' : '课程已下线为草稿');
    await queryClient.invalidateQueries({ queryKey: ['courses'] });
  },
  onError: (error) => message.error(resolveApiError(error)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, { title: '', description: '', coverKey: '', coverUrl: '', categoryId: null });
  showForm.value = true;
}

function openEdit(course: Course) {
  editing.value = course;
  Object.assign(form, {
    title: course.title,
    description: course.description || '',
    coverKey: course.coverKey || '',
    coverUrl: course.coverUrl || '',
    categoryId: course.categoryId || null,
  });
  showForm.value = true;
}

function openCoverPicker() {
  coverInputRef.value?.click();
}

async function handleCoverChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  const coursePublicId = editing.value?.publicId;
  if (!coursePublicId) {
    message.warning('请先保存课程，再上传课程封面');
    input.value = '';
    return;
  }

  if (!file.type.startsWith('image/')) {
    message.error('请选择图片文件');
    input.value = '';
    return;
  }

  uploadingCover.value = true;
  try {
    const uploaded = await storageApi.upload(file, 'course-covers', { coursePublicId });
    form.coverKey = uploaded.key;
    form.coverUrl = uploaded.url;
    message.success('封面上传成功');
  } catch (error) {
    message.error(resolveApiError(error));
  } finally {
    uploadingCover.value = false;
    input.value = '';
  }
}

function clearCover() {
  form.coverKey = '';
  form.coverUrl = '';
}
</script>

<template>
  <section class="courses-page">
    <header class="page-head page-card">
      <div>
        <p class="kicker">Courses</p>
        <h2 class="page-title">课程管理</h2>
        <p class="page-subtitle">维护课程基础信息；复杂内容生产请进入课程一体化。</p>
      </div>
      <NButton type="primary" @click="openCreate"><template #icon><Icon icon="lucide:plus" /></template>新增课程</NButton>
    </header>

    <NSpin :show="courses.isLoading.value">
      <div class="course-grid">
        <article v-for="course in courseRows" :key="course.id" class="course-card page-card">
          <div class="cover" :style="{ backgroundImage: course.coverUrl ? `url(${course.coverUrl})` : undefined }">
            <span v-if="!course.coverUrl">{{ course.title.slice(0, 2) }}</span>
          </div>
          <div class="course-body">
            <NTag size="small" round>{{ course.category?.name || '未分类' }}</NTag>
            <NTag size="small" :type="(course.publishStatus || 0) === 1 ? 'success' : 'warning'" round>
              {{ (course.publishStatus || 0) === 1 ? '已发布' : '草稿' }}
            </NTag>
            <h3>{{ course.title }}</h3>
            <p>{{ course.description || '暂无课程描述' }}</p>
            <div class="card-actions">
              <NButton
                size="small"
                :type="(course.publishStatus || 0) === 1 ? 'warning' : 'success'"
                secondary
                :loading="publishMutation.isPending.value"
                @click="publishMutation.mutate({ course, status: (course.publishStatus || 0) === 1 ? 0 : 1 })"
              >
                {{ (course.publishStatus || 0) === 1 ? '下线' : '发布' }}
              </NButton>
              <NButton size="small" secondary @click="openEdit(course)">编辑</NButton>
              <NButton size="small" text type="primary" :disabled="!course.publicId" @click="$router.push(`/studio/courses/${course.publicId}`)">进入工作台</NButton>
            </div>
          </div>
        </article>
      </div>
    </NSpin>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑课程' : '新增课程'" class="form-modal">
      <NForm label-placement="top">
        <NFormItem label="课程标题"><NInput v-model:value="form.title" placeholder="请输入课程标题" /></NFormItem>
        <NFormItem label="课程分类"><NSelect v-model:value="form.categoryId" clearable :options="categoryOptions" /></NFormItem>
        <NFormItem label="课程封面">
          <div class="cover-upload">
            <div class="cover-upload__preview">
              <img v-if="form.coverUrl" :src="form.coverUrl" alt="课程封面预览" />
              <div v-else class="cover-upload__placeholder">
                <Icon icon="lucide:image-plus" />
                <span>16:9 课程封面</span>
              </div>
            </div>
            <div class="cover-upload__actions">
              <input ref="coverInputRef" type="file" accept="image/*" class="hidden" @change="handleCoverChange" />
              <NButton secondary :disabled="!canUploadCover" :loading="uploadingCover" @click="openCoverPicker">
                <template #icon><Icon icon="lucide:upload" /></template>
                {{ form.coverUrl ? '更换封面' : '上传封面' }}
              </NButton>
              <NButton v-if="form.coverUrl" quaternary type="error" @click="clearCover">移除</NButton>
              <span class="cover-upload__hint">
                {{ canUploadCover ? '建议上传 16:9 图片，系统会按 16:9 预览。' : '新增课程保存后即可上传封面。' }}
              </span>
            </div>
          </div>
        </NFormItem>
        <NFormItem label="课程描述"><NInput v-model:value="form.description" type="textarea" :rows="4" /></NFormItem>
      </NForm>
      <template #footer>
        <div class="modal-actions">
          <NButton @click="showForm = false">取消</NButton>
          <NButton type="primary" :loading="saveMutation.isPending.value" @click="saveMutation.mutate()">保存</NButton>
        </div>
      </template>
    </NModal>
  </section>
</template>

<style scoped>
.courses-page,
.page-head {
  display: grid;
  gap: 18px;
}

.page-head {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  padding: 24px;
}

.course-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.course-card {
  overflow: hidden;
  transition: transform 180ms ease, box-shadow 180ms ease;
}

.course-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--admin-shadow-deep);
}

.cover {
  display: grid;
  aspect-ratio: 16 / 9;
  place-items: center;
  background: linear-gradient(135deg, #f2f9ff, #f6f5f4);
  background-position: center;
  background-size: cover;
}

.cover span {
  color: var(--admin-blue);
  font-size: 32px;
  font-weight: 700;
}

.course-body {
  padding: 16px;
}

.course-body h3 {
  margin: 12px 0 0;
  font-size: 18px;
  letter-spacing: -0.25px;
}

.course-body p {
  min-height: 44px;
  margin: 8px 0 16px;
  color: var(--admin-muted);
  line-height: 1.6;
}

.card-actions,
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.form-modal {
  max-width: 560px;
}

.cover-upload {
  display: grid;
  width: 100%;
  gap: 12px;
}

.cover-upload__preview {
  display: grid;
  aspect-ratio: 16 / 9;
  width: 100%;
  overflow: hidden;
  place-items: center;
  border: 1px dashed rgba(0, 0, 0, 0.14);
  border-radius: 14px;
  background: linear-gradient(135deg, #f2f9ff, #f6f5f4);
}

.cover-upload__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-upload__placeholder {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--admin-muted);
  font-size: 13px;
  font-weight: 600;
}

.cover-upload__placeholder svg {
  width: 20px;
  height: 20px;
  color: var(--admin-blue);
}

.cover-upload__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.cover-upload__hint {
  color: var(--admin-muted);
  font-size: 12px;
}
</style>
