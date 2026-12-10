// Formulari de sol·licitud de client nou a l'apartat Contacte (#contact-form) de les pàgines del portfolio.
// Es desa a public.contact_requests (supabase/migrations/20261210010000_peticions_web.sql) i en Pau
// ho veu al seu perfil. Supabase només es carrega en enviar, perquè la portada continuï sent lleugera.
// Els desplegables són llistes de caselles; alguns camps només surten segons el que es marca.

const T = {
  ca: {
    intro: 'Explica’m què necessites i et respondré com més aviat millor.',
    name: 'Nom', services: 'Què necessites?', contact: 'On et contacto?', pick: 'Tria una o més opcions',
    thumbnails: 'Miniatures', posters: 'Cartelleria', branding: 'Branding', other: 'Altres',
    services_other: 'Explica’m què necessites',
    posters_desc: 'Cartelleria', branding_desc: 'Branding',
    ph_project_desc: 'Breu explicació del projecte...',
    channel_name: 'Nom del canal', channel_desc: 'Breu explicació del canal', ph_channel_desc: 'Breu explicació del canal...', frequency: 'Freqüència de miniatures',
    daily: 'Diària', weekly: 'Setmanal', monthly: 'Mensual', once: 'Única', frequency_other: 'Quina freqüència?',
    mail: 'Correu', twitter: 'Twitter / X', discord: 'Discord',
    ph_mail: 'tu@email.com', ph_twitter: '@usuari', ph_discord: 'usuari',
    send: 'Enviar sol·licitud', sending: 'Enviant…',
    no_name: 'Escriu el teu nom.', no_services: 'Marca què necessites.', no_contact: 'Marca com et puc contactar i omple-ho.',
    bad_email: 'Escriu un correu vàlid.', empty_contact: 'Omple el camp de ', done: 'Sol·licitud enviada! T’escriuré aviat.',
    error: 'No s’ha pogut enviar. Torna-ho a provar d’aquí a una estona.', selected: (n) => `${n} seleccionades`,
  },
  es: {
    intro: 'Cuéntame qué necesitas y te responderé lo antes posible.',
    name: 'Nombre', services: '¿Qué necesitas?', contact: '¿Dónde te contacto?', pick: 'Elige una o más opciones',
    thumbnails: 'Miniaturas', posters: 'Cartelería', branding: 'Branding', other: 'Otros',
    services_other: 'Cuéntame qué necesitas',
    posters_desc: 'Cartelería', branding_desc: 'Branding',
    ph_project_desc: 'Breve explicación del proyecto...',
    channel_name: 'Nombre del canal', channel_desc: 'Breve explicación del canal', ph_channel_desc: 'Breve explicación del canal...', frequency: 'Frecuencia de miniaturas',
    daily: 'Diaria', weekly: 'Semanal', monthly: 'Mensual', once: 'Única', frequency_other: '¿Qué frecuencia?',
    mail: 'Correo', twitter: 'Twitter / X', discord: 'Discord',
    ph_mail: 'tu@email.com', ph_twitter: '@usuario', ph_discord: 'usuario',
    send: 'Enviar solicitud', sending: 'Enviando…',
    no_name: 'Escribe tu nombre.', no_services: 'Marca qué necesitas.', no_contact: 'Marca cómo puedo contactarte y rellénalo.',
    bad_email: 'Escribe un email válido.', empty_contact: 'Rellena el campo de ', done: '¡Solicitud enviada! Te escribiré pronto.',
    error: 'No se ha podido enviar. Prueba de nuevo en un rato.', selected: (n) => `${n} seleccionadas`,
  },
  en: {
    intro: 'Tell me what you need and I will get back to you as soon as I can.',
    name: 'Name', services: 'What do you need?', contact: 'Where can I reach you?', pick: 'Pick one or more',
    thumbnails: 'Thumbnails', posters: 'Posters', branding: 'Branding', other: 'Other',
    services_other: 'Tell me what you need',
    posters_desc: 'Posters', branding_desc: 'Branding',
    ph_project_desc: 'Short description of the project...',
    channel_name: 'Channel name', channel_desc: 'Short description of the channel', ph_channel_desc: 'Short description of the channel...', frequency: 'Thumbnail frequency',
    daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', once: 'One-off', frequency_other: 'Which frequency?',
    mail: 'Email', twitter: 'Twitter / X', discord: 'Discord',
    ph_mail: 'you@email.com', ph_twitter: '@username', ph_discord: 'username',
    send: 'Send request', sending: 'Sending…',
    no_name: 'Enter your name.', no_services: 'Tick what you need.', no_contact: 'Tick how I can reach you and fill it in.',
    bad_email: 'Enter a valid email.', empty_contact: 'Fill in the field for ', done: 'Request sent! I will write to you soon.',
    error: 'Could not send. Please try again in a while.', selected: (n) => `${n} selected`,
  },
};
const lang = () => (globalThis.SiteLang ? SiteLang.get() : 'es');
const t = (k) => (T[lang()] || T.es)[k];
const ICON = (k) => (globalThis.ICONS && ICONS[k]) || '';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
// Text traduït que s'actualitza en canviar d'idioma.
const tx = (key, tag = 'span', attrs = {}) => h(tag, { ...attrs, 'data-k': key }, t(key));

