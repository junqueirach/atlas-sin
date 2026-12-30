// The only place that knows the site's name, address and author. The version is in package.json.
export const site = {
  name: 'Atlas SIN',
  /** Absolute address without trailing slash, e.g. "https://example.org". Can be set with SITE_URL at build time. */
  url: '',
  /** Source code, and the place to report errors (/issues). */
  code: 'https://github.com/junqueirach/atlas-sin',
  author: { name: 'Luiz Junqueira', email: 'junqueira.ch@gmail.com', linkedin: 'https://www.linkedin.com/in/luizjunqueira/' },
} as const;
