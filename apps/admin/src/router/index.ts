import { createRouter, createWebHistory } from 'vue-router';
import { useAdminAuth } from '../composables/useAdminAuth';
import AdminLayout from '../layouts/AdminLayout.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'admin-login',
      component: () => import('../views/LoginView.vue'),
      meta: { title: '后台登录', requiresAuth: false },
    },
    {
      path: '/',
      component: AdminLayout,
      redirect: '/dashboard',
      meta: { requiresAuth: true },
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('../views/DashboardView.vue'),
          meta: { title: '仪表盘' },
        },
        {
          path: 'users',
          name: 'users',
          component: () => import('../views/UsersPanel.vue'),
          meta: { title: '用户管理' },
        },
        {
          path: 'courses',
          name: 'courses',
          component: () => import('../views/CoursesPanel.vue'),
          meta: { title: '课程管理' },
        },
        {
          path: 'course-categories',
          name: 'course-categories',
          component: () => import('../views/CourseCategoriesPanel.vue'),
          meta: { title: '分类管理' },
        },
        {
          path: 'chapters',
          name: 'chapters',
          component: () => import('../views/ChaptersPanel.vue'),
          meta: { title: '章节管理' },
        },
        {
          path: 'sentences',
          name: 'sentences',
          component: () => import('../views/SentencesPanel.vue'),
          meta: { title: '句子管理' },
        },
        {
          path: 'course-studio',
          name: 'course-studio',
          component: () => import('../views/course-studio/CourseStudioCoursesView.vue'),
          meta: { title: '课程一体化' },
        },
        {
          path: 'course-studio/:courseId',
          name: 'course-studio-course',
          component: () => import('../views/course-studio/CourseStudioChaptersView.vue'),
          meta: { title: '课程一体化' },
        },
        {
          path: 'course-studio/:courseId/chapters/:chapterId',
          name: 'course-studio-chapter',
          component: () => import('../views/course-studio/CourseStudioChapterWorkspaceView.vue'),
          meta: { title: '课程一体化' },
        },
      ],
    },
  ],
});

router.beforeEach(async (to) => {
  const { ensureAuthLoaded, isAuthenticated } = useAdminAuth();
  await ensureAuthLoaded();

  if (to.meta.requiresAuth === false) {
    if (isAuthenticated.value) {
      return { name: 'dashboard' };
    }
    return true;
  }

  if (!isAuthenticated.value) {
    return { name: 'admin-login', query: { redirect: to.fullPath } };
  }

  return true;
});

export default router;
