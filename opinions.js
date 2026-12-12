// Slide d'opinions de la portada (#reviews), abans del formulari de Contacte.
// Tothom veu les opinions aprovades (public.testimonials, supabase/migrations/20261212130000_opinions.sql).
// Qui té sessió (clients de l'àrea) veu també una targeta buida per deixar-ne una: Nom, Funció, 5 estrelles i text.
// Les noves queden pendents fins que Pau les aprova des del perfil (clients/opinions-admin.js).
// Les aprovades es llegeixen amb un fetch a l'API; Supabase només es carrega en enviar.
import { SUPABASE_URL, SUPABASE_KEY } from '/clients/config.js';
import { currentUser, displayName } from '/clients/compte.js';

const T = {
  ca: {
    prev: 'Opinió anterior', next: 'Opinió següent', stars: (n) => `${n} de 5 estrelles`,
    new_title: 'Deixa la teva opinió', name: 'Nom', role: 'Funció', ph_role: 'Creador de contingut, gestor de xarxes…',
    rating: 'Valoració', text: 'Opinió', ph_text: 'Com ha anat treballar plegats?', send: 'Enviar opinió', sending: 'Enviant…',
    no_name: 'Escriu el teu nom.', no_rating: 'Tria una valoració.', no_text: 'Escriu la teva opinió.',
    done: 'Gràcies! La publicaré quan la revisi.', error: 'No s’ha pogut enviar. Torna-ho a provar.',
    empty: 'Encara no hi ha opinions publicades.',
  },
  es: {
    prev: 'Opinión anterior', next: 'Opinión siguiente', stars: (n) => `${n} de 5 estrellas`,
    new_title: 'Deja tu opinión', name: 'Nombre', role: 'Función', ph_role: 'Creador de contenido, gestor de redes…',
    rating: 'Valoración', text: 'Opinión', ph_text: '¿Qué tal ha ido trabajar juntos?', send: 'Enviar opinión', sending: 'Enviando…',
    no_name: 'Escribe tu nombre.', no_rating: 'Elige una valoración.', no_text: 'Escribe tu opinión.',
    done: '¡Gracias! La publicaré cuando la revise.', error: 'No se ha podido enviar. Prueba otra vez.',
    empty: 'Todavía no hay opiniones publicadas.',
  },
  en: {
    prev: 'Previous review', next: 'Next review', stars: (n) => `${n} out of 5 stars`,
    new_title: 'Leave your review', name: 'Name', role: 'Role', ph_role: 'Content creator, social media manager…',
    rating: 'Rating', text: 'Review', ph_text: 'How was working together?', send: 'Send review', sending: 'Sending…',
    no_name: 'Enter your name.', no_rating: 'Pick a rating.', no_text: 'Write your review.',
    done: 'Thank you! I will publish it once I review it.', error: 'Could not send. Try again.',
    empty: 'No published reviews yet.',
  },
};
const lang = () => (globalThis.SiteLang ? SiteLang.get() : 'es');
const t = (k) => (T[lang()] || T.es)[k];

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
const PREV = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const NEXT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false && k !== '') el.append(k instanceof Node ? k : String(k));
  return el;
}

const stars = (n) => h('span', { class: 'rev-stars', role: 'img', 'aria-label': t('stars')(n) },
  [1, 2, 3, 4, 5].map((i) => h('span', { class: i <= n ? 'on' : '', html: STAR })));

function card(o) {
  return h('figure', { class: 'review' },
    stars(o.rating),
    h('blockquote', null, h('p', null, o.body)),
    h('figcaption', null,
      h('span', { class: 'rev-ava', 'aria-hidden': 'true' }, (o.name || '?').trim()[0] || '?'),
      h('span', null, h('b', null, o.name), o.role ? h('span', { class: 'muted' }, o.role) : null)));
}

