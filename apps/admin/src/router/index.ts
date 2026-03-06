import { createRouter, createWebHistory } from 'vue-router';
import AdminLayout from '../layouts/AdminLayout.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: AdminLayout,
      redirect: '/dashboard',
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
      ],
    },
  ],
});

export default router;
