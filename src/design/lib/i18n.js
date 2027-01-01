/* Labels live in src/i18n/ko.ts and en.ts. */
import { ko } from '../../i18n/ko';
import { en } from '../../i18n/en';

const query = new URLSearchParams(location.search);
const keep = { get: () => { try { return localStorage.getItem('mods-lang'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('mods-lang', v); } catch { /* private mode */ } } };
let at = (query.get('lang') ?? keep.get()) === 'en' ? 1 : 0;
const later = new Set();
export const lang = () => (at ? 'en' : 'ko');
export const t = (k, ...v) => ((at ? en : ko).ui[k] ?? k).replace(/\{(\d)\}/g, (_, i) => v[i]);
export const onLang = (f) => { later.add(f); };
export function apply(root = document) {
  root.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  root.querySelectorAll('[data-ta]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.ta)); });
}
export function setLang(v) {
  at = v === 'en' ? 1 : 0; keep.set(lang());
  document.documentElement.lang = lang();
  document.title = t(`title_${document.body.dataset.page}`);
  const desc = t(`desc_${document.body.dataset.page}`);
  for (const sel of ['meta[name="description"]', 'meta[property="og:description"]']) document.querySelector(sel)?.setAttribute('content', desc);
  const b = document.querySelector('.lang'); b.textContent = at ? 'KO' : 'EN';
  apply(); later.forEach((f) => f());
}
