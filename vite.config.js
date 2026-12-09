import path from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * `dist/version.json` (Phase 32): which build this is, so a post-deploy smoke
 * test can tell the new build from the old one still being served — a deploy
 * that silently failed otherwise passes every check. `RELEASE` is set by the
 * deploy workflow to the commit sha.
 */
const releaseId = () =>
  process.env.RELEASE ||
  // A static host that builds from git names the commit its own way.
  process.env.CF_PAGES_COMMIT_SHA ||
  process.env.COMMIT_REF || // Netlify
  process.env.VERCEL_GIT_COMMIT_SHA ||
  'dev';

function versionFile() {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ release: releaseId(), builtAt: new Date().toISOString() })}
`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), versionFile()],

  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },

  server: {
    port: 5173,
    // The app calls the API at a relative `/v1/...` path in every environment.
    // In dev that is proxied here, in production Cloudflare routes it — so no
    // build ever needs a hardcoded API host, and there is no CORS preflight.
    proxy: {
      '/v1': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: 'dist',
    /*
     * Security phase: no source maps in a production build. With them the
     * deployed site served the full original source — comments, structure and
     * all — to anyone who opened DevTools. An error tracker that needs them
     * should get them uploaded privately at build time, never served.
     */
    sourcemap: false,
    rollupOptions: {
      output: {
        // Keep the vendor core in its own long-cached chunk; the four route
        // trees are already split by React.lazy in src/App.jsx.
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query'],
        },
      },
    },
  },
});
