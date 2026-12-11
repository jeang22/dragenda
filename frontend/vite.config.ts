import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_DEV_API_TARGET || 'http://localhost:5053';
  const stripConsole = mode === 'production' && env.VITE_KEEP_CONSOLE !== 'true';

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        // O manifesto do app é o /manifest-studiotime.json (linkado no index.html)
        manifest: false,
        includeAssets: ['favicon.png', 'favicon-32.png', 'pwa/apple-touch-icon-180.png', 'pwa/studiotime-192.png', 'pwa/studiotime-512.png'],
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          // Navegação SPA offline-first apenas para o shell; a API nunca é cacheada.
          // O site público vem sempre da rede: o servidor monta o HTML com a cor de cada estúdio.
          navigateFallbackDenylist: [/^\/api\//, /^\/(agenda|agendar|barber|barbearia|studio)\/[^/]+\/?$/],
          runtimeCaching: [
            {
              urlPattern: ({ url }: any) => url?.pathname?.startsWith('/api/'),
              handler: 'NetworkOnly',
              options: { cacheName: 'studiotime:api-bypass' },
            },
          ] as any,
        },
      }),
    ],

    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },

    server: {
      host: true,
      port: 5173,
      fs: {
        allow: [
          fileURLToPath(new URL('./', import.meta.url)),
          fileURLToPath(new URL('../design-system', import.meta.url)),
        ],
      },
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true, secure: false },
      },
    },

    esbuild: {
      drop: stripConsole ? ['console', 'debugger'] : [],
    },

    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 700,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return;
            if (id.includes('pdf-lib')) return 'pdf';
            if (id.includes('recharts') || id.includes('d3-')) return 'charts';
            if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) return 'react';
          },
        },
      },
    },
  };
});
