import { VueQueryPlugin } from '@tanstack/vue-query';
import naive from 'naive-ui';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './styles/base.css';

const app = createApp(App);

app.use(createPinia());
app.use(VueQueryPlugin, {
  queryClientConfig: {
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 30_000,
      },
    },
  },
});
app.use(router);
app.use(naive);
app.mount('#app');
