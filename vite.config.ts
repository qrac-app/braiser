import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { defineConfig } from 'vite';
import tsConfigPaths from 'vite-tsconfig-paths';
import tailwindcss from '@tailwindcss/vite';
import viteReact from '@vitejs/plugin-react';
import { wrapVinxiConfigWithSentry } from '@sentry/tanstackstart-react';

const config = defineConfig({
  server: {
    port: 3000,
  },
  ssr: {
    // Process these packages during SSR to handle CSS imports properly
    // This prevents ERR_UNKNOWN_FILE_EXTENSION errors when rehype-katex imports CSS
    noExternal: ['streamdown', 'rehype-katex', 'remark-math', 'katex'],
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({
      projects: ['./tsconfig.json'],
    }),
    tanstackStart(),
    viteReact(),
  ],
});

export default wrapVinxiConfigWithSentry(config, {
  org: 'dan-kollar',
  project: 'braiser',
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
});
