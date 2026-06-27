<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed } from 'vue';
import { GRAMMAR_ROLE_OPTIONS, resolveGrammarRoleName } from '@/config/linguistics';
import type { GrammarUnit, GrammarUnitRole } from '@/api/types';

const rows = defineModel<GrammarUnit[]>({ required: true });

const hasRows = computed(() => rows.value.length > 0);

function createUnit(): GrammarUnit {
  const order = rows.value.length + 1;
  return {
    id: `g${order}`,
    role: 'other',
    text: '',
    chineseText: '',
    explanation: '',
    occurrence: undefined,
    order,
  };
}

function normalizeOrders(nextRows = rows.value) {
  rows.value = nextRows.map((item, index) => ({
    ...item,
    id: item.id || `g${index + 1}`,
    order: index + 1,
  }));
}

function addRow(role: GrammarUnitRole = 'other') {
  normalizeOrders([...rows.value, { ...createUnit(), role }]);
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

function normalizeText(value?: string | null) {
  return String(value || '')
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const duplicateCountMap = computed(() => {
  const map = new Map<string, number>();
  rows.value.forEach((item) => {
    const key = normalizeText(item.text);
    if (!key) return;
    map.set(key, (map.get(key) || 0) + 1);
  });
  return map;
});

function isDuplicateText(text?: string | null) {
  const key = normalizeText(text);
  return Boolean(key && (duplicateCountMap.value.get(key) || 0) > 1);
}

function suggestedOccurrence(index: number) {
  const current = rows.value[index];
  const key = normalizeText(current?.text);
  if (!key) return null;

  let occurrence = 0;
  for (let i = 0; i <= index; i += 1) {
    if (normalizeText(rows.value[i]?.text) === key) occurrence += 1;
  }
  return occurrence || null;
}
</script>

<template>
  <section class="grammar-editor">
    <header class="visual-editor-head">
      <div>
        <h3>语法结构</h3>
        <p>用于答对后展示主语、谓语、宾语、状语等结构。数据只保存 role，中文名称通过映射展示。</p>
      </div>
      <NButton type="primary" secondary @click="addRow()">
        <template #icon><Icon icon="lucide:plus" /></template>
        新增结构
      </NButton>
    </header>

    <div v-if="hasRows" class="grammar-row-list">
      <article v-for="(item, index) in rows" :key="`${item.id || 'grammar'}-${index}`" class="grammar-row">
        <div class="grammar-order">
          <span>{{ index + 1 }}</span>
          <b>{{ resolveGrammarRoleName(item.role) || '其他结构' }}</b>
        </div>
        <div class="grammar-fields">
          <div class="grammar-top-grid">
            <NFormItem label="语法角色">
              <NSelect v-model:value="item.role" :options="GRAMMAR_ROLE_OPTIONS" filterable />
            </NFormItem>
            <NFormItem label="英文片段">
              <NInput v-model:value="item.text" placeholder="必须是原句中的连续文本" />
            </NFormItem>
            <NFormItem label="第几次出现">
              <NInputNumber
                v-model:value="item.occurrence"
                :min="1"
                clearable
                placeholder="留空时按顺序匹配"
              />
            </NFormItem>
            <NFormItem label="中文含义">
              <NInput v-model:value="item.chineseText" placeholder="中文含义" />
            </NFormItem>
          </div>
          <p v-if="isDuplicateText(item.text)" class="grammar-occurrence-hint">
            当前文本在句中重复出现，建议填写“第几次出现”。
            <span v-if="suggestedOccurrence(index)">按当前顺序可先填 {{ suggestedOccurrence(index) }}。</span>
          </p>
          <NFormItem label="教学说明">
            <NInput v-model:value="item.explanation" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="简短说明该结构在句中的作用" />
          </NFormItem>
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
      <Icon icon="lucide:braces" width="24" />
      <p>暂无语法结构。可以点击「AI生成当前句子」自动补全，也可以手动新增。</p>
      <NButton secondary @click="addRow()">新增第一项</NButton>
    </div>
  </section>
</template>

<style scoped>
.grammar-editor { display: grid; gap: 14px; }
.visual-editor-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.visual-editor-head h3 { margin: 0; font-size: 18px; }
.visual-editor-head p { margin: 6px 0 0; color: var(--admin-muted); font-size: 13px; line-height: 1.6; }
.grammar-row-list { display: grid; gap: 10px; }
.grammar-row { position: relative; display: grid; grid-template-columns: 86px minmax(0, 1fr); gap: 12px; border-radius: 14px; background: var(--admin-surface-soft); padding: 12px 152px 12px 12px; }
.grammar-order { display: grid; align-content: start; gap: 6px; }
.grammar-order span { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 11px; background: #eaf4ff; color: var(--admin-blue); font-weight: 800; }
.grammar-order b { color: var(--admin-muted); font-size: 12px; font-weight: 600; line-height: 1.35; }
.grammar-fields { display: grid; gap: 10px; }
.grammar-top-grid { display: grid; grid-template-columns: 170px minmax(0, 1fr) 160px minmax(0, 0.9fr); gap: 10px; }
.grammar-occurrence-hint { margin: -4px 0 0; color: var(--admin-muted); font-size: 12px; line-height: 1.5; }
.row-actions { position: absolute; top: 12px; right: 12px; display: flex; gap: 4px; }
.visual-empty { display: grid; min-height: 260px; place-items: center; align-content: center; gap: 10px; border-radius: 14px; background: var(--admin-surface-soft); color: var(--admin-muted); text-align: center; }
.visual-empty p { margin: 0; }
:deep(.n-form-item) { margin-bottom: 0; }
@media (max-width: 1180px) { .grammar-row { grid-template-columns: 1fr; padding-right: 12px; } .row-actions { position: static; justify-content: flex-end; } .grammar-top-grid { grid-template-columns: 1fr; } }
</style>
