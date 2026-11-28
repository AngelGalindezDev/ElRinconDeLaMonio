import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://elrincondelamono.pages.dev',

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
});