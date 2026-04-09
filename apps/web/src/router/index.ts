import { createRouter, createWebHistory } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import HomeView from '../views/HomeView.vue';
import MineView from '../views/MineView.vue';
import CourseView from '../views/CourseView.vue';
import PlazaCourseView from '../views/PlazaCourseView.vue';
import PracticeView from '../views/PracticeView.vue';
import SettingsView from '../views/SettingsView.vue';
import PlazaView from '../views/PlazaView.vue';
import AuthView from '../views/AuthView.vue';
import ReviewBookView from '../views/ReviewBookView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/auth', name: 'auth', component: AuthView, meta: { public: true } },
    { path: '/', redirect: '/home' },
    { path: '/home', name: 'HomeView', component: HomeView },
    { path: '/mine', name: 'mine', component: MineView },
    {
      path: '/course/:courseId',
      redirect: (to) => ({
        name: to.query.source === 'plaza' ? 'course-plaza' : 'course-mine',
        params: to.params,
      }),
    },
    { path: '/mine/course/:courseId', name: 'course-mine', component: CourseView },
    { path: '/plaza/course/:courseId', name: 'course-plaza', component: PlazaCourseView },
    { path: '/practice/:chapterId', name: 'practice', component: PracticeView },
    { path: '/settings', name: 'settings', component: SettingsView },
    { path: '/review-book', name: 'review-book', component: ReviewBookView },
    { path: '/plaza', name: 'plaza', component: PlazaView },
  ],
});

router.beforeEach(async (to) => {
  const { ensureAuthLoaded, isAuthenticated } = useAuth();
  await ensureAuthLoaded();

  if (to.meta.public) {
    if (to.name === 'auth' && isAuthenticated.value) {
      return { name: 'HomeView' };
    }
    return true;
  }

  if (!isAuthenticated.value) {
    return {
      name: 'auth',
      query: { redirect: to.fullPath },
    };
  }

  return true;
});

export default router;
