<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, reactive, shallowRef } from 'vue';
import { useMessage } from 'naive-ui';
import { courseCategoryApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { CourseCategory } from '@/api/types';

interface CategoryTreeRow extends CourseCategory {
  depth: number;
  path: string;
  childrenCount: number;
}

const message = useMessage();
const queryClient = useQueryClient();
const showForm = shallowRef(false);
const editing = shallowRef<CourseCategory | null>(null);
const collapsedCategoryIds = shallowRef<Set<number>>(new Set());
const form = reactive({ name: '', code: '', order: 0, parentId: null as number | null });
const categories = useQuery({ queryKey: ['categories'], queryFn: () => courseCategoryApi.list() });
const categoryTree = useQuery({ queryKey: ['categories', 'tree'], queryFn: () => courseCategoryApi.tree() });
const allCategoryRows = computed(() => flattenCategoryTree(categoryTree.data.value || []));
const categoryRows = computed(() => flattenVisibleCategoryTree(categoryTree.data.value || []));
const expandableRows = computed(() => allCategoryRows.value.filter((item) => item.childrenCount > 0));
const hasCollapsedRows = computed(() => collapsedCategoryIds.value.size > 0);

const editingDescendantIds = computed(() => {
  if (!editing.value) return new Set<number>();
  const target = findCategoryNode(categoryTree.data.value || [], editing.value.id);
  return new Set(flattenCategoryTree(target?.children || []).map((item) => item.id));
});

const parentOptions = computed(() => [
  { label: '无父级分类', value: null },
  ...allCategoryRows.value
    .filter((item) => item.id !== editing.value?.id && !editingDescendantIds.value.has(item.id))
    .map((item) => ({
      label: `${'　'.repeat(item.depth)}${item.name}`,
      value: item.id,
    })),
]);

const saveMutation = useMutation({
  mutationFn: () => (editing.value ? courseCategoryApi.update(editing.value.id, form) : courseCategoryApi.create(form)),
  onSuccess: async () => {
    message.success(editing.value ? '分类已更新' : '分类已创建');
    showForm.value = false;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
      queryClient.invalidateQueries({ queryKey: ['categories', 'tree'] }),
    ]);
  },
  onError: (error) => message.error(resolveApiError(error)),
});

function openCreate() {
  editing.value = null;
  Object.assign(form, { name: '', code: '', order: (categories.data.value?.length || 0) + 1, parentId: null });
  showForm.value = true;
}

function openEdit(item: CourseCategory) {
  editing.value = item;
  Object.assign(form, { name: item.name, code: item.code, order: item.order, parentId: item.parentId || null });
  showForm.value = true;
}

