<script setup lang="ts">
import { Icon } from '@iconify/vue';

const props = defineProps<{
  totalRecordCount: number;
  todayDoneCount: number;
  todayDueCount: number;
  tomorrowCount: number;
  completionRate: number;
  smartReviewBadgeCount: number;
  clearing: boolean;
  canClear: boolean;
}>();

defineEmits<{
  start: [];
  showTodayList: [];
  clear: [];
}>();

const progressValue = () => Math.max(0, Math.min(100, props.completionRate));
</script>

<template>
  <section class="review-overview">
    <article class="review-today-card">
      <div class="review-today-card__glow"></div>
      <div class="review-eyebrow">
        <span class="review-eyebrow__mark"></span>
        今日智能复习
      </div>

      <div class="review-today-card__heading">
        <div>
          <h2 v-if="smartReviewBadgeCount">今天还有 {{ smartReviewBadgeCount }} 项待复习</h2>
          <h2 v-else>今天的复习任务已完成</h2>
          <p>
            系统已根据错误次数、历史复习结果和记忆间隔，安排今天最值得优先巩固的内容。
          </p>
        </div>
      </div>

      <div class="review-primary-actions">
        <button
          type="button"
          class="btn btn-primary min-h-11 rounded-xl px-5 normal-case shadow-sm"
          @click="$emit('start')"
        >
          <Icon icon="solar:play-bold" class="text-lg" />
          开始智能复习
          <span v-if="smartReviewBadgeCount" class="badge border-0 bg-white/18 text-primary-content">
            {{ smartReviewBadgeCount }}
          </span>
        </button>
        <button
          type="button"
          class="btn btn-ghost min-h-11 rounded-xl border border-base-300 bg-base-100/75 px-4 normal-case shadow-none"
          :disabled="!todayDueCount"
          @click="$emit('showTodayList')"
        >
          查看今日清单
        </button>
      </div>

      <div class="review-stats-grid">
        <div class="review-stat">
          <strong>{{ todayDueCount }}</strong>
          <span>今日计划</span>
        </div>
        <div class="review-stat">
          <strong>{{ todayDoneCount }}</strong>
          <span>已经完成</span>
        </div>
        <div class="review-stat">
          <strong>{{ completionRate }}%</strong>
          <span>今日完成率</span>
        </div>
      </div>

      <div class="review-memory-note">
        <Icon icon="solar:lightbulb-bolt-linear" />
        <p>
          <strong>艾宾浩斯记忆曲线自动安排</strong>
          选择“再复习一次”会缩短间隔；选择“我记住了”会逐步延长间隔。
        </p>
      </div>
    </article>

    <aside class="review-side-summary">
      <article class="review-progress-card">
        <div class="review-card-heading">
          <div>
            <span>今日复习进度</span>
            <strong>{{ todayDoneCount }} / {{ todayDueCount }}</strong>
          </div>
          <Icon icon="solar:calendar-mark-bold-duotone" class="text-primary" />
        </div>
        <progress class="progress progress-primary mt-4 h-2 w-full" :value="progressValue()" max="100"></progress>
        <p>完成后，今天的记忆任务就清空了。</p>
      </article>

      <article class="review-memory-card">
        <div class="review-card-heading">
          <div>
            <span>记忆状态</span>
            <strong>{{ completionRate }}% 完成</strong>
          </div>
          <Icon icon="solar:chart-2-bold-duotone" class="text-success" />
        </div>
        <div class="review-memory-metrics">
          <div><strong>{{ totalRecordCount }}</strong><span>当前收录</span></div>
          <div><strong>{{ tomorrowCount }}</strong><span>明日任务</span></div>
        </div>
        <button
          type="button"
          class="review-clear-button"
          :disabled="clearing || !canClear"
          @click="$emit('clear')"
        >
          <Icon icon="solar:trash-bin-trash-linear" />
          {{ clearing ? '正在清空' : '清空当前筛选' }}
        </button>
      </article>
    </aside>
  </section>
