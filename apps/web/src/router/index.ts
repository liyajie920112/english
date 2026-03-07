import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import CourseView from '../views/CourseView.vue';
import PracticeView from '../views/PracticeView.vue';
import SettingsView from '../views/SettingsView.vue';
import PlazaView from '../views/PlazaView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/course/:courseId', name: 'course', component: CourseView },
    { path: '/practice/:chapterId', name: 'practice', component: PracticeView },
    { path: '/settings', name: 'settings', component: SettingsView },
    { path: '/plaza', name: 'plaza', component: PlazaView },
  ],
});

export default router;
