<script setup lang="ts">
import { useRouter } from 'vue-router';
import type { Course } from '../../api/types';
import LandingCourseStrip from './components/LandingCourseStrip.vue';
import LandingDictationExperience from './components/LandingDictationExperience.vue';
import LandingFooter from './components/LandingFooter.vue';
import LandingHeader from './components/LandingHeader.vue';
import LandingLearningLoop from './components/LandingLearningLoop.vue';

const router = useRouter();
const courses: Course[] = [
  {
    publicId: 'landing-course-work-email',
    title: '工作邮件高频表达',
    description: '用 32 个真实工作场景句子练请求、确认、跟进与礼貌回复。',
  },
  {
    publicId: 'landing-course-travel-checkin',
    title: '出国旅行入住与问路',
    description: '围绕机场、酒店、交通与问路，把旅行中最常用的整句练熟。',
  },
  {
    publicId: 'landing-course-meeting-speaking',
    title: '会议发言与表达观点',
    description: '从开场、补充、赞同到委婉反对，逐步建立会议口语反应力。',
  },
  {
    publicId: 'landing-course-daily-conversation',
    title: '日常聊天自然开口',
    description: '覆盖寒暄、邀约、分享近况与表达感受，适合反复跟练。',
  },
  {
    publicId: 'landing-course-campus-life',
    title: '校园生活与课堂交流',
    description: '把选课、作业、小组讨论和课堂提问里的关键句一次练顺。',
  },
  {
    publicId: 'landing-course-interview-qa',
    title: '英语面试问答入门',
    description: '围绕自我介绍、经历描述和优势表达，建立更稳定的回答框架。',
  },
];

function scrollToSection(id: string) {
  if (id === 'top') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function goLogin(redirect = '/home') {
  router.push({ name: 'login', query: { redirect } });
}

function openCourse(_coursePublicId: string) {
  goLogin('/plaza');
}
</script>

<template>
  <div class="landing-page">
    <LandingHeader
      @navigate="scrollToSection"
      @login="goLogin('/home')"
      @trial="scrollToSection('dictation')"
    />

    <main>
      <LandingDictationExperience
        id="dictation"
        @continue-learning="goLogin('/plaza')"
      />
      <LandingLearningLoop id="method" />
      <LandingCourseStrip
        id="courses"
        :courses="courses"
        @select-course="openCourse"
        @view-all="goLogin('/plaza')"
      />
    </main>

    <LandingFooter
      @navigate="scrollToSection"
      @trial="goLogin('/plaza')"
    />
  </div>
</template>

<style scoped>
.landing-page {
  min-height: 100vh;
  overflow-x: hidden;
  padding-top: 68px;
  color: #0b1f42;
  background:
    radial-gradient(circle at 50% 6%, rgba(220, 237, 255, 0.82), transparent 26rem),
    #f8fbff;
}

.landing-page :deep(#dictation),
.landing-page :deep(#method),
.landing-page :deep(#courses) {
  scroll-margin-top: 84px;
}
</style>
