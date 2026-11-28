import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://elrincondelamono.rincon-mono.workers.dev',

  integrations: [
    react(),
    sitemap({ filter: (page) => !/\/(panel|admin)\/?$/.test(page) }),
  ],

  build: { inlineStylesheets: 'auto' },

  vite: {
    preview: { allowedHosts: true },
    server: { allowedHosts: true },
  },

  redirects: {
    '/': '/home/',
    '/admin': '/panel',
  },

  adapter: cloudflare(),
});