// Desplegable amb caselles. onChange(valors marcats).
let uid = 0;
function multi(key, options, onChange) {
  const id = 'ms-' + (++uid);
  const val = h('span', { class: 'ms-val' });
  const NET = ['mail', 'twitter', 'discord'];
  const btn = h('button', { type: 'button', class: 'ms-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': id }, val);
  const boxes = options.map((o) => h('input', { type: 'checkbox', value: o }));
  const pop = h('div', { class: 'ms-pop', id, role: 'group', hidden: true },
    options.map((o, i) => h('label', { class: 'ms-opt' }, boxes[i], o === 'mail' || o === 'twitter' || o === 'discord' ? h('span', { class: 'ms-ico' }) : null, tx(o))));
  pop.querySelectorAll('.ms-ico').forEach((s, i) => { s.innerHTML = ICON(options.filter((o) => ['mail', 'twitter', 'discord'].includes(o))[i]); });
  const wrap = h('div', { class: 'ms' }, btn, pop);
  const values = () => boxes.filter((b) => b.checked).map((b) => b.value);
  const paint = () => {
    const v = values();
    // Les opcions marcades es mostren com a etiquetes; les xarxes, amb la seva icona.
    if (!v.length) val.replaceChildren(t('pick'));
    else val.replaceChildren(...v.map((o) => {
      const tag = h('span', { class: 'ms-tag' });
      if (NET.includes(o)) { const i = h('span', { class: 'ms-ico', 'aria-hidden': 'true' }); i.innerHTML = ICON(o); tag.append(i); }
      tag.append(t(o));
      return tag;
    }));
    val.classList.toggle('muted', !v.length);
  };
  const open = (on) => { pop.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) boxes[0].focus(); };
  btn.addEventListener('click', () => open(pop.hidden));
  pop.addEventListener('change', () => { paint(); onChange(values()); });
  // Clicar el text d'una opció no ha de treure el focus del desplegable (si no, es tancaria abans del clic).
  pop.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); btn.focus(); } });
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) open(false); });
  wrap.addEventListener('focusout', (e) => { if (!wrap.contains(e.relatedTarget)) open(false); });
  wrap.paint = paint;
  wrap.values = values;
  wrap.reset = () => { boxes.forEach((b) => { b.checked = false; }); paint(); onChange([]); };
  wrap.dataset.key = key;
  paint();
  return wrap;
}

const field = (key, control, extra) => h('div', { class: 'cf-field' + (extra ? ' ' + extra : '') }, tx(key, 'label', { class: 'label' }), control);

