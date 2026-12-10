// Compte a la capçalera de totes les pàgines (portfolio i àrea de clients), dins de <div id="account">.
// - Sense sessió: botó "Accedir" que obre una finestra per iniciar sessió.
// - Amb sessió (admin o client acceptat): avatar amb un menú: Inici, Perfil, Encàrrecs, Setmana, Biblioteca i Tancar sessió.
// La sessió es llegeix del navegador; Supabase només es carrega quan cal (entrar, sortir, recuperar contrasenya),
// així el portfolio continua sent lleuger.
import { SESSION_KEY, ROLE_KEY, avatarUrl } from './config.js';

const T = {
  ca: {
    login: 'Accedir', intro: 'Entra amb el teu correu i la teva contrasenya.', email: 'Correu', password: 'Contrasenya',
    enter: 'Entrar', entering: 'Entrant…', forgot: 'Has oblidat la contrasenya?', signup: 'Client nou? Demana accés', close: 'Tancar',
    bad_email: 'Escriu un correu vàlid.', no_password: 'Escriu la teva contrasenya.', bad_login: 'El correu o la contrasenya no són correctes.',
    not_confirmed: 'Abans d’entrar, confirma el teu correu amb l’enllaç que t’hem enviat.',
    wait: 'Massa intents seguits. Espera un minut i torna-ho a provar.', error: 'No s’ha pogut entrar. Torna-ho a provar d’aquí a una estona.',
    forgot_need_email: 'Escriu el teu correu a dalt i torna a clicar.',
    forgot_sent: 'Si hi ha un compte amb aquest correu, t’arribarà un enllaç per posar una contrasenya nova.',
    pending: 'La teva sol·licitud encara està pendent. Quan en Pau l’accepti, podràs entrar.',
    rejected: 'La teva sol·licitud no s’ha acceptat. Si creus que és un error, escriu-me a través de la web.',
    none: 'Aquest compte encara no té accés a l’àrea de clients.',
    home: 'Inici', profile: 'Perfil', orders: 'Encàrrecs', week: 'Setmana', library: 'Biblioteca', logout: 'Tancar sessió', menu: 'El meu compte',
    link_error: 'L’enllaç ha caducat o ja s’ha fet servir. Entra o demana’n un de nou.',
    requests: (n) => (n === 1 ? '1 sol·licitud de client nova' : `${n} sol·licituds de client noves`),
  },
  es: {
    login: 'Acceder', intro: 'Entra con tu correo y tu contraseña.', email: 'Correo', password: 'Contraseña',
    enter: 'Entrar', entering: 'Entrando…', forgot: '¿Has olvidado la contraseña?', signup: '¿Cliente nuevo? Solicita acceso', close: 'Cerrar',
    bad_email: 'Escribe un email válido.', no_password: 'Escribe tu contraseña.', bad_login: 'El correo o la contraseña no son correctos.',
    not_confirmed: 'Antes de entrar, confirma tu correo con el enlace que te hemos enviado.',
    wait: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.', error: 'No se ha podido entrar. Prueba de nuevo en un momento.',
    forgot_need_email: 'Escribe tu correo arriba y vuelve a pulsar.',
    forgot_sent: 'Si hay una cuenta con ese correo, te llegará un enlace para poner una contraseña nueva.',
    pending: 'Tu solicitud aún está pendiente. Cuando Pau la acepte, podrás entrar.',
    rejected: 'Tu solicitud no ha sido aceptada. Si crees que es un error, escríbeme a través de la web.',
    none: 'Esta cuenta todavía no tiene acceso al área de clientes.',
    home: 'Inicio', profile: 'Perfil', orders: 'Encargos', week: 'Semana', library: 'Biblioteca', logout: 'Cerrar sesión', menu: 'Mi cuenta',
    link_error: 'El enlace ha caducado o ya se ha usado. Entra o pide uno nuevo.',
    requests: (n) => (n === 1 ? '1 solicitud de cliente nueva' : `${n} solicitudes de cliente nuevas`),
  },
  en: {
    login: 'Log in', intro: 'Sign in with your email and password.', email: 'Email', password: 'Password',
    enter: 'Sign in', entering: 'Signing in…', forgot: 'Forgot your password?', signup: 'New client? Request access', close: 'Close',
    bad_email: 'Enter a valid email.', no_password: 'Enter your password.', bad_login: 'Wrong email or password.',
    not_confirmed: 'Before signing in, confirm your email with the link we sent you.',
    wait: 'Too many attempts in a row. Wait a minute and try again.', error: 'Could not sign in. Try again in a moment.',
    forgot_need_email: 'Type your email above and press again.',
    forgot_sent: 'If there is an account with that email, you will get a link to set a new password.',
    pending: 'Your request is still pending. Once Pau accepts it, you can sign in.',
    rejected: 'Your request was not accepted. If you think this is a mistake, get in touch through the website.',
    none: 'This account does not have access to the client area yet.',
    home: 'Home', profile: 'Profile', orders: 'Orders', week: 'Week', library: 'Library', logout: 'Sign out', menu: 'My account',
    link_error: 'This link has expired or was already used. Sign in or ask for a new one.',
    requests: (n) => (n === 1 ? '1 new client request' : `${n} new client requests`),
  },
};
const lang = () => (globalThis.SiteLang ? SiteLang.get() : 'es');
const t = (k) => (T[lang()] || T.es)[k];
const supa = () => import('./supabase.js');

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}