function toggleCategory(id: number) {
  const next = new Set(collapsedCategoryIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsedCategoryIds.value = next;
}

function expandAll() {
  collapsedCategoryIds.value = new Set();
}

function collapseAll() {
  collapsedCategoryIds.value = new Set(expandableRows.value.map((item) => item.id));
}

function flattenCategoryTree(tree: CourseCategory[], depth = 0, parentPath = ''): CategoryTreeRow[] {
  return tree.flatMap((item) => {
    const path = parentPath ? `${parentPath} / ${item.name}` : item.name;
    const row: CategoryTreeRow = {
      ...item,
      depth,
      path,
      childrenCount: item.children?.length ?? item._count?.children ?? 0,
    };
    return [row, ...flattenCategoryTree(item.children || [], depth + 1, path)];
  });
}

function flattenVisibleCategoryTree(tree: CourseCategory[], depth = 0, parentPath = ''): CategoryTreeRow[] {
  return tree.flatMap((item) => {
    const path = parentPath ? `${parentPath} / ${item.name}` : item.name;
    const row: CategoryTreeRow = {
      ...item,
      depth,
      path,
      childrenCount: item.children?.length ?? item._count?.children ?? 0,
    };
    if (collapsedCategoryIds.value.has(item.id)) return [row];
    return [row, ...flattenVisibleCategoryTree(item.children || [], depth + 1, path)];
  });
}

function findCategoryNode(tree: CourseCategory[], id: number): CourseCategory | null {
  for (const item of tree) {
    if (item.id === id) return item;
    const matched = findCategoryNode(item.children || [], id);
    if (matched) return matched;
  }
  return null;
}
</script>

<template>
  <section class="simple-page">
    <header class="page-head page-card">
      <div>
        <p class="kicker">Taxonomy</p>
        <h2 class="page-title">分类管理</h2>
        <p class="page-subtitle">使用稳定编码管理课程分类，方便后续迁移和发布。</p>
      </div>
      <NButton type="primary" @click="openCreate"><template #icon><Icon icon="lucide:plus" /></template>新增分类</NButton>
    </header>

    <div class="list-panel page-card">
      <div class="tree-toolbar">
        <div>
          <strong>分类结构</strong>
          <span>共 {{ allCategoryRows.length }} 个分类</span>
        </div>
        <div class="tree-actions">
          <NButton size="small" secondary :disabled="!expandableRows.length || !hasCollapsedRows" @click="expandAll">全部展开</NButton>
          <NButton size="small" secondary :disabled="!expandableRows.length || collapsedCategoryIds.size === expandableRows.length" @click="collapseAll">全部收起</NButton>
        </div>
      </div>
      <NSpin :show="categoryTree.isLoading.value">
        <NEmpty v-if="!categoryRows.length" description="暂无分类" />
        <div v-else class="category-tree">
          <div v-for="item in categoryRows" :key="item.id" class="category-row" :style="{ '--depth': item.depth }">
            <div class="category-node-main">
              <span class="category-indent" aria-hidden="true"></span>
              <button
                v-if="item.childrenCount"
                type="button"
                class="category-toggle"
                :aria-label="collapsedCategoryIds.has(item.id) ? '展开分类' : '收起分类'"
                @click="toggleCategory(item.id)"
              >
                <Icon icon="lucide:chevron-down" :class="{ 'is-collapsed': collapsedCategoryIds.has(item.id) }" />
              </button>
              <span v-else class="category-toggle-placeholder" aria-hidden="true"></span>
              <span class="category-icon" :class="{ 'is-child': item.depth > 0 }">
                <Icon :icon="item.depth > 0 ? 'lucide:corner-down-right' : 'lucide:folder-tree'" />
              </span>
              <div class="category-info">
                <div class="category-title-line">
                  <strong>{{ item.name }}</strong>
                  <NTag v-if="item.childrenCount" size="small" round type="info">{{ item.childrenCount }} 个子分类</NTag>
                  <NTag v-if="item._count?.courses" size="small" round>{{ item._count.courses }} 门课程</NTag>
                </div>
                <span>{{ item.path }} · {{ item.code }} · 排序 {{ item.order }}</span>
              </div>
            </div>
            <NButton size="small" secondary @click="openEdit(item)">编辑</NButton>
          </div>
        </div>
      </NSpin>
    </div>

    <NModal v-model:show="showForm" preset="card" :title="editing ? '编辑分类' : '新增分类'" class="form-modal">
      <NForm label-placement="top">
        <NFormItem label="分类名称"><NInput v-model:value="form.name" /></NFormItem>
        <NFormItem label="分类编码"><NInput v-model:value="form.code" placeholder="daily-speaking" /></NFormItem>
        <NFormItem label="父级分类"><NSelect v-model:value="form.parentId" clearable :options="parentOptions" /></NFormItem>
        <NFormItem label="排序"><NInputNumber v-model:value="form.order" :min="0" /></NFormItem>
      </NForm>
      <template #footer><div class="modal-actions"><NButton @click="showForm = false">取消</NButton><NButton type="primary" :loading="saveMutation.isPending.value" @click="saveMutation.mutate()">保存</NButton></div></template>
    </NModal>
  </section>
</template>

<style scoped>
.simple-page { display: grid; gap: 18px; }
.page-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 24px; }
.list-panel { padding: 12px; }
.tree-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 8px 14px;
}
.tree-toolbar strong { display: block; color: var(--admin-text); font-size: 15px; }
.tree-toolbar span { display: block; margin-top: 2px; color: var(--admin-muted); font-size: 12px; }
.tree-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.category-tree { display: grid; gap: 4px; }
.category-row {
  --depth: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-radius: 12px;
  padding: 12px 14px;
  transition: background 0.16s ease;
}
.category-row:hover { background: var(--admin-surface-soft); }
.category-node-main { display: flex; min-width: 0; flex: 1; align-items: center; gap: 10px; }
.category-indent { width: calc(var(--depth) * 28px); flex: 0 0 auto; }
.category-toggle,
.category-toggle-placeholder {
  display: inline-flex;
  width: 24px;
  height: 24px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
}
.category-toggle {
  cursor: pointer;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--admin-muted);
  transition: background 0.16s ease, color 0.16s ease;
}
.category-toggle:hover {
  background: var(--admin-surface-soft);
  color: var(--admin-primary);
}
.category-toggle svg { transition: transform 0.16s ease; }
.category-toggle svg.is-collapsed { transform: rotate(-90deg); }
.category-icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: rgba(0, 117, 222, 0.1);
  color: var(--admin-primary);
}
.category-icon.is-child {
  background: var(--admin-surface-soft);
  color: var(--admin-muted);
}
.category-info { min-width: 0; }
.category-title-line { display: flex; min-width: 0; flex-wrap: wrap; align-items: center; gap: 8px; }
.category-title-line strong { color: var(--admin-text); font-size: 15px; }
.category-info span { display: block; margin-top: 4px; color: var(--admin-muted); font-size: 13px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.form-modal { max-width: 520px; }
</style>
