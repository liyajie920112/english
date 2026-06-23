<script setup lang="ts">
import { Icon } from '@iconify/vue';

const steps = [
  {
    title: '听一句',
    description: '先听自然发音，把注意力放在声音和节奏上。',
    icon: 'solar:volume-loud-line-duotone',
  },
  {
    title: '输入一句',
    description: '逐词输入整句，系统即时标出需要修正的位置。',
    icon: 'solar:keyboard-line-duotone',
  },
  {
    title: '看懂一句',
    description: '核对答案与中文含义，把表达真正记下来。',
    icon: 'solar:book-2-line-duotone',
  },
];
</script>

<template>
  <section class="learning-loop" aria-labelledby="learning-loop-title">
    <header class="learning-loop__header">
      <span>一套简单、可持续的练习方式</span>
      <h2 id="learning-loop-title">听见、写下、理解</h2>
    </header>

    <div class="learning-loop__steps">
      <article v-for="(step, index) in steps" :key="step.title">
        <span class="learning-loop__number">0{{ index + 1 }}</span>
        <Icon :icon="step.icon" />
        <div>
          <h3>{{ step.title }}</h3>
          <p>{{ step.description }}</p>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.learning-loop {
  width: min(1100px, calc(100% - 64px));
  margin: 0 auto;
  padding: 96px 0 88px;
}

.learning-loop__header {
  display: grid;
  gap: 10px;
  text-align: center;
}

.learning-loop__header span {
  color: #126fe4;
  font-size: 13px;
  font-weight: 850;
  letter-spacing: 0.08em;
}

.learning-loop__header h2 {
  margin: 0;
  color: #0b1f42;
  font-size: clamp(30px, 4vw, 44px);
  font-weight: 900;
  letter-spacing: -0.055em;
}

.learning-loop__steps {
  display: grid;
  margin-top: 48px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid #dce7f5;
  border-bottom: 1px solid #dce7f5;
}

.learning-loop__steps article {
  position: relative;
  display: grid;
  min-height: 210px;
  grid-template-columns: 48px 1fr;
  align-content: center;
  gap: 18px;
  padding: 42px 34px;
}

.learning-loop__steps article + article {
  border-left: 1px solid #dce7f5;
}

.learning-loop__steps svg {
  grid-column: 1;
  width: 42px;
  height: 42px;
  color: #126fe4;
}

.learning-loop__steps h3 {
  margin: 0;
  color: #122b50;
  font-size: 21px;
  font-weight: 850;
}

.learning-loop__steps p {
  margin: 10px 0 0;
  color: #6a7b94;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.75;
}

.learning-loop__number {
  position: absolute;
  top: 18px;
  right: 24px;
  color: #c8d7ea;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.12em;
}

@media (max-width: 760px) {
  .learning-loop {
    width: min(100% - 28px, 560px);
    padding: 72px 0;
  }

  .learning-loop__steps {
    grid-template-columns: 1fr;
  }

  .learning-loop__steps article + article {
    border-top: 1px solid #dce7f5;
    border-left: 0;
  }
}
</style>