function build(box) {
  const msg = h('p', { class: 'form-msg', role: 'status', 'aria-live': 'polite' });
  const name = h('input', { name: 'name', maxlength: 120, autocomplete: 'name', required: true });
  // Camp trampa per a bots. Abans es deia "web" i només estava fora de la pantalla: l'autocompletar del navegador
  // l'omplia, i la sol·licitud es donava per enviada sense desar-se. Ara no es pinta (display:none), té un nom
  // que el navegador no reconeix, i només compta si ningú ha tocat el formulari amb el ratolí o el teclat.
  const trap = h('input', { name: 'cf_hp_x', tabindex: '-1', autocomplete: 'off', class: 'cf-trap', 'aria-hidden': 'true' });
  let touched = false;

  // Miniatures: canal i freqüència
  const chName = h('input', { name: 'channel_name', maxlength: 120 });
  const chDesc = h('textarea', { name: 'channel_desc', rows: 3, maxlength: 1000, 'data-ph': 'ph_channel_desc', placeholder: t('ph_channel_desc') });
  const freqOther = h('input', { name: 'frequency_other', maxlength: 200 });
  const freqOtherF = field('frequency_other', freqOther, 'cf-sub');
  freqOtherF.hidden = true;
  const freq = multi('frequency', ['daily', 'weekly', 'monthly', 'once', 'other'], (v) => { freqOtherF.hidden = !v.includes('other'); });
  const thumbs = h('div', { class: 'cf-group', hidden: true },
    field('channel_name', chName), field('channel_desc', chDesc, 'cf-ph'), field('frequency', freq), freqOtherF);
  // Cartelleria i branding: una caixa per a cada opció marcada, amb el seu títol petit a sobre.
  const proj = {};
  for (const k of ['posters', 'branding']) {
    const area = h('textarea', { name: k + '_desc', rows: 3, maxlength: 1000, 'data-ph': 'ph_project_desc', placeholder: t('ph_project_desc') });
    const f = field(k + '_desc', area, 'cf-sub');
    f.hidden = true;
    proj[k] = { area, f };
  }
  const servOther = h('input', { name: 'services_other', maxlength: 500 });
  const servOtherF = field('services_other', servOther, 'cf-sub');
  servOtherF.hidden = true;
  const services = multi('services', ['thumbnails', 'posters', 'branding', 'other'], (v) => {
    thumbs.hidden = !v.includes('thumbnails');
    for (const k in proj) proj[k].f.hidden = !v.includes(k);
    servOtherF.hidden = !v.includes('other');
  });

  // Contacte: un camp amb la icona de cada xarxa marcada
  const NETS = ['mail', 'twitter', 'discord'];
  const inputs = {};
  const rows = {};
  for (const n of NETS) {
    inputs[n] = h('input', { name: n, type: n === 'mail' ? 'email' : 'text', maxlength: n === 'mail' ? 200 : 100, autocomplete: n === 'mail' ? 'email' : 'off', 'data-ph': 'ph_' + n, placeholder: t('ph_' + n) });
    const ico = h('span', { class: 'cf-ico', 'aria-hidden': 'true' });
    ico.innerHTML = ICON(n);
    rows[n] = h('label', { class: 'cf-net', hidden: true }, ico, h('span', { class: 'sr-only', 'data-k': n }, t(n)), inputs[n]);
  }
  const contact = multi('contact', NETS, (v) => {
    for (const n of NETS) rows[n].hidden = !v.includes(n);
  });

  const send = tx('send', 'button', { type: 'submit', class: 'btn primary' });
  const say = (text, kind) => { msg.textContent = text || ''; msg.className = 'form-msg' + (kind ? ' ' + kind : ''); };
  const form = h('form', { class: 'cf', novalidate: true },
    tx('intro', 'p', { class: 'cf-intro' }),
    field('name', name),
    field('services', services), thumbs, proj.posters.f, proj.branding.f, servOtherF,
    field('contact', contact), h('div', { class: 'cf-nets' }, NETS.map((n) => rows[n])),
    trap,
    h('div', { class: 'btns' }, send), msg);

  const touch = (e) => { if (e.isTrusted) touched = true; };
  form.addEventListener('pointerdown', touch);
  form.addEventListener('keydown', touch);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (trap.value && !touched) { say(t('done'), 'ok'); return; }
    const sv = services.values();
    const cv = contact.values();
    if (!name.value.trim()) { say(t('no_name'), 'err'); name.focus(); return; }
    if (!sv.length) { say(t('no_services'), 'err'); services.querySelector('button').focus(); return; }
    if (!cv.length) { say(t('no_contact'), 'err'); contact.querySelector('button').focus(); return; }
    for (const n of cv) {
      const v = inputs[n].value.trim();
      if (!v) { say(t('empty_contact') + t(n) + '.', 'err'); inputs[n].focus(); return; }
      if (n === 'mail' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { say(t('bad_email'), 'err'); inputs[n].focus(); return; }
    }
    const thumbsOn = sv.includes('thumbnails');
    const fv = thumbsOn ? freq.values() : [];
    const opt = (cond, el) => (cond && el.value.trim()) || null;
    const row = {
      name: name.value.trim(),
      services: sv,
      services_other: opt(sv.includes('other'), servOther),
      channel_name: opt(thumbsOn, chName),
      channel_desc: opt(thumbsOn, chDesc),
      frequency: fv,
      frequency_other: opt(fv.includes('other'), freqOther),
      email: cv.includes('mail') ? inputs.mail.value.trim().toLowerCase() : null,
      twitter: opt(cv.includes('twitter'), inputs.twitter),
      discord: opt(cv.includes('discord'), inputs.discord),
      lang: lang(),
    };
    // Només s'envien si s'han omplert (així una petició sense cartelleria ni branding no depèn d'aquestes columnes).
    for (const k in proj) { const v = opt(sv.includes(k), proj[k].area); if (v) row[k + '_desc'] = v; }
    send.disabled = true; send.textContent = t('sending'); say('');
    try {
      const { sb } = await import('/clients/supabase.js');
      const { error } = await sb.from('contact_requests').insert(row);
      if (error) throw error;
      form.reset();
      services.reset(); contact.reset(); freq.reset();
      say(t('done'), 'ok');
    } catch (err) {
      console.error(err);
      say(t('error'), 'err');
    } finally {
      send.disabled = false; send.textContent = t('send');
    }
  });

  box.replaceChildren(form);
  document.addEventListener('lang:canvi', () => {
    form.querySelectorAll('[data-k]').forEach((el) => { el.textContent = t(el.dataset.k); });
    form.querySelectorAll('[data-ph]').forEach((el) => { el.placeholder = t(el.dataset.ph); });
    [services, contact, freq].forEach((m) => m.paint());
    if (msg.textContent) say('');
  });
}

const box = document.getElementById('contact-form');
if (box) build(box);