// Usuari de la sessió desada (o null). Només si té accés a l'àrea.
export function currentUser() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    const role = localStorage.getItem(ROLE_KEY);
    return s && s.user && (role === 'admin' || role === 'client') ? { ...s.user, role } : null;
  } catch (e) { return null; }
}

export const displayName = (u) => (u && ((u.user_metadata && u.user_metadata.name) || (u.email || '').split('@')[0])) || '';
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Cercle amb la foto de l'usuari, o les seves inicials.
export function avatar(u, cls = 'acc-ava') {
  const url = avatarUrl(u && u.user_metadata && u.user_metadata.avatar_path);
  return h('span', { class: cls + (url ? ' img' : ''), 'aria-hidden': 'true' },
    url ? h('img', { src: url, alt: '' }) : initials(displayName(u)));
}

// ---------- /?accedir: obre la finestra d'Accedir en carregar la pàgina ----------
// /?accedir&tornar=/clients/... torna a aquella pàgina de l'àrea després d'entrar.
// Només s'accepten camins de l'àrea de clients (res de fora de la web).
export const safeNext = (v) => (typeof v === 'string' && /^\/clients\/[\w\-.\/?=&%]*$/.test(v) && !v.includes('//') ? v : '');
const params = new URLSearchParams(location.search);
const askLogin = params.has('accedir');
const linkExpired = params.get('accedir') === 'caducat';
const next = safeNext(params.get('tornar') || '');
if (askLogin) {
  params.delete('accedir'); params.delete('tornar');
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
}

// ---------- Finestra per iniciar sessió ----------
let dlg;
function loginDialog() {
  if (dlg) return dlg;
  const msg = h('p', { class: 'form-msg', role: 'status', 'aria-live': 'polite' });
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'email', required: true, placeholder: 'tu@email.com' });
  const pass = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const send = h('button', { type: 'submit', class: 'btn primary' });
  const say = (text, kind) => { msg.textContent = text || ''; msg.className = 'form-msg' + (kind ? ' ' + kind : ''); };
  const valid = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const form = h('form', { class: 'acc-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const em = email.value.trim().toLowerCase();
    if (!valid(em)) { say(t('bad_email'), 'err'); email.focus(); return; }
    if (!pass.value) { say(t('no_password'), 'err'); pass.focus(); return; }
    send.disabled = true; send.textContent = t('entering'); say('');
    try {
      const { signIn, myStatus, signOut, rememberRole } = await supa();
      const { error } = await signIn(em, pass.value);
      if (error) {
        say(t(error.code === 'email_not_confirmed' ? 'not_confirmed' : error.status === 429 ? 'wait' : error.status === 400 ? 'bad_login' : 'error'), 'err');
        return;
      }
      const status = await myStatus();
      if (status !== 'admin' && status !== 'client') {
        await signOut();
        say(t(status === 'pending' || status === 'rejected' ? status : 'none'), 'err');
        return;
      }
      pass.value = '';
      rememberRole(status); // torna a pintar la capçalera (event compte:canvi)
      dlg.close();
      // Si s'hi havia arribat des d'una pàgina de l'àrea (/?accedir&tornar=...), s'hi torna.
      if (next) location.href = next;
    } catch (err) {
      console.error(err);
      say(t('error'), 'err');
    } finally {
      send.disabled = false; send.textContent = t('enter');
    }
  } });
  const forgot = h('button', { type: 'button', class: 'btn', onclick: async () => {
    const em = email.value.trim().toLowerCase();
    if (!valid(em)) { say(t('forgot_need_email'), 'err'); email.focus(); return; }
    const { resetPassword } = await supa();
    const { error } = await resetPassword(em);
    say(t(error && error.status === 429 ? 'wait' : 'forgot_sent'), error && error.status === 429 ? 'err' : 'ok');
  } });
  // Els clients nous fan servir el formulari de Contacte de la portada.
  const signup = h('a', { class: 'btn', href: '/#contacto', onclick: () => dlg.close() });
  const title = h('h2', { class: 'display', id: 'acc-title' });
  const intro = h('p', { class: 'muted' });
  const lEmail = h('label', { class: 'label' }); const lPass = h('label', { class: 'label' });
  const close = h('button', { type: 'button', class: 'acc-x', onclick: () => dlg.close() }, '×');
  form.append(lEmail, email, lPass, pass, send, msg, h('p', { class: 'login-links' }, forgot, signup));
  dlg = h('dialog', { class: 'acc-dlg', 'aria-labelledby': 'acc-title' }, close, title, intro, form);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // clic fora
  dlg.say = say;
  dlg.paint = () => {
    title.textContent = t('login'); intro.textContent = t('intro');
    lEmail.textContent = t('email'); lPass.textContent = t('password');
    send.textContent = t('enter'); forgot.textContent = t('forgot'); signup.textContent = t('signup');
    close.setAttribute('aria-label', t('close'));
  };
  document.body.append(dlg);
  return dlg;
}

