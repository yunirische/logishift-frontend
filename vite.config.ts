import { requireEffectiveDate } from './src/config/commercialV2EffectiveDate';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { workboxConfig } from './pwa-workbox.config';

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_COMMERCIAL_V2_');
    const date = env.VITE_COMMERCIAL_V2_EFFECTIVE_DATE;
    if (env.VITE_COMMERCIAL_V2_TRIAL_ENABLED === 'true' || date) {
      requireEffectiveDate(date);
    }
  }

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['favicon.png', 'apple-touch-icon.png'],
        workbox: workboxConfig,
        manifest: {
          name: 'LogiShift',
          short_name: 'LogiShift',
          description: 'LogiShift - контроль смен, техники и объектов',
          theme_color: '#041627',
          background_color: '#f7f9fc',
          display: 'standalone',
          orientation: 'portrait',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        }
      })
    ],
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      clearMocks: true,
      globals: true,
    },
    server: {
      host: true,
      port: 5173
    }
  };
});
