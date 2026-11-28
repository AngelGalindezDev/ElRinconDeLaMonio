import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://elrincondelamono.com.ar',
  integrations: [
    react(),
    sitemap({ filter: (page) => !/\/(panel|admin|home)\/?$/.test(page) }),
  ],
  build: { inlineStylesheets: 'auto' },
  vite: {
    preview: { allowedHosts: true },
    server: { allowedHosts: true },
  },
  redirects: {
    '/home': '/',
    '/admin': '/panel',
  },
});
