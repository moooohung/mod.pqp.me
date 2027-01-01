// Puts each page together from the design's shell, its body and the mod data.
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { MODS, type ModId } from '../src/data/mods';
import { ko } from '../src/i18n/ko';

const read = (file: string): string => readFileSync(new URL(`../src/design/${file}`, import.meta.url), 'utf8');

const links = (id: ModId): string => MODS[id].links.map((l) => `<a href="${l.url}">${l.label}</a>`).join('');
const licence = (id: ModId): string => `<a href="${MODS[id].licence.url}">${MODS[id].licence.name}</a>`;
const wasm = (id: ModId): string => (MODS[id].wasm ? `<a href="${MODS[id].wasm}">WASM</a>` : '');
const mark = (id: ModId): string => `<svg class="k" viewBox="0 0 34 34" aria-hidden="true"><path d="${MODS[id].mark}"/></svg>`;
const go = (id: ModId): string =>
  `<a class="go" href="${MODS[id].url}"><span data-t="${id}"></span><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></i></a>`;

/** name plate next to a toy on the first page */
const tag = (id: ModId): string =>
  `<section class="tag at-${id}" aria-label="${MODS[id].name}"><h2>${MODS[id].name}</h2><p>${MODS[id].game}</p>${go(id)}<nav class="links" aria-label="${MODS[id].name}">${links(id)}</nav></section>`;
/** the strip under a trial */
const who = (id: ModId): string =>
  `<section class="who" aria-label="${MODS[id].name}">${mark(id)}<p><b>${MODS[id].name}</b><small>${MODS[id].game}</small></p><nav class="links" aria-label="${MODS[id].name}">${links(id)}${wasm(id)}${licence(id)}</nav></section>`;
/** the closing list */
const list = (): string =>
  `<section class="get" aria-label="" data-ta="get"><ul>${(Object.keys(MODS) as ModId[])
    .map((id) => {
      const m = MODS[id];
      return `<li>${mark(id)}<b>${m.name}</b><small>${m.game}${m.version ? ` · v${m.version}` : ''}</small><span class="links">${links(id)}${wasm(id)}${licence(id)}</span></li>`;
    })
    .join('')}</ul></section>`;

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const ui: Record<string, string> = ko.ui;

/** Writes the Korean strings into the markup, so the first paint needs no script. */
const fill = (html: string): string =>
  html
    .replace(/(\sdata-t="(\w+)"[^>]*>)[^<]*(?=<)/g, (_, open: string, key: string) => open + escape(ui[key]))
    .replace(/<[^>]*\sdata-ta="(\w+)"[^>]*>/g, (element, key: string) =>
      element.replace(/\saria-label="[^"]*"/, ` aria-label="${escape(ui[key])}"`),
    );

const SITE = 'https://mod.pqp.me';
// Descriptions are the mods' own names and games: the design has no sentence for them.
const named = (m: (typeof MODS)[ModId]): string => `${m.name} · ${m.game.replace(/<[^>]*>/g, '')}`;

/** What search engines and link previews read; they run no script, so it is Korean like the markup. */
const head = (page: string, title: string): string => {
  const path = page === 'home' ? '/' : `/${page}`;
  const description = escape(page === 'home' ? Object.values(MODS).map((m) => m.name).join(' · ') : named(MODS[page as ModId]));
  return [
    `<meta name="description" content="${description}">`,
    `<link rel="canonical" href="${SITE}${path}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="ko_KR">',
    `<meta property="og:url" content="${SITE}${path}">`,
    `<meta property="og:title" content="${escape(title)}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:image" content="${SITE}/assets/og/${page}.jpg">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');
};

export function designPages(): Plugin {
  return {
    name: 'design-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(stub) {
        const page = /<!--page:(\w+)-->/.exec(stub)?.[1];
        if (!page) return stub;
        const body = read(`${page}.html`).replace(/<!--(tag|who|list)(?::(\w+))?-->/g, (_, kind: string, id: ModId) =>
          kind === 'list' ? list() : kind === 'tag' ? tag(id) : who(id),
        );
        const title = /<!--title:(.*?)-->/.exec(body)![1];
        return fill(
          read('frame.html')
            .replace('<title>{{title}}</title>', () => `<title>${title}</title>\n${head(page, title)}`)
            .replaceAll('{{page}}', page)
            .replace(
              '<style>{{css}}</style>',
              `<link rel="stylesheet" href="/src/design/frame.css">\n<link rel="stylesheet" href="/src/design/${page}.css">`,
            )
            .replace('{{body}}', () => body.replace(/<!--title:.*?-->\s*/, '').trim())
            .replace('<script>{{js}}</script>', `<script type="module" src="/src/design/${page}.js"></script>`),
        ).replace(/(["(\s])assets\//g, '$1/assets/');
      },
    },
  };
}
