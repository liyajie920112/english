import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/base.css';
import { initTheme } from './composables/useTheme';
import { initFontPreference } from './composables/useFontPreference';

initTheme();
initFontPreference();
createApp(App).use(createPinia()).use(router).mount('#app');
