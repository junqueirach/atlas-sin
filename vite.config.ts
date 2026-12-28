import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
import { site } from './src/site.config.ts';

const LANGS = ['pt', 'en', 'es'] as const;
const LOCALE = { pt: 'pt-BR', en: 'en', es: 'es' };
const root = import.meta.dirname;
// "/" for a domain of its own, "/repository/" for GitHub Pages.
const base = process.env.BASE_PATH ?? '/';
const url = (process.env.SITE_URL ?? site.url).replace(/\/$/, '');

/** Gives each language page its title, description and hreflang links. */
function pages(): Plugin[] {
  const langOf = (path: string) => LANGS.find(l => path.startsWith(`/${l}/`));
  return [{
    name: 'language-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const lang = langOf(ctx.path);
        if (!lang) return html.replaceAll('%NAME%', site.name);
        const text = JSON.parse(readFileSync(resolve(root, `src/i18n/${lang}.json`), 'utf8'));
        return html
          .replaceAll('%TITLE%', `${site.name}: ${text['site.tagline']}`)
          .replaceAll('%DESCRIPTION%', text['site.description']);
      },
    },
  }, {
    // After bundling: Vite would otherwise take these addresses for files.
    name: 'language-links',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const link = (code: string, l: string) => `<link rel="alternate" hreflang="${code}" href="${url}${base}${l}/">`;
        return html.replace('<!--links-->', [...LANGS.map(l => link(LOCALE[l], l)), link('x-default', 'pt')].join('\n    '));
      },
    },
  }];
}

/** "/pt" goes to "/pt/", as GitHub Pages does by itself. For the local servers only. */
function slash(): Plugin {
  const add = (server: { middlewares: { use(fn: (req: { url?: string }, res: import('node:http').ServerResponse, next: () => void) => void): unknown } }) => {
    server.middlewares.use((req, res, next) => {
      const [path = '', query] = (req.url ?? '').split('?');
      if (!LANGS.some(l => path === `${base}${l}` || path === `/${l}`)) return next();
      res.writeHead(302, { location: `${base}${path.split('/').pop()}/${query ? `?${query}` : ''}` }).end();
    });
  };
  return { name: 'language-slash', configureServer: add, configurePreviewServer: add };
}

export default defineConfig({
  base,
  appType: 'mpa',
  plugins: [slash(), pages(), svelte()],
  build: {
    target: 'es2022',
    rollupOptions: { input: { root: resolve(root, 'index.html'), ...Object.fromEntries(LANGS.map(l => [l, resolve(root, l, 'index.html')])) } },
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);
