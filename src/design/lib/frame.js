import { lang, setLang, t } from './i18n.js';

const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

export const sound = { on: store.get('mods-sound') === '1', listeners: new Set() };
const btn = document.getElementById('sound');
const show = () => {
  btn.setAttribute('aria-pressed', sound.on);
  document.body.dataset.sound = sound.on ? 'on' : 'off';
  sound.listeners.forEach((f) => f(sound.on));
};
export function setSound(on) { sound.on = on; store.set('mods-sound', on ? '1' : '0'); show(); }
btn.onclick = () => setSound(!sound.on);
document.querySelector('.lang').onclick = () => setLang(lang() === 'en' ? 'ko' : 'en');
if (lang() === 'en') queueMicrotask(() => setLang('en'));
show();

/** Loading and error cover. The page's own jamo stroke fills up as files arrive. */
export function cover(host, stroke) {
  const el = document.createElement('div');
  el.className = 'cover';
  el.innerHTML = `<svg class="load" viewBox="${stroke.box}" aria-hidden="true"><path class="base" d="${stroke.d}"/>${stroke.d.split(/(?=M)/).map((d) => `<path class="run" pathLength="100" d="${d}"/>`).join('')}</svg><span class="pct" role="status">0%</span><p class="msg" role="alert" data-t="failed">${t('failed')}</p><button class="go" type="button"><span data-t="retry">${t('retry')}</span><i><svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2-5M17.500 3v4.500H13"/></svg></i></button>`;
  host.append(el);
  /* one stroke after the other: --a where it starts, --b its share of the whole */
  const runs = [...el.querySelectorAll('.run')], len = runs.map((r) => r.getTotalLength()), all = len.reduce((a, b) => a + b, 0);
  runs.forEach((r, i) => { r.style.setProperty('--a', len.slice(0, i).reduce((a, b) => a + b, 0) / all); r.style.setProperty('--b', len[i] / all); });

  const state = new URLSearchParams(location.search).get('state');
  el.querySelector('button').onclick = () => { const u = new URL(location.href); u.search = ''; location.replace(u); };
  const api = {
    set(p) { if (state === 'loading') p = Math.min(p, 0.62); el.style.setProperty('--p', p); el.querySelector('.pct').textContent = `${Math.round(p * 100)}%`; },
    done() { if (state === 'loading') return; api.set(1); el.dataset.state = 'done'; host.dataset.ready = ''; },
    fail(e) { console.info('trial stopped:', e?.message ?? e); el.dataset.state = 'error'; el.style.setProperty('--p', 1); },
  };
  api.set(0.04);
  if (state === 'error') queueMicrotask(() => api.fail('preview'));
  return api;
}

export const STROKE = {
  cards: { box: '0 0 120 84', d: 'M8 8h104v68H8z' },
  arms: { box: '0 0 120 84', d: 'M60 4v66M4 76h112' },
  navi: { box: '0 0 120 84', d: 'M112 8H8v68h104' },
};

/** Hold-to-press for pointer, keyboard and touch. */
export function hold(el, down, up) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('held'); down(); });
  const off = () => { if (el.classList.contains('held')) { el.classList.remove('held'); up?.(); } };
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); el.classList.add('held'); down(); } });
  el.addEventListener('keyup', off);
  el.addEventListener('blur', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