// Targeta buida amb el formulari (només amb sessió).
function formCard(user) {
  const msg = h('p', { class: 'form-msg', role: 'status', 'aria-live': 'polite' });
  const name = h('input', { name: 'name', maxlength: 80, autocomplete: 'name', value: displayName(user) });
  const role = h('input', { name: 'role', maxlength: 80, placeholder: t('ph_role') });
  const text = h('textarea', { name: 'body', rows: 4, maxlength: 600, placeholder: t('ph_text') });
  let rating = 0;
  const rate = h('div', { class: 'rev-rate', role: 'radiogroup', 'aria-label': t('rating') });
  const btns = [1, 2, 3, 4, 5].map((i) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t('stars')(i), html: STAR,
    onclick: () => setRating(i),
    onmouseenter: () => paint(i), onmouseleave: () => paint(rating),
    onkeydown: (e) => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (d) { e.preventDefault(); setRating(Math.min(5, Math.max(1, (rating || 0) + d))); btns[rating - 1].focus(); }
    },
  }));
  rate.append(...btns);
  const paint = (n) => btns.forEach((b, k) => b.classList.toggle('on', k < n));
  function setRating(i) {
    rating = i;
    btns.forEach((b, k) => { b.setAttribute('aria-checked', String(k + 1 === i)); b.tabIndex = k + 1 === (i || 1) ? 0 : -1; });
    paint(i);
  }
  setRating(0);

  const say = (s, kind) => { msg.textContent = s || ''; msg.className = 'form-msg' + (kind ? ' ' + kind : ''); };
  const send = h('button', { type: 'submit', class: 'btn primary' }, t('send'));
  const field = (label, control) => h('label', { class: 'rev-field' }, h('span', { class: 'label' }, label), control);
  const form = h('form', { class: 'review rev-new', novalidate: true },
    h('p', { class: 'rev-new-title' }, t('new_title')),
    h('div', { class: 'rev-row' }, field(t('name'), name), field(t('role'), role)),
    h('div', { class: 'rev-field' }, h('span', { class: 'label' }, t('rating')), rate),
    field(t('text'), text),
    h('div', { class: 'btns' }, send), msg);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!name.value.trim()) { say(t('no_name'), 'err'); name.focus(); return; }
    if (!rating) { say(t('no_rating'), 'err'); btns[0].focus(); return; }
    if (!text.value.trim()) { say(t('no_text'), 'err'); text.focus(); return; }
    send.disabled = true; send.textContent = t('sending'); say('');
    try {
      const { sb } = await import('/clients/supabase.js');
      const { error } = await sb.from('testimonials').insert({
        name: name.value.trim(), role: role.value.trim() || null, rating, body: text.value.trim(), lang: lang(),
      });
      if (error) throw error;
      role.value = ''; text.value = ''; setRating(0);
      say(t('done'), 'ok');
    } catch (err) {
      console.error(err);
      say(t('error'), 'err');
    } finally {
      send.disabled = false; send.textContent = t('send');
    }
  });
  return form;
}

let list = [];
const box = document.getElementById('reviews');
const section = document.getElementById('opiniones');

function render() {
  const user = currentUser();
  const slides = list.map(card);
  if (user) slides.push(formCard(user));
  // Sense opinions publicades i sense sessió, l'apartat no surt.
  section.hidden = !slides.length;
  if (!slides.length) { box.replaceChildren(); return; }
  const track = h('div', { class: 'rev-track', tabindex: '0', 'aria-label': section.querySelector('h2').textContent }, slides);
  const move = (dir) => {
    const step = track.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0);
    track.scrollBy({ left: dir * step, behavior: 'smooth' });
  };
  const prev = h('button', { type: 'button', class: 'rev-arrow', 'aria-label': t('prev'), html: PREV, onclick: () => move(-1) });
  const next = h('button', { type: 'button', class: 'rev-arrow', 'aria-label': t('next'), html: NEXT, onclick: () => move(1) });
  const nav = h('div', { class: 'rev-nav' }, prev, next);
  const sync = () => {
    const max = track.scrollWidth - track.clientWidth;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
    nav.hidden = max <= 2;
  };
  track.addEventListener('scroll', sync, { passive: true });
  box.replaceChildren(nav, track);
  requestAnimationFrame(sync);
  addEventListener('resize', sync);
}

async function load() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/testimonials?select=id,name,role,rating,body,created_at&order=created_at.desc&limit=50`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    const d = r.ok ? await r.json() : null;
    if (Array.isArray(d)) list = d;
  } catch (e) { console.error(e); }
  render();
}

if (box && section) {
  section.hidden = true;
  load();
  document.addEventListener('lang:canvi', render);
  document.addEventListener('compte:canvi', render); // en entrar o sortir des de la finestra d'Accedir
}