export function openLogin() {
  const d = loginDialog();
  d.paint();
  d.showModal();
  d.querySelector('input').focus();
}

// Icones del menú (traç, color = currentColor).
const MENU_ICONS = {
  home: '<path d="M4 11l8-7 8 7M6 9.5V20h4.5v-5h3v5H18V9.5"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.2-3.8 4.2-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>',
  orders: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M9.5 4v16M14.5 4v16"/>',
  week: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  library: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 4 3.5 2.5-2 4 3.5"/>',
  logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
};
function menuIcon(key) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'acc-ico');
  s.innerHTML = `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${MENU_ICONS[key]}</g>`;
  return s;
}

// ---------- Capçalera ----------
const box = document.getElementById('account');
let docClick = null;

function paint() {
  if (!box) return;
  if (docClick) { document.removeEventListener('click', docClick); docClick = null; }
  const u = currentUser();
  const page = document.body.dataset.page;
  if (!u) {
    // A la pàgina d'entrar de l'àrea ja hi ha el formulari: no cal el botó.
    if (page === 'clients') { box.replaceChildren(); return; }
    box.replaceChildren(h('a', { class: 'btn primary nav-login', href: '/?accedir', onclick: (e) => { e.preventDefault(); openLogin(); } }, t('login')));
    return;
  }
  const here = location.pathname.replace(/index\.html$/, '');
  const item = (href, key, extra) => h('li', { role: 'none' }, h('a', { role: 'menuitem', href, 'aria-current': here === href ? 'page' : null, 'data-key': key }, menuIcon(key), t(key), extra));
  const menu = h('ul', { class: 'acc-menu', role: 'menu', hidden: true },
    h('li', { class: 'acc-who', role: 'none' }, avatar(u, 'acc-ava big'), h('span', null, h('b', null, displayName(u)), h('small', null, u.email || ''))),
    item('/', 'home'),
    item('/clients/perfil.html', 'profile', h('span', { class: 'acc-req', hidden: true })),
    item('/clients/', 'orders'),
    item('/clients/setmana.html', 'week'),
    item('/clients/biblioteca.html', 'library'),
    h('li', { role: 'none' }, h('button', { type: 'button', role: 'menuitem', class: 'acc-out', onclick: logout }, menuIcon('logout'), t('logout'))));
  const btn = h('button', { type: 'button', class: 'acc-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': `${t('menu')}: ${displayName(u)}`, title: displayName(u) }, avatar(u), h('span', { class: 'acc-req acc-req-dot', hidden: true }));
  const items = () => [...menu.querySelectorAll('[role="menuitem"]')];
  const open = (on) => {
    menu.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    if (on) items()[0].focus();
  };
  btn.addEventListener('click', () => open(menu.hidden));
  menu.addEventListener('keydown', (e) => {
    const list = items(); const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus(); }
    else if (e.key === 'Escape') { open(false); btn.focus(); }
    else if (e.key === 'Tab') open(false);
  });
  docClick = (e) => { if (!box.contains(e.target)) open(false); };
  document.addEventListener('click', docClick);
  box.replaceChildren(btn, menu);
  paintRequests();
}

