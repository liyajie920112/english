import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import Components from 'unplugin-vue-components/vite';
import { NaiveUiResolver } from 'unplugin-vue-components/resolvers';

export default defineConfig({
  plugins: [
    vue(),
    Components({
      dts: 'src/components.d.ts',
      resolvers: [NaiveUiResolver()],
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/naive-ui/')) return 'vendor-naive-ui';
          if (id.includes('/@iconify/')) return 'vendor-iconify';
          if (id.includes('/@tanstack/')) return 'vendor-tanstack';
          if (id.includes('/vue-router/')) return 'vendor-vue-router';
          if (id.includes('/pinia/')) return 'vendor-pinia';
          if (id.includes('/vee-validate/')) return 'vendor-validate';
          if (id.includes('/axios/')) return 'vendor-axios';
          if (id.includes('/vue/') || id.includes('/@vue/')) return 'vendor-vue-core';
          return 'vendor-misc';
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5180,
  },
});
