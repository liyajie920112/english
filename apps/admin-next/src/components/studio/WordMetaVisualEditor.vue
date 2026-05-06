<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref } from 'vue';
import { useMessage } from 'naive-ui';
import { ENT_TYPE_OPTIONS, POS_OPTIONS, TAG_OPTIONS, resolveEntTypeName, resolvePosName, resolveTagName } from '@/config/linguistics';
import { aiApi } from '@/api/content';
import { resolveApiError } from '@/api/http';
import type { SentenceWordMeta } from '@/api/types';

const rows = defineModel<SentenceWordMeta[]>({ required: true });
const message = useMessage();
const regeneratingIndexes = ref<number[]>([]);

const hasRows = computed(() => rows.value.length > 0);

function addRow() {
  rows.value = [
    ...rows.value,
    {
      word: '',
      meaning: '',
      usPhonetic: '',
      ukPhonetic: '',
      pos: null,
      tag: null,
      entType: null,
    },
  ];
}

function removeRow(index: number) {
  rows.value = rows.value.filter((_, rowIndex) => rowIndex !== index);
}

function duplicateRow(index: number) {
  const next = [...rows.value];
  next.splice(index + 1, 0, { ...rows.value[index] });
  rows.value = next;
}

function hasIndexLoading(index: number) {
  return regeneratingIndexes.value.includes(index);
}

function normalizePos(value?: string | null) {
  if (!value) return null;
  return POS_OPTIONS.some((item) => item.value === value) ? value : null;
}

function normalizeTag(value?: string | null) {
  if (!value) return null;
  return TAG_OPTIONS.some((item) => item.value === value) ? value : null;
}

function normalizeEntType(value?: string | null) {
  if (!value) return null;
  return ENT_TYPE_OPTIONS.some((item) => item.value === value) ? value : null;
}

async function regenerateRowByAi(index: number) {
  const row = rows.value[index];
  const word = String(row?.word || '').trim();
  if (!word) {
    message.warning('请先输入单词内容');
    return;
  }
  if (hasIndexLoading(index)) return;
  regeneratingIndexes.value = [...regeneratingIndexes.value, index];
  try {
    const target = await aiApi.regenerateWordMetaByWord(word);
    rows.value[index] = {
      ...rows.value[index],
      meaning: target.meaning || '',
      usPhonetic: target.usPhonetic || '',
      ukPhonetic: target.ukPhonetic || '',
      pos: normalizePos(target.pos),
      tag: normalizeTag(target.tag),
      entType: normalizeEntType(target.entType),
    };
    message.success(`已重新生成「${word}」信息`);
  } catch (error) {
    message.error(resolveApiError(error));
  } finally {
    regeneratingIndexes.value = regeneratingIndexes.value.filter((item) => item !== index);
  }
}
</script>

<template>
  <section class="word-meta-editor">
    <header class="visual-editor-head">
      <div>
        <h3>逐词信息</h3>
        <p>基于 spaCy token 编辑词性、TAG、实体类型，并补充音标和释义。</p>
      </div>
      <NButton type="primary" secondary @click="addRow">
        <template #icon><Icon icon="lucide:plus" /></template>
        新增单词
      </NButton>
    </header>

    <div v-if="hasRows" class="word-row-list">
      <article v-for="(item, index) in rows" :key="`word-row-${index}`" class="word-row">
        <div class="row-index">{{ index + 1 }}</div>
        <div class="word-main-grid">
          <NFormItem label="单词">
            <NInput v-model:value="item.word" placeholder="word" />
          </NFormItem>
          <NFormItem label="中文释义">
            <NInput v-model:value="item.meaning" placeholder="中文释义" />
          </NFormItem>
          <NFormItem label="美音">
            <NInput v-model:value="item.usPhonetic" placeholder="/ ... /" />
          </NFormItem>
          <NFormItem label="英音">
            <NInput v-model:value="item.ukPhonetic" placeholder="/ ... /" />
          </NFormItem>
        </div>
        <div class="word-meta-grid">
          <NFormItem label="词性 POS">
            <NSelect v-model:value="item.pos" :options="POS_OPTIONS" filterable clearable placeholder="选择词性" />
          </NFormItem>
          <NFormItem label="TAG">
            <NSelect v-model:value="item.tag" :options="TAG_OPTIONS" filterable clearable placeholder="选择 TAG" />
          </NFormItem>
          <NFormItem label="实体类型">
            <NSelect v-model:value="item.entType" :options="ENT_TYPE_OPTIONS" filterable clearable placeholder="选择实体" />
          </NFormItem>
        </div>
        <div class="word-hints">
          <span v-if="resolvePosName(item.pos)">{{ resolvePosName(item.pos) }}</span>
          <span v-if="resolveTagName(item.tag)">{{ resolveTagName(item.tag) }}</span>
          <span v-if="resolveEntTypeName(item.entType)">{{ resolveEntTypeName(item.entType) }}</span>
        </div>
        <div class="row-actions">
          <NButton quaternary circle size="small" :loading="hasIndexLoading(index)" @click="regenerateRowByAi(index)">
            <template #icon><Icon icon="lucide:sparkles" /></template>
          </NButton>
          <NButton quaternary circle size="small" @click="duplicateRow(index)"><template #icon><Icon icon="lucide:copy" /></template></NButton>
          <NButton quaternary circle size="small" type="error" @click="removeRow(index)"><template #icon><Icon icon="lucide:trash-2" /></template></NButton>
        </div>
      </article>
    </div>

    <div v-else class="visual-empty">
      <Icon icon="lucide:list-plus" width="24" />
      <p>暂无逐词信息。可以先点击「AI生成当前句子」，也可以手动新增。</p>
      <NButton secondary @click="addRow">新增第一项</NButton>
    </div>
  </section>
</template>

<style scoped>
.word-meta-editor { display: grid; gap: 14px; }
.visual-editor-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.visual-editor-head h3 { margin: 0; font-size: 18px; }
.visual-editor-head p { margin: 6px 0 0; color: var(--admin-muted); font-size: 13px; line-height: 1.6; }
.word-row-list { display: grid; gap: 10px; }
.word-row { position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 10px 12px; border-radius: 14px; background: var(--admin-surface-soft); padding: 12px 54px 12px 12px; }
.row-index { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 9px; background: #eaf4ff; color: var(--admin-blue); font-size: 12px; font-weight: 700; }
.word-main-grid { display: grid; grid-template-columns: 1fr 1.35fr 0.8fr 0.8fr; gap: 10px; }
.word-meta-grid { grid-column: 2; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.word-hints { grid-column: 2; display: flex; flex-wrap: wrap; gap: 6px; }
.word-hints span { border-radius: 999px; background: #edf7ff; color: var(--admin-blue); font-size: 12px; padding: 3px 8px; }
.row-actions { position: absolute; top: 12px; right: 12px; display: flex; gap: 4px; }
.visual-empty { display: grid; min-height: 260px; place-items: center; align-content: center; gap: 10px; border-radius: 14px; background: var(--admin-surface-soft); color: var(--admin-muted); text-align: center; }
.visual-empty p { margin: 0; }
:deep(.n-form-item) { margin-bottom: 0; }
@media (max-width: 1180px) { .word-main-grid, .word-meta-grid { grid-template-columns: 1fr; } }
</style>