// ---------- Sol·licituds de client noves (només admin) ----------
// Un número a l'avatar i a "Perfil" del menú quan hi ha sol·licituds del formulari de Contacte per mirar.
let reqCount = 0;
let reqWatching = false;
function paintRequests() {
  if (!box) return;
  const u = currentUser();
  const n = u && u.role === 'admin' ? reqCount : 0;
  for (const el of box.querySelectorAll('.acc-req')) { el.textContent = n > 99 ? '99+' : String(n); el.hidden = !n; }
  const link = box.querySelector('a[data-key="profile"]');
  if (link) {
    link.href = '/clients/perfil.html' + (n ? '#peticions' : '');
    link.setAttribute('aria-label', n ? `${t('profile')} (${t('requests')(n)})` : t('profile'));
  }
  const btn = box.querySelector('.acc-btn');
  if (btn && u) btn.setAttribute('aria-label', `${t('menu')}: ${displayName(u)}${n ? ' (' + t('requests')(n) + ')' : ''}`);
}
async function watchRequests() {
  const u = currentUser();
  if (!u || u.role !== 'admin' || reqWatching) return;
  reqWatching = true;
  try {
    const { sb } = await supa();
    const count = async () => {
      const { count: n, error } = await sb.from('contact_requests').select('id', { count: 'exact', head: true }).eq('status', 'new');
      if (error) { console.error(error); return; }
      reqCount = n || 0;
      paintRequests();
    };
    let timer;
    const later = () => { clearTimeout(timer); timer = setTimeout(count, 300); };
    await count();
    sb.channel('compte-sollicituds').on('postgres_changes', { event: '*', schema: 'public', table: 'contact_requests' }, later).subscribe();
    document.addEventListener('peticions:canvi', later);
  } catch (e) {
    console.error(e);
    reqWatching = false;
  }
}

async function logout() {
  const { signOut, rememberRole } = await supa();
  await signOut();
  rememberRole(null);
  if (location.pathname.startsWith('/clients/') || chatStarted) location.reload();
}

// Xat a les pàgines del portfolio: amb sessió, la bombolla grisa (#chat-fab) es canvia pel xat de veritat
// (clients/xat.js), que s'obre al mateix lloc. Només llavors es carrega Supabase.
let chatStarted = false;
async function startChat() {
  const placeholder = document.getElementById('chat-fab');
  const u = currentUser();
  if (!placeholder || !u || chatStarted) return;
  chatStarted = true;
  try {
    const { sb } = await supa();
    const { data } = await sb.auth.getSession();
    if (!data.session) { chatStarted = false; return; }
    await import('./xat.js');
    placeholder.remove();
    document.dispatchEvent(new CustomEvent('area:ready', { detail: { session: data.session, isAdmin: u.role === 'admin' } }));
  } catch (e) {
    console.error(e);
    chatStarted = false;
  }
}

if (box) {
  paint();
  startChat();
  watchRequests();
  document.addEventListener('compte:canvi', () => { paint(); startChat(); watchRequests(); });
  document.addEventListener('lang:canvi', () => { paint(); if (dlg && dlg.open) dlg.paint(); });
  window.addEventListener('storage', (e) => { if (e.key === SESSION_KEY || e.key === ROLE_KEY) paint(); });
  if (askLogin) {
    if (currentUser()) { if (next) location.replace(next); }
    else { openLogin(); if (linkExpired) dlg.say(t('link_error'), 'err'); }
  }
  // Bombolla grisa (sense sessió): obre la finestra d'Accedir en lloc d'anar a l'àrea de clients.
  document.addEventListener('click', (e) => {
    const fab = e.target.closest && e.target.closest('#chat-fab.off');
    if (!fab || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    openLogin();
  });
}

// App instal·lable (manifest.webmanifest) i notificacions push: el service worker es registra a totes les pàgines.
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((e) => console.warn(e)));
}
