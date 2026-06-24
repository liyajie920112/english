<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getPublicCoursePage } from '../../api/content';
import type { Course } from '../../api/types';
import LandingCourseStrip from './components/LandingCourseStrip.vue';
import LandingDictationExperience from './components/LandingDictationExperience.vue';
import LandingFooter from './components/LandingFooter.vue';
import LandingHeader from './components/LandingHeader.vue';
import LandingLearningLoop from './components/LandingLearningLoop.vue';

const router = useRouter();
const courses = ref<Course[]>([]);

onMounted(() => {
  void loadCourses();
});

async function loadCourses() {
  try {
    const page = await getPublicCoursePage({ page: 1, pageSize: 3 });
    courses.value = page.items;
  } catch {
    courses.value = [];
  }
}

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

function openCourse(coursePublicId: string) {
  router.push({
    name: 'login',
    query: { redirect: `/plaza/course/${coursePublicId}` },
  });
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
