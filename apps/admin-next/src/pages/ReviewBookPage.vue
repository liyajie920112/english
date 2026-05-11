<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { reviewBookApi } from '@/api/content';
import type { AdminReviewItem } from '@/api/types';

const loading = ref(false);
const items = ref<AdminReviewItem[]>([]);
const userId = ref('');
const status = ref<'all' | 'active' | 'archived'>('all');

async function load() {
  loading.value = true;
  try {
    items.value = await reviewBookApi.listAdminItems({
      userId: userId.value ? Number(userId.value) : undefined,
      status: status.value === 'all' ? undefined : status.value,
    });
  } finally {
    loading.value = false;
  }
}

onMounted(load);

const grouped = computed(() => ({
  total: items.value.length,
  active: items.value.filter((item) => item.status === 'active').length,
  archived: items.value.filter((item) => item.status === 'archived').length,
}));

function sourceLabel(value: string) {
  const map: Record<string, string> = {
    wrong_sentence: '错句',
    wrong_word: '错词',
    fav_sentence: '收藏句子',
    fav_word: '收藏单词',
  };
  return map[value] || value;
}
</script>

<template>
  <div class="review-admin-page">
    <section class="panel">
      <div class="head-row">
        <h2>复习池管理</h2>
        <div class="stats">
          <span>总计 {{ grouped.total }}</span>
          <span>激活 {{ grouped.active }}</span>
          <span>归档 {{ grouped.archived }}</span>
        </div>
      </div>

      <div class="filters">
        <input v-model="userId" class="ipt" placeholder="按用户ID筛选" inputmode="numeric" />
        <select v-model="status" class="ipt">
          <option value="all">全部状态</option>
          <option value="active">active</option>
          <option value="archived">archived</option>
        </select>
        <button class="btn" :disabled="loading" @click="load">{{ loading ? '加载中...' : '查询' }}</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>用户</th>
              <th>类型</th>
              <th>来源</th>
              <th>文本</th>
              <th>阶段</th>
              <th>下次复习</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td>{{ item.id }}</td>
              <td>{{ item.userId }}</td>
              <td>{{ item.itemType }}</td>
              <td>{{ sourceLabel(item.sourceType) }}</td>
              <td class="ellipsis">{{ item.targetText }}</td>
              <td>{{ item.srsStep }}</td>
              <td>{{ new Date(item.nextReviewAt).toLocaleString('zh-CN') }}</td>
              <td>{{ item.status }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.review-admin-page { display: grid; gap: 12px; }
.panel { border: 1px solid var(--admin-border); border-radius: 12px; background: #fff; padding: 16px; }
.head-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.head-row h2 { margin: 0; font-size: 18px; }
.stats { display: inline-flex; gap: 10px; color: var(--admin-muted); font-size: 13px; }
.filters { margin-top: 12px; display: flex; gap: 8px; }
.ipt { height: 34px; border: 1px solid var(--admin-border); border-radius: 8px; padding: 0 10px; font-size: 13px; }
.btn { height: 34px; border: 0; border-radius: 8px; padding: 0 14px; background: var(--admin-blue); color: #fff; font-weight: 600; }
.table-wrap { margin-top: 12px; overflow: auto; }
table { width: 100%; border-collapse: collapse; min-width: 980px; }
th, td { border-bottom: 1px solid var(--admin-border); padding: 9px 8px; text-align: left; font-size: 13px; }
thead th { color: var(--admin-muted); font-weight: 600; background: #f8fafc; }
.ellipsis { max-width: 320px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
