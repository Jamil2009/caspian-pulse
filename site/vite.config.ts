import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Content-Security-Policy for the built site (GitHub Pages cannot send headers, so it goes in
 * a meta tag). Everything comes from this origin: pictures, data and fonts are self-hosted,
 * no map tiles, no CDN. The one exception is the ideas wall's database, allowed only when it
 * is configured. Not applied in development, where Vite injects inline scripts.
 */
function csp(ideasOrigin: string | null): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    `connect-src 'self'${ideasOrigin ? ` ${ideasOrigin}` : ''}`,
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

const contentSecurityPolicy = (policy: string): Plugin => ({
  name: 'caspian-pulse-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
    ),
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const ideasOrigin = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : null;
  return {
    base: './',
    plugins: [react(), contentSecurityPolicy(csp(ideasOrigin))],
    // Never inline assets as data: URLs: the security policy only allows files from this site.
    build: { target: 'es2022', sourcemap: true, assetsInlineLimit: 0 },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