</template>

<style scoped>
.review-overview {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(280px, 0.72fr);
  gap: 16px;
}

.review-today-card,
.review-progress-card,
.review-memory-card {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 9%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 90%, var(--color-base-200));
  box-shadow: 0 16px 38px color-mix(in srgb, var(--color-base-content) 5%, transparent);
}

.review-today-card {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
  padding: clamp(20px, 3vw, 28px);
}

.review-today-card__glow {
  position: absolute;
  top: -120px;
  right: -70px;
  width: 250px;
  height: 250px;
  border-radius: 999px;
  background: radial-gradient(circle, color-mix(in srgb, var(--color-primary) 18%, transparent), transparent 68%);
  pointer-events: none;
}

.review-eyebrow {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--color-primary);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.08em;
}

.review-eyebrow__mark {
  width: 9px;
  height: 9px;
  border-radius: 3px;
  background: var(--color-primary);
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--color-primary) 10%, transparent);
}

.review-today-card__heading {
  position: relative;
  margin-top: 17px;
}

.review-today-card__heading h2 {
  margin: 0;
  color: var(--color-base-content);
  font-size: clamp(24px, 3vw, 32px);
  font-weight: 900;
  letter-spacing: -0.04em;
  line-height: 1.15;
}

.review-today-card__heading p {
  max-width: 650px;
  margin: 10px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 14px;
  line-height: 1.75;
}

.review-primary-actions {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;
}

.review-stats-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 22px;
}

.review-stat {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 8%, transparent);
  border-radius: 13px;
  background: color-mix(in srgb, var(--color-base-100) 76%, transparent);
  padding: 13px 14px;
}

.review-stat strong,
.review-memory-metrics strong {
  display: block;
  color: var(--color-base-content);
  font-size: 22px;
  font-weight: 900;
}

.review-stat span,
.review-memory-metrics span {
  display: block;
  margin-top: 4px;
  color: color-mix(in srgb, var(--color-base-content) 45%, transparent);
  font-size: 11px;
  font-weight: 700;
}

.review-memory-note {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 18px;
  color: color-mix(in srgb, var(--color-base-content) 50%, transparent);
  font-size: 12px;
  line-height: 1.65;
}

.review-memory-note > svg {
  margin-top: 2px;
  flex: none;
  color: #f59e0b;
  font-size: 17px;
}

.review-memory-note p {
  margin: 0;
}

.review-memory-note strong {
  display: block;
  margin-bottom: 2px;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}

.review-side-summary {
  display: grid;
  gap: 12px;
}

.review-progress-card,
.review-memory-card {
  border-radius: 18px;
  padding: 20px;
}

.review-card-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.review-card-heading > svg {
  font-size: 24px;
}

.review-card-heading span {
  display: block;
  color: color-mix(in srgb, var(--color-base-content) 52%, transparent);
  font-size: 12px;
  font-weight: 800;
}

.review-card-heading strong {
  display: block;
  margin-top: 5px;
  color: var(--color-base-content);
  font-size: 17px;
  font-weight: 900;
}

.review-progress-card p {
  margin: 10px 0 0;
  color: color-mix(in srgb, var(--color-base-content) 43%, transparent);
  font-size: 12px;
  line-height: 1.6;
}

.review-memory-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}

.review-memory-metrics > div {
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-200) 62%, var(--color-base-100));
  padding: 12px;
}

.review-clear-button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-top: 16px;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 45%, transparent);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.review-clear-button:hover:not(:disabled) {
  color: var(--color-error);
}

.review-clear-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

@media (max-width: 900px) {
  .review-overview {
    grid-template-columns: 1fr;
  }

  .review-side-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .review-stats-grid,
  .review-side-summary {
    grid-template-columns: 1fr;
  }

  .review-primary-actions > button {
    width: 100%;
  }
}
</style>
