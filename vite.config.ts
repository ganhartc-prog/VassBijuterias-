import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

type VassAppTarget = 'unified' | 'store' | 'admin';

function resolveBuildTarget(): VassAppTarget {
  const raw = process.env.VITE_APP_TARGET;
  if (raw === 'store' || raw === 'admin') {
    return raw;
  }
  return 'unified';
}

export default defineConfig(() => {
  const appTarget = resolveBuildTarget();
  const outDir =
    appTarget === 'store' ? 'dist-store' : appTarget === 'admin' ? 'dist-admin' : 'dist';
  const isAdminBuild = appTarget === 'admin';
  const isStoreBuild = appTarget === 'store';

  return {
    define: {
      'import.meta.env.VITE_APP_TARGET': JSON.stringify(appTarget),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        selfDestroying: isAdminBuild,
        includeAssets: isAdminBuild ? ['icon.svg', 'apple-touch-icon.png'] : undefined,
        manifest: isAdminBuild
          ? false
          : {
              id: '/',
              name: 'VASS-ACESSÓRIOS — Elegância em cada detalhe',
              short_name: 'VASS',
              description:
                'Boutique digital de bijuterias e acessórios femininos em Caála, Huambo, Angola.',
              lang: 'pt-AO',
              theme_color: '#11100F',
              background_color: '#FAF5EF',
              display: 'standalone',
              orientation: 'portrait-primary',
              scope: '/',
              start_url: '/',
              categories: ['shopping', 'fashion', 'lifestyle'],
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
              ],
            },
        workbox: isAdminBuild
          ? undefined
          : {
              globPatterns: [
                'assets/*.{js,css}',
                'index.html',
                'icon.svg',
                'apple-touch-icon.png',
                'offline.html',
              ],
              globIgnores: ['**/AdminPage-*.js', '**/aistudio/**', '**/uploads/**'],
              maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
              skipWaiting: true,
              clientsClaim: true,
              cleanupOutdatedCaches: true,
              navigateFallback: '/index.html',
              navigateFallbackDenylist: [
                /^\/api\//,
                /^\/admin/,
                /^\/uploads\//,
                /^\/assets\//,
                /^\/src\/assets\//,
                /\/[^/]+\.[a-z0-9]+$/i,
              ],
              runtimeCaching: [
                {
                  urlPattern: ({url}) =>
                    url.pathname.startsWith('/api/') ||
                    url.pathname === '/admin' ||
                    url.pathname.startsWith('/admin/'),
                  handler: 'NetworkOnly',
                },
                {
                  urlPattern: /^https:\/\/(identitytoolkit|securetoken|firestore)\.googleapis\.com\/.*/i,
                  handler: 'NetworkOnly',
                },
                {
                  urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'vass-google-fonts',
                    expiration: {
                      maxEntries: 16,
                      maxAgeSeconds: 60 * 60 * 24 * 365,
                    },
                    cacheableResponse: {
                      statuses: [0, 200],
                    },
                  },
                },
                {
                  urlPattern: ({request, url}) =>
                    request.destination === 'image' &&
                    (url.pathname.startsWith('/src/assets/') || url.pathname.startsWith('/assets/')),
                  handler: 'StaleWhileRevalidate',
                  options: {
                    cacheName: 'vass-editorial-images',
                    expiration: {
                      maxEntries: 80,
                      maxAgeSeconds: 60 * 60 * 24 * 30,
                    },
                  },
                },
              ],
            },
        devOptions: {
          // Dev SW registration uses import.meta.hot.send over HMR WebSocket, which is disabled here.
          // Production builds generate manifest.webmanifest and sw.js cleanly in the output folder.
          enabled: false,
        },
      }),
      {
        name: 'vass-target-html-and-cloudflare-assets',
        apply: 'build',
        transformIndexHtml(html: string): string {
          if (isAdminBuild) {
            return html
              .replace(
                /<title>[\s\S]*?<\/title>/i,
                '<title>Painel Administrativo — VASS-ACESSÓRIOS</title>',
              )
              .replace(
                /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
                '<meta name="robots" content="noindex, nofollow" />',
              )
              .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
          }
          if (isStoreBuild) {
            const rawStorefrontUrl = process.env.VITE_STOREFRONT_URL?.trim();
            if (rawStorefrontUrl && /^https?:\/\//i.test(rawStorefrontUrl)) {
              const normalizedOrigin = rawStorefrontUrl.replace(/\/+$/, '');
              return html.replace(
                /https:\/\/ais-pre-z2scuw4kixwc7kvaizzahi-528042541265\.europe-west3\.run\.app/g,
                normalizedOrigin,
              );
            }
          }
          return html;
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const targetDistDir = path.resolve(import.meta.dirname, outDir);
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(targetDistDir, 'src/assets');
          if (fs.existsSync(targetDistDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          if (appTarget === 'unified') {
            const cfHeaders = path.resolve(import.meta.dirname, 'cloudflare/store/_headers');
            if (fs.existsSync(cfHeaders)) {
              fs.copyFileSync(cfHeaders, path.join(targetDistDir, '_headers'));
            }
          }

          if (isStoreBuild) {
            const cfHeaders = path.resolve(import.meta.dirname, 'cloudflare/store/_headers');
            if (fs.existsSync(cfHeaders)) {
              fs.copyFileSync(cfHeaders, path.join(targetDistDir, '_headers'));
            }
            const rawStorefrontUrl = process.env.VITE_STOREFRONT_URL?.trim();
            const normalizedOrigin =
              rawStorefrontUrl && /^https?:\/\//i.test(rawStorefrontUrl)
                ? rawStorefrontUrl.replace(/\/+$/, '')
                : '';

            const robotsLines = [
              'User-agent: *',
              'Allow: /',
              'Disallow: /admin',
              'Disallow: /admin/',
              'Disallow: /api/',
            ];
            if (normalizedOrigin) {
              robotsLines.push('', `Sitemap: ${normalizedOrigin}/sitemap.xml`);
            }
            robotsLines.push('');
            fs.writeFileSync(
              path.join(targetDistDir, 'robots.txt'),
              robotsLines.join('\n'),
              'utf-8',
            );

            const sitemapSrc = path.join(targetDistDir, 'sitemap.xml');
            if (normalizedOrigin && fs.existsSync(sitemapSrc)) {
              const updatedSitemap = fs
                .readFileSync(sitemapSrc, 'utf-8')
                .replace(
                  /https:\/\/ais-pre-z2scuw4kixwc7kvaizzahi-528042541265\.europe-west3\.run\.app/g,
                  normalizedOrigin,
                );
              fs.writeFileSync(sitemapSrc, updatedSitemap, 'utf-8');
            }
          } else if (isAdminBuild) {
            const cfHeaders = path.resolve(import.meta.dirname, 'cloudflare/admin/_headers');
            if (fs.existsSync(cfHeaders)) {
              fs.copyFileSync(cfHeaders, path.join(targetDistDir, '_headers'));
            }
            fs.writeFileSync(
              path.join(targetDistDir, 'robots.txt'),
              ['User-agent: *', 'Disallow: /', ''].join('\n'),
              'utf-8',
            );
            const adminSitemap = path.join(targetDistDir, 'sitemap.xml');
            if (fs.existsSync(adminSitemap)) {
              fs.rmSync(adminSitemap, {force: true});
            }
            const offlineHtml = path.join(targetDistDir, 'offline.html');
            if (fs.existsSync(offlineHtml)) {
              fs.rmSync(offlineHtml, {force: true});
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      outDir,
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          manualChunks(id: string) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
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
