import { createRouter, createWebHistory } from 'vue-router';
import { useStudioAuth } from '../composables/useStudioAuth';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'studio-login',
      component: () => import('../views/LoginView.vue'),
      meta: { requiresAuth: false, title: '智能编辑台登录' },
    },
    {
      path: '/',
      redirect: '/drafts',
      meta: { requiresAuth: true },
    },
    {
      path: '/drafts',
      name: 'studio-drafts',
      component: () => import('../views/DraftCoursesOverviewView.vue'),
      meta: { requiresAuth: true, title: '草稿课程总览' },
    },
    {
      path: '/drafts/:draftCourseId',
      name: 'studio-editor',
      component: () => import('../views/DraftCourseEditorView.vue'),
      meta: { requiresAuth: true, title: '课程智能编辑' },
    },
    {
      path: '/drafts/:draftCourseId/publish',
      name: 'studio-publish',
      component: () => import('../views/PublishPreviewView.vue'),
      meta: { requiresAuth: true, title: '发布预览' },
    },
  ],
});

router.beforeEach(async (to) => {
  const { ensureAuthLoaded, isAuthenticated } = useStudioAuth();
  await ensureAuthLoaded();

  if (to.meta.requiresAuth === false) {
    if (isAuthenticated.value) {
      return { name: 'studio-drafts' };
    }
    return true;
  }

  if (!isAuthenticated.value) {
    return { name: 'studio-login', query: { redirect: to.fullPath } };
  }

  return true;
});

export default router;
