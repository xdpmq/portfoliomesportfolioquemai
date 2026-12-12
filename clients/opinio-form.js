// Formulari d'una opinió (Nom, Funció, 5 estrelles i text). El fan servir la targeta buida del slide de la portada
// (/opinions.js) i el bloc "La teva opinió" del perfil (opinio-perfil.js).
// reviewForm({ user, initial, onSave, cls }) → <form>. onSave(fila) ha de desar-la (o llançar un error).

export const T = {
  ca: {
    stars: (n) => `${n} de 5 estrelles`,
    new_title: 'Deixa la teva opinió', name: 'Nom', role: 'Canal (Opcional)', ph_role: 'youtube.com/@elteucanal',
    rating: 'Valoració', text: 'Opinió', ph_text: 'Com ha anat treballar plegats?', send: 'Enviar opinió', save: 'Desar canvis', sending: 'Enviant…',
    no_name: 'Escriu el teu nom.', no_rating: 'Tria una valoració.', no_text: 'Escriu la teva opinió.',
    done: 'Gràcies!', error: 'No s’ha pogut enviar. Torna-ho a provar.', already: 'Ja has enviat una opinió. La pots editar des del teu perfil.',
  },
  es: {
    stars: (n) => `${n} de 5 estrellas`,
    new_title: 'Deja tu opinión', name: 'Nombre', role: 'Canal (Opcional)', ph_role: 'youtube.com/@tucanal',
    rating: 'Valoración', text: 'Opinión', ph_text: '¿Qué tal ha ido trabajar juntos?', send: 'Enviar opinión', save: 'Guardar cambios', sending: 'Enviando…',
    no_name: 'Escribe tu nombre.', no_rating: 'Elige una valoración.', no_text: 'Escribe tu opinión.',
    done: '¡Gracias!', error: 'No se ha podido enviar. Prueba otra vez.', already: 'Ya has enviado una opinión. Puedes editarla desde tu perfil.',
  },
  en: {
    stars: (n) => `${n} out of 5 stars`,
    new_title: 'Leave your review', name: 'Name', role: 'Channel (Optional)', ph_role: 'youtube.com/@yourchannel',
    rating: 'Rating', text: 'Review', ph_text: 'How was working together?', send: 'Send review', save: 'Save changes', sending: 'Sending…',
    no_name: 'Enter your name.', no_rating: 'Pick a rating.', no_text: 'Write your review.',
    done: 'Thank you!', error: 'Could not send. Try again.', already: 'You have already sent a review. You can edit it from your profile.',
  },
};
export const lang = () => (globalThis.SiteLang ? SiteLang.get() : 'es');
export const t = (k) => (T[lang()] || T.es)[k];
export const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';

export function h(tag, attrs, ...kids) {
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

export function reviewForm({ name: defName = '', initial = null, onSave, title = true, cls = '' }) {
  const editing = !!initial;
  const msg = h('p', { class: 'form-msg', role: 'status', 'aria-live': 'polite' });
  const name = h('input', { name: 'name', maxlength: 80, autocomplete: 'name', value: (initial && initial.name) || defName });
  const role = h('input', { name: 'role', maxlength: 80, placeholder: t('ph_role'), value: (initial && initial.role) || '' });
  const text = h('textarea', { name: 'body', rows: 4, maxlength: 600, placeholder: t('ph_text') });
  text.value = (initial && initial.body) || '';
  let rating = 0;
  const rate = h('div', { class: 'rev-rate', role: 'radiogroup', 'aria-label': t('rating') });
  const paint = (n) => btns.forEach((b, k) => b.classList.toggle('on', k < n));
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
  function setRating(i) {
    rating = i;
    btns.forEach((b, k) => { b.setAttribute('aria-checked', String(k + 1 === i)); b.tabIndex = k + 1 === (i || 1) ? 0 : -1; });
    paint(i);
  }
  setRating((initial && initial.rating) || 0);

  const say = (s, kind) => { msg.textContent = s || ''; msg.className = 'form-msg' + (kind ? ' ' + kind : ''); };
  const label = editing ? t('save') : t('send');
  const send = h('button', { type: 'submit', class: 'btn primary' }, label);
  const field = (l, control) => h('label', { class: 'rev-field' }, h('span', { class: 'label' }, l), control);
  const form = h('form', { class: ('rev-form ' + cls).trim(), novalidate: true },
    title ? h('p', { class: 'rev-new-title' }, typeof title === 'string' ? title : t('new_title')) : null,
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
      await onSave({ name: name.value.trim(), role: role.value.trim() || null, rating, body: text.value.trim(), lang: lang() });
      say(t('done'), 'ok');
    } catch (err) {
      console.error(err);
      say(err && err.code === '23505' ? t('already') : t('error'), 'err');
    } finally {
      send.disabled = false; send.textContent = label;
    }
  });
  return form;
}
