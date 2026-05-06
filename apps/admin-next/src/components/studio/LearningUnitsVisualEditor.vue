<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed } from 'vue';
import type { LearningUnit } from '@/api/types';

const rows = defineModel<LearningUnit[]>({ required: true });
const emits = defineEmits<{
  aiSplit: [];
}>();

const stageOptions = [
  { label: '单词', value: 'word' },
  { label: '短语 / 语块', value: 'phrase' },
  { label: '完整句', value: 'sentence' },
];

const stageLabelMap: Record<LearningUnit['stage'], string> = {
  word: '单词',
  phrase: '短语',
  sentence: '完整句',
};

const hasRows = computed(() => rows.value.length > 0);

function createUnit(stage: LearningUnit['stage'] = 'phrase'): LearningUnit {
  const order = rows.value.length + 1;
  return {
    id: `u${order}`,
    stage,
    text: '',
    chineseText: '',
    usPhonetic: '',
    ukPhonetic: '',
    order,
    source: '',
    role: '',
  };
}

function normalizeOrders(nextRows = rows.value) {
  rows.value = nextRows.map((item, index) => ({
    ...item,
    id: item.id || `u${index + 1}`,
    order: index + 1,
  }));
}

function addRow(stage: LearningUnit['stage'] = 'phrase') {
  normalizeOrders([...rows.value, createUnit(stage)]);
}

function removeRow(index: number) {
  normalizeOrders(rows.value.filter((_, rowIndex) => rowIndex !== index));
}

function duplicateRow(index: number) {
  const next = [...rows.value];
  next.splice(index + 1, 0, { ...rows.value[index], id: '' });
  normalizeOrders(next);
}

function moveRow(index: number, direction: -1 | 1) {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= rows.value.length) return;
  const next = [...rows.value];
  const [row] = next.splice(index, 1);
  next.splice(targetIndex, 0, row);
  normalizeOrders(next);
}
</script>

<template>
  <section class="unit-editor">
    <header class="visual-editor-head">
      <div>
        <h3>练习单元</h3>
        <p>按用户练习顺序编辑单词、短语和完整句。保存时会按当前顺序生成 order。</p>
      </div>
      <div class="head-actions">
        <NButton type="primary" secondary @click="emits('aiSplit')">
          <template #icon><Icon icon="lucide:sparkles" /></template>
          AI拆分并补全
        </NButton>
        <NButton secondary @click="addRow('word')">加单词</NButton>
        <NButton secondary @click="addRow('phrase')">加短语</NButton>
        <NButton type="primary" secondary @click="addRow('sentence')">加整句</NButton>
      </div>
    </header>

    <div v-if="hasRows" class="unit-row-list">
      <article v-for="(item, index) in rows" :key="`${item.id || 'unit'}-${index}`" class="unit-row">
        <div class="unit-order">
          <span>{{ index + 1 }}</span>
          <b>{{ stageLabelMap[item.stage] }}</b>
        </div>
        <div class="unit-fields">
          <div class="unit-top-grid">
            <NFormItem label="类型">
              <NSelect v-model:value="item.stage" :options="stageOptions" />
            </NFormItem>
            <NFormItem label="英文内容">
              <NInput v-model:value="item.text" placeholder="练习内容" />
            </NFormItem>
            <NFormItem label="中文提示">
              <NInput v-model:value="item.chineseText" placeholder="中文提示" />
            </NFormItem>
          </div>
          <div class="unit-bottom-grid">
            <NFormItem label="美音">
              <NInput v-model:value="item.usPhonetic" placeholder="/ ... /" />
            </NFormItem>
            <NFormItem label="英音">
              <NInput v-model:value="item.ukPhonetic" placeholder="/ ... /" />
            </NFormItem>
            <NFormItem label="来源">
              <NInput v-model:value="item.source" placeholder="source" />
            </NFormItem>
            <NFormItem label="角色">
              <NInput v-model:value="item.role" placeholder="role" />
            </NFormItem>
          </div>
        </div>
        <div class="row-actions">
          <NButton quaternary circle size="small" :disabled="index === 0" @click="moveRow(index, -1)"><template #icon><Icon icon="lucide:arrow-up" /></template></NButton>
          <NButton quaternary circle size="small" :disabled="index === rows.length - 1" @click="moveRow(index, 1)"><template #icon><Icon icon="lucide:arrow-down" /></template></NButton>
          <NButton quaternary circle size="small" @click="duplicateRow(index)"><template #icon><Icon icon="lucide:copy" /></template></NButton>
          <NButton quaternary circle size="small" type="error" @click="removeRow(index)"><template #icon><Icon icon="lucide:trash-2" /></template></NButton>
        </div>
      </article>
    </div>

    <div v-else class="visual-empty">
      <Icon icon="lucide:blocks" width="24" />
      <p>暂无练习单元。可以先点击「AI生成当前句子」，也可以手动添加单词、短语或完整句。</p>
      <div class="head-actions">
        <NButton type="primary" secondary @click="emits('aiSplit')">
          <template #icon><Icon icon="lucide:sparkles" /></template>
          AI拆分并补全
        </NButton>
        <NButton secondary @click="addRow('word')">加单词</NButton>
        <NButton type="primary" secondary @click="addRow('phrase')">加短语</NButton>
        <NButton secondary @click="addRow('sentence')">加整句</NButton>
      </div>
    </div>
  </section>
</template>

<style scoped>
.unit-editor { display: grid; gap: 14px; }
.visual-editor-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.visual-editor-head h3 { margin: 0; font-size: 18px; }
.visual-editor-head p { margin: 6px 0 0; color: var(--admin-muted); font-size: 13px; line-height: 1.6; }
.head-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.unit-row-list { display: grid; gap: 10px; }
.unit-row { position: relative; display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 12px; border-radius: 14px; background: var(--admin-surface-soft); padding: 12px 152px 12px 12px; }
.unit-order { display: grid; align-content: start; gap: 6px; }
.unit-order span { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 11px; background: #eaf4ff; color: var(--admin-blue); font-weight: 800; }
.unit-order b { color: var(--admin-muted); font-size: 12px; font-weight: 600; }
.unit-fields { display: grid; gap: 10px; }
.unit-top-grid { display: grid; grid-template-columns: 132px minmax(0, 1.1fr) minmax(0, 1fr); gap: 10px; }
.unit-bottom-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.row-actions { position: absolute; top: 12px; right: 12px; display: flex; gap: 4px; }
.visual-empty { display: grid; min-height: 300px; place-items: center; align-content: center; gap: 10px; border-radius: 14px; background: var(--admin-surface-soft); color: var(--admin-muted); text-align: center; }
.visual-empty p { max-width: 520px; margin: 0; }
:deep(.n-form-item) { margin-bottom: 0; }
@media (max-width: 1180px) { .unit-row { grid-template-columns: 1fr; padding-right: 12px; } .row-actions { position: static; justify-content: flex-end; } .unit-top-grid, .unit-bottom-grid { grid-template-columns: 1fr; } }
</style>
