import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/base.css';
import { initTheme } from './composables/useTheme';
import { initFontPreference } from './composables/useFontPreference';
import { initWebSentry } from './lib/sentry';
import { initAgentationToolbar } from './lib/agentation';

initTheme();
initFontPreference();
const app = createApp(App);

initWebSentry(app, router);
void initAgentationToolbar();

app.use(createPinia()).use(router).mount('#app');
