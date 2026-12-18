// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import mapEditor from './scripts/map-editor.mjs';
import rehypeContentLinks from './src/lib/markdown-links.mjs';

// https://astro.build/config
export default defineConfig({
  site: 'https://euriscolabs.com',
  integrations: [react(), mdx(), sitemap()],
  // Old URLs of pages that moved when their project got its own repo
  redirects: {
    '/projects/full-spectrum-therapy-lamp': '/projects/desk-lamp/full-spectrum-therapy-lamp',
    '/projects/full-spectrum-therapy-lamp/storyboard': '/projects/desk-lamp/full-spectrum-therapy-lamp/storyboard',
    '/projects/infrared-therapy-lamp': '/projects/desk-lamp/infrared-therapy-lamp',
    '/projects/kitchen-labs': '/projects/kitchen-lab',
    '/projects/storage-phonecase': '/projects/modular-mobile-device/storage-phonecase',
    '/projects/motor-driven-resistance-trainer': '/projects/portable-gym/motor-driven-resistance-trainer',
    '/projects/leg-db-holder': '/projects/portable-gym/leg-db-holder',
    '/projects/cyberdeck': '/projects/modular-laptop',
    '/projects/lidar-bot': '/projects/cleaning-bot',
    '/projects/vacuuming-bot': '/projects/cleaning-bot',
    '/projects/mopping-for-vacuuming-bot': '/projects/cleaning-bot',
    '/projects/spill-cleaning-for-floor-cleaning-bot': '/projects/cleaning-bot',
    '/projects/carpet-cleaning-bot': '/projects/cleaning-bot',
  },
  markdown: {
    rehypePlugins: [
      [
        rehypeContentLinks,
        { rootDir: fileURLToPath(new URL('./src/pages', import.meta.url)) },
      ],
    ],
  },
  vite: {
    // mapEditor only registers dev-server middleware; it is inert in builds
    plugins: [tailwindcss(), mapEditor()]
  }
});
