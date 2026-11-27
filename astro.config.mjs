import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://elrincondelamono.com.ar',
  integrations: [react()],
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
