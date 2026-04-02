import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { sentryVitePlugin } from '@sentry/vite-plugin';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const release = env.VITE_APP_RELEASE || process.env.npm_package_version || 'web-dev';
  const shouldUploadSourcemaps = Boolean(env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT);

  return {
    plugins: [
      vue(),
      tailwindcss(),
      ...(shouldUploadSourcemaps
        ? [
            sentryVitePlugin({
              authToken: env.SENTRY_AUTH_TOKEN,
              org: env.SENTRY_ORG,
              project: env.SENTRY_PROJECT,
              release: { name: release },
              sourcemaps: {
                assets: './dist/**',
              },
            }),
          ]
        : []),
    ],
    define: {
      __APP_VERSION__: JSON.stringify(release),
    },
    server: {
      port: 5179,
    },
  };
});
