import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import { cacheCompleteVoice } from './src/utils/offlinePack.ts';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Don Don HSK — Học tiếng Trung từ HSK 1 đến HSK 6',
          short_name: 'Don Don HSK',
          description:
            'Nền tảng học tiếng Trung HSK 1–6, luyện viết chữ Hán ô Mễ Tự Cách, ôn tập Flashcard SRS ngoại tuyến và quản lý lớp học.',
          theme_color: '#FAF7F2',
          background_color: '#FAF7F2',
          display: 'standalone',
          orientation: 'portrait',
          scope: '/',
          start_url: '/hoc',
          lang: 'vi',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
          categories: ['education', 'books'],
          shortcuts: [
            {
              name: 'Tra từ điển',
              short_name: 'Từ điển',
              description: 'Tra từ Trung – Việt, pinyin, Hán Việt và thứ tự nét',
              url: '/tu-dien',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Luyện thi HSK',
              short_name: 'Luyện đề',
              description: 'Làm đề mô phỏng và bài luyện kỹ năng HSK 1–6',
              url: '/luyen-tap',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Ôn Flashcard SRS',
              short_name: 'Flashcard',
              description: 'Ôn tập từ vựng ngắt quãng theo lịch SM-2',
              url: '/flashcard',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Luyện nghe nói Shadowing',
              short_name: 'Shadowing',
              description: 'Luyện đọc theo câu và hội thoại tiếng Trung',
              url: '/shadowing',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          // Bấm thông báo nhắc giữ chuỗi thì mở lại ứng dụng (src/utils/streakReminder.ts).
          importScripts: ['/streak-reminder-sw.js'],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,jpg,jpeg,woff2,webmanifest}'],
          // Cache large optional resources on demand, including only pictures the learner visits.
          globIgnores: [
            '**/vendor-vision-*.js',
            '**/hanzi-lookup-*.woff2',
            '**/hskDictionary-*.json', '**/dictionaryWorker-*.js',
            'og-image.png', 'og-image.svg', 'brand/study-landscape.webp',
            'illustrations/**/*.webp', 'illustrations/**/*.svg',
            // Ship small character posters for the six offline city dialogues.
            'models/!(waiter|police|student|teacher|journalist).webp', '**/stage-*.js', '**/vendor-three-*.js',
            '**/ClassroomManager-*.js', '**/LiveTeachingToolkit-*.js', '**/YouTubeOpenQuizHub-*.js',
            // The exam shelf and flashcards must open from installed shortcuts before their first visit.
            '**/StudentAssignmentArena-*.js',
            '**/vendor-exam-pdf-*.js',
            '**/tesseract-core*.js', '**/worker.min-*.js', '**/chi_sim*.gz',
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/voices\//, /^\/api\//, /^\/hanzi-data\//, /^\/dict\//, /^\/vision\//, /^\/healthz(?:\/|$)/,
            /^\/(?:sitemap\.xml|robots\.txt|manifest\.webmanifest)(?:\?|$)/,
          ],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.origin === self.location.origin &&
                /^\/assets\/(?:ClassroomManager|LiveTeachingToolkit|YouTubeOpenQuizHub|StudentAssignmentArena|vendor-exam-pdf)-[\w-]+\.js$/.test(url.pathname),
              handler: 'CacheFirst',
              options: { cacheName: 'dondon-optional-tools', expiration: { maxEntries: 16 } },
            },
            {
              // On-device object lookup downloads TensorFlow.js and MobileNet once, then reuses them offline.
              urlPattern: ({ url }) => url.origin === self.location.origin &&
                (/^\/assets\/vendor-vision-[\w-]+\.js$/.test(url.pathname) ||
                  /^\/vision\/mobilenet-050\.(?:json|bin)$/.test(url.pathname)),
              handler: 'CacheFirst',
              options: {
                cacheName: 'dondon-optional-vision',
                expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 90 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // OfflinePack stores whole MP3s. Browsers can request a byte range for playback.
              urlPattern: ({ url }) => url.origin === self.location.origin &&
                /^\/voices\/(?:scenes|xiaoxiao|yunxi)\/[\w-]+\.mp3$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'dondon-voices-v1', rangeRequests: true,
                plugins: [{ cacheWillUpdate: cacheCompleteVoice }],
              },
            },
            {
              // Never cache authenticated or private API endpoints in Service Worker CacheStorage.
              // (Workbox tests a RegExp against the full URL, so match on pathname.)
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/api\/(?!hanzi\/char\/)/i.test(url.pathname),
              handler: 'NetworkOnly',
            },
            {
              // Stroke data: same-origin route, or the jsDelivr copy used on static hosting
              urlPattern: ({ url }) =>
                (url.origin === self.location.origin &&
                  /^\/(hanzi-data\/.+\.json|api\/hanzi\/char\/.+)$/i.test(url.pathname)) ||
                (url.hostname === 'cdn.jsdelivr.net' &&
                  url.pathname.startsWith('/npm/hanzi-writer-data@')),
              handler: 'CacheFirst',
              options: {
                cacheName: 'hanzi-stroke-data-cache',
                expiration: {
                  maxEntries: 1500,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Kho từ điển & worker tra từ: lưu lại sau lần tra đầu để lần sau mở ngay cả khi offline.
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /\/assets\/(?:hskDictionary-[^/]+\.json|(?:dictionaryWorker|tesseract-core[^/]*|worker\.min)-[^/]+\.js|ocr-[^/]+\/chi_sim\.traineddata\.gz)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'hsk-dictionary-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 180 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Only install the 3D viewer and scenes the learner actually visits.
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/(?:models\/[\w-]+\.glb|assets\/(?:stage|vendor-three)-[\w-]+\.js)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'dondon-3d',
                expiration: { maxEntries: 180, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin && /^\/(?:illustrations|models)\/.+\.webp$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'vocab-illustrations-cache',
                expiration: {
                  maxEntries: 360,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Starter and lesson faces are precached. Fetch other Hanzi only when displayed.
              urlPattern: ({ url }) => url.origin === self.location.origin &&
                /^\/assets\/hanzi-lookup-[\w-]+\.woff2$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'dondon-hanzi-fonts-v1',
                expiration: {
                  maxEntries: 32,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    // Kho từ điển là JSON lớn: JSON.parse nhanh hơn nhiều so với đọc object
    // literal trong JS, nên đặt stringify cho mọi file JSON.
    json: {
      stringify: true,
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'react-router', 'react-router-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-router',
        'react-router-dom',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'firebase/app-check',
      ],
    },
    build: {
      sourcemap: false,
      rolldownOptions: {
        output: {
          // Tesseract appends the language filename, so version the directory instead.
          assetFileNames: (asset) => asset.names.includes('chi_sim.traineddata.gz')
            ? 'assets/ocr-[hash]/[name][extname]'
            : 'assets/[name]-[hash][extname]',
          manualChunks(moduleId) {
            if (moduleId.includes('/node_modules/@tensorflow/')) return 'vendor-vision';
            if (moduleId.includes('node_modules')) {
              // Only the exam PDF exporter needs this library. Its default
              // "es" filename was ambiguous and forced a download on every PWA install.
              if (/\/node_modules\/(?:@pdf-lib|pdf-lib)\//.test(moduleId)) return 'vendor-exam-pdf';
              if (moduleId.endsWith('/three/build/three.core.js')) return 'vendor-three';
              if (
                moduleId.includes('@firebase/firestore') ||
                moduleId.includes('firebase/firestore')
              ) {
                return 'vendor-firebase-firestore';
              }
              if (
                moduleId.includes('firebase') ||
                moduleId.includes('@firebase')
              ) {
                return 'vendor-firebase-core';
              }
              if (moduleId.includes('lucide-react')) {
                return 'vendor-icons';
              }
              if (moduleId.includes('react-router')) {
                return 'vendor-router';
              }
              if (
                moduleId.includes('react-dom') ||
                moduleId.includes('/react/') ||
                moduleId.includes('scheduler')
              ) {
                return 'vendor-react';
              }
              return undefined; // let Vite split remaining libs per importer (avoids one 700 kB catch-all)
            }
            if (moduleId.includes('/src/data/chineseData')) {
              return 'hsk-vocab-data';
            }
            if (
              moduleId.includes('/src/utils/chineseEngine') ||
              moduleId.includes('/src/utils/hsk3Engine') ||
              moduleId.includes('/src/utils/hskStudyHelpers')
            ) {
              return 'hsk-engine';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
