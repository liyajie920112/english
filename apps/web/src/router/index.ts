import { createRouter, createWebHistory } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import HomeView from '../views/home/HomeView.vue';
import MineView from '../views/mine/MineView.vue';
import CourseView from '../views/mine/CourseView.vue';
import PlazaCourseView from '../views/plaza/PlazaCourseView.vue';
import PracticeView from '../views/practice/PracticeView.vue';
import SettingsView from '../views/settings/SettingsView.vue';
import PlazaView from '../views/plaza/PlazaView.vue';
import AuthView from '../views/auth/AuthView.vue';
import ReviewBookView from '../views/review/ReviewBookView.vue';
import ProfileView from '../views/profile/ProfileView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: AuthView, meta: { public: true } },
    { path: '/auth', redirect: (to) => ({ name: 'login', query: to.query }) },
    { path: '/', redirect: '/home' },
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
    { path: '/plaza', name: 'plaza', component: PlazaView },
  ],
});

router.beforeEach(async (to) => {
  const { ensureAuthLoaded, isAuthenticated } = useAuth();
  await ensureAuthLoaded();

  if (to.meta.public) {
    if (to.name === 'login' && isAuthenticated.value) {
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

  return true;
});

export default router;
