import { createRouter, createWebHistory } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { getPracticeQuotaStatus } from '../api/content';
import { showPracticeQuotaBlockModal } from '../lib/practiceQuotaBlockModal';
import LandingView from '../views/landing/LandingView.vue';
import HomeView from '../views/home/HomeView.vue';
import MineView from '../views/mine/MineView.vue';
import CourseView from '../views/mine/CourseView.vue';
import PlazaCourseView from '../views/plaza/PlazaCourseView.vue';
import PracticeView from '../views/practice/PracticeView.vue';
import SettingsView from '../views/settings/SettingsView.vue';
import PlazaView from '../views/plaza/PlazaView.vue';
import AuthView from '../views/auth/AuthView.vue';
import ReviewBookView from '../views/review/ReviewBookView.vue';
import ReviewPracticeView from '../views/review/ReviewPracticeView.vue';
import ProfileView from '../views/profile/ProfileView.vue';
import LegalContentView from '../views/legal/LegalContentView.vue';
import LegalConsentView from '../views/legal/LegalConsentView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: AuthView, meta: { public: true } },
    { path: '/auth', redirect: (to) => ({ name: 'login', query: to.query }) },
    { path: '/', name: 'landing', component: LandingView, meta: { public: true } },
    { path: '/home', name: 'HomeView', component: HomeView },
    { path: '/mine', name: 'mine', component: MineView },
    {
      path: '/course/:coursePublicId',
      redirect: (to) => ({
        name: to.query.source === 'plaza' ? 'course-plaza' : 'course-mine',
        params: to.params,
      }),
    },
    { path: '/mine/course/:coursePublicId', name: 'course-mine', component: CourseView },
    { path: '/plaza/course/:coursePublicId', name: 'course-plaza', component: PlazaCourseView },
    { path: '/practice/:chapterPublicId', name: 'practice', component: PracticeView },
    { path: '/settings', name: 'settings', component: SettingsView },
    { path: '/profile', name: 'profile', component: ProfileView },
    { path: '/review-book', name: 'review-book', component: ReviewBookView },
    { path: '/review-book/practice', name: 'review-practice', component: ReviewPracticeView },
    { path: '/plaza', name: 'plaza', component: PlazaView },
    { path: '/legal/:docType(terms|privacy)', name: 'legal-content', component: LegalContentView, meta: { public: true } },
    { path: '/legal-consent', name: 'legal-consent', component: LegalConsentView },
  ],
});

router.beforeEach(async (to) => {
  const { ensureAuthLoaded, isAuthenticated, legalStatus } = useAuth();
  await ensureAuthLoaded();

  if (to.meta.public) {
    if (to.name === 'login' && isAuthenticated.value && !legalStatus.value?.needsReconsent) {
      return { name: 'HomeView' };
    }
    return true;
  }

  if (!isAuthenticated.value) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    };
  }

  if (legalStatus.value?.needsReconsent) {
    return {
      name: 'login',
      query: { redirect: to.fullPath, reconsent: '1' },
    };
  }

  if (to.name === 'practice' || to.name === 'review-practice') {
    try {
      const quota = await getPracticeQuotaStatus();
      if (quota.dailyQuotaEnabled && quota.exceeded) {
        showPracticeQuotaBlockModal(quota.message || undefined);
        return false;
      }
    } catch (error: any) {
      const status = Number(error?.response?.status || 0);
      const message = String(error?.response?.data?.message || error?.message || '');
      if (status === 401 || /未登录|登录已失效|其他设备登录/.test(message)) {
        // 401 交给全局 http 拦截器弹“登录失效”并跳转；这里阻断导航即可。
        return false;
      }
      if (status === 403 || /练习时长上限|每日练习时长|今日已用尽|开通VIP/.test(message)) {
        showPracticeQuotaBlockModal(message || undefined);
        return false;
      }
    }
  }

  return true;
});

export default router;
