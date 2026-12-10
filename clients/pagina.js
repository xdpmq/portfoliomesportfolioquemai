// Arrencada comuna de les pàgines de l'àrea amb sessió que no són el tauler (perfil, setmana):
// - selector d'idioma (en canviar, es torna a carregar la pàgina perquè el xat també canviï),
// - només hi entren l'admin i els clients acceptats; la resta torna a /clients/,
// - avisa el xat ('area:ready') perquè surti la bombolla.
import { sb, myStatus, rememberRole } from './supabase.js';

export const lang = globalThis.SiteLang ? SiteLang.get() : 'es';
export const locale = globalThis.SiteLang ? SiteLang.locale(lang) : 'es-ES';

// Els mòduls de la pàgina (xat, sol·licituds…) s'avaluen abans de DOMContentLoaded: esperant-lo,
// tots ja escolten 'area:ready' quan s'envia.
const domReady = new Promise((r) => {
  if (document.readyState === 'complete') r();
  else document.addEventListener('DOMContentLoaded', r, { once: true });
});

export async function start(titles) {
  document.documentElement.lang = lang;
  document.title = titles[lang] || titles.es;
  if (globalThis.SiteLang) SiteLang.picker(document.getElementById('lang'), () => location.reload());
  const { data } = await sb.auth.getSession();
  const session = data.session;
  if (!session) { rememberRole(null); location.replace(`/?accedir&tornar=${encodeURIComponent(location.pathname + location.search)}`); return null; }
  const status = await myStatus();
  rememberRole(status);
  if (status !== 'admin' && status !== 'client') { location.replace('/clients/'); return null; }
  const ctx = { session, isAdmin: status === 'admin' };
  await domReady;
  document.dispatchEvent(new CustomEvent('area:ready', { detail: ctx }));
  document.body.classList.add('ready');
  return ctx;
}

// Crea un element; el text sempre va com a text, mai com a HTML.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}

export const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
export const cleanName = (n) => String(n || 'imatge').normalize('NFKD').replace(/[^\w.-]+/g, '-').slice(-80);

// URLs signades de les icones dels projectes (bucket privat project-files).
export async function signIcons(projects) {
  const paths = projects.map((p) => p.icon_path).filter(Boolean);
  const urls = new Map();
  if (!paths.length) return urls;
  const { data, error } = await sb.storage.from('project-files').createSignedUrls(paths, 3600);
  if (error) { console.error(error); return urls; }
  for (const d of data || []) if (d.signedUrl) urls.set(d.path, d.signedUrl);
  return urls;
}

// Icona d'un projecte: imatge o inicials sobre el seu color.
export function projectIcon(p, urls, cls = 'pg-picon') {
  const url = p && p.icon_path && urls.get(p.icon_path);
  return h('span', { class: cls + (url ? ' img' : ''), style: p && p.color ? `--pc:${p.color}` : null, 'aria-hidden': 'true' },
    url ? h('img', { src: url, alt: '' }) : initials(p && p.title));
}
