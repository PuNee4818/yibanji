import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { validatePublicEnv } from './tools/public-env.mjs';

export default defineConfig({
  output: 'static',
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  adapter: process.env.VERCEL === '1' ? vercel() : node({ mode: 'standalone' }),
  trailingSlash: 'always',
  // 开发工具条会挡住页面底部的播放/操作区，本地预览时关掉
  devToolbar: { enabled: false },
  vite: { build: { sourcemap: false } },
  integrations: [
    {
      name: 'validate-public-configuration',
      hooks: {
        'astro:build:start': () =>
          validatePublicEnv(loadEnv('production', process.cwd(), 'PUBLIC_')),
      },
    },
  ],
});
