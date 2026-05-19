import { createRouter, createWebHistory } from 'vue-router';
import AdminShell from '@/layouts/AdminShell.vue';
import { useAuthStore } from '@/stores/auth';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/pages/LoginPage.vue'),
      meta: { title: '登录', requiresAuth: false },
    },
    {
      path: '/',
      component: AdminShell,
      redirect: '/dashboard',
      meta: { requiresAuth: true },
      children: [
        { path: 'dashboard', name: 'dashboard', component: () => import('@/pages/DashboardPage.vue'), meta: { title: '仪表盘' } },
        { path: 'courses', name: 'courses', component: () => import('@/pages/CoursesPage.vue'), meta: { title: '课程管理' } },
        { path: 'course-import', name: 'course-import', component: () => import('@/pages/CourseImportPage.vue'), meta: { title: '课程导入' } },
        { path: 'daily-quotes', name: 'daily-quotes', component: () => import('@/pages/DailyQuotesPage.vue'), meta: { title: '每日金句' } },
        { path: 'legal-documents', name: 'legal-documents', component: () => import('@/pages/LegalDocumentsPage.vue'), meta: { title: '协议管理' } },
        { path: 'review-book', name: 'review-book-admin', component: () => import('@/pages/ReviewBookPage.vue'), meta: { title: '复习池管理', wide: true } },
        { path: 'categories', name: 'categories', component: () => import('@/pages/CategoriesPage.vue'), meta: { title: '分类管理' } },
        { path: 'users', name: 'users', component: () => import('@/pages/UsersPage.vue'), meta: { title: '用户管理', wide: true } },
        { path: 'studio', name: 'studio', component: () => import('@/pages/studio/StudioCoursesPage.vue'), meta: { title: '课程一体化', wide: true } },
        {
          path: 'studio/courses/:coursePublicId',
          name: 'studio-course',
          component: () => import('@/pages/studio/StudioChaptersPage.vue'),
          meta: { title: '章节工作台', wide: true },
        },
        {
          path: 'studio/courses/:coursePublicId/chapters/:chapterPublicId',
          name: 'studio-chapter',
          component: () => import('@/pages/studio/StudioChapterEditorPage.vue'),
          meta: { title: '句子工作台', wide: true, hideTopTitle: true },
        },
      ],
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.ensureLoaded();

  if (to.meta.requiresAuth === false) {
    if (auth.isAuthenticated) return { name: 'dashboard' };
    return true;
  }

  if (!auth.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } };
  return true;
});

export default router;
