// Login con enlace mágico y arranque del área de clientes.
import { sb, isAdmin, sendMagicLink, signOut } from './supabase.js';

const T = {
  es: {
    title: 'Área de clientes · PMQRIEL', h_login: 'Área de<br><span class="accent">clientes</span>',
    login_intro: 'Escribe tu email y te enviaremos un enlace para entrar. Sin contraseñas.',
    email: 'Email', send: 'Enviar enlace', sending: 'Enviando…', logout: 'Salir', admin: 'Admin',
    bad_email: 'Escribe un email válido.',
    sent: 'Listo. Revisa tu correo (y la carpeta de spam) y abre el enlace desde este mismo navegador.',
    wait: 'Has pedido varios enlaces seguidos. Espera un minuto y vuelve a probar.',
    error: 'No se ha podido enviar el enlace. Prueba de nuevo en un momento.',
    link_error: 'El enlace ha caducado o ya se ha usado. Pide uno nuevo.',
    hello: 'Hola', hello_admin: 'Panel de<br><span class="accent">clientes</span>',
    intro: 'Aquí verás tus proyectos y podrás hablar conmigo.',
    intro_admin: 'Todos los clientes, proyectos y mensajes.',
    switch: 'EN',
  },
  en: {
    title: 'Client area · PMQRIEL', h_login: 'Client<br><span class="accent">area</span>',
    login_intro: 'Enter your email and we will send you a link to sign in. No passwords.',
    email: 'Email', send: 'Send link', sending: 'Sending…', logout: 'Sign out', admin: 'Admin',
    bad_email: 'Enter a valid email.',
    sent: 'Done. Check your inbox (and spam folder) and open the link in this same browser.',
    wait: 'You asked for several links in a row. Wait a minute and try again.',
    error: 'The link could not be sent. Try again in a moment.',
    link_error: 'This link has expired or was already used. Ask for a new one.',
    hello: 'Hi', hello_admin: 'Client<br><span class="accent">panel</span>',
    intro: 'Here you can see your projects and talk to me.',
    intro_admin: 'Every client, project and message.',
    switch: 'ES',
  },
};
let lang = 'es';
try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'es'; } catch (e) {}
const t = (k) => T[lang][k];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let current = null; // { session, isAdmin }

function texts() {
  document.documentElement.lang = lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t(el.dataset.t); });
  $('lang').textContent = t('switch');
  if (current) paintArea();
}

function paintArea() {
  const { session, isAdmin: admin } = current;
  $('who').textContent = session.user.email;
  $('admin-badge').hidden = !admin;
  $('hello').innerHTML = admin ? t('hello_admin') : `${t('hello')}<br><span class="accent">${esc(session.user.email.split('@')[0])}</span>`;
  $('area-intro').textContent = t(admin ? 'intro_admin' : 'intro');
}

function msg(text, kind) {
  const el = $('login-msg');
  el.textContent = text;
  el.className = 'form-msg' + (kind ? ' ' + kind : '');
}

async function show(session) {
  const logged = !!session;
  $('login').hidden = logged;
  $('area').hidden = !logged;
  $('who').hidden = $('logout').hidden = !logged;
  if (!logged) {
    current = null;
    $('admin-badge').hidden = true;
    return;
  }
  // Mismo usuario (p. ej. al refrescar el token): no se vuelve a montar el área.
  if (current && current.session.user.id === session.user.id) { current.session = session; return; }
  current = { session, isAdmin: await isAdmin() };
  paintArea();
  document.dispatchEvent(new CustomEvent('area:ready', { detail: current }));
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('email').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg(t('bad_email'), 'err'); $('email').focus(); return; }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = t('sending');
  msg('');
  const { error } = await sendMagicLink(email);
  btn.disabled = false;
  btn.textContent = t('send');
  if (!error) msg(t('sent'), 'ok');
  else msg(t(error.status === 429 ? 'wait' : 'error'), 'err');
});

$('logout').addEventListener('click', async () => {
  await signOut();
  location.reload(); // deja limpio lo que hayan pintado los módulos
});

$('lang').addEventListener('click', () => {
  lang = lang === 'es' ? 'en' : 'es';
  try { localStorage.setItem('lang', lang); } catch (e) {}
  texts();
});

// Enlace caducado o ya usado: Supabase vuelve con #error=...
if (/[#&?]error(_code)?=/.test(location.hash + location.search)) {
  history.replaceState(null, '', location.pathname);
  queueMicrotask(() => msg(t('link_error'), 'err'));
}

texts();
// Los cambios de sesión se procesan de uno en uno (al volver del enlace llegan dos seguidos)
// y fuera del callback, que no debe esperar a otras llamadas de Supabase.
let queue = Promise.resolve();
sb.auth.onAuthStateChange((event, session) => {
  queue = queue.then(() => show(session)).catch((e) => console.error(e)).finally(() => {
    if (location.href.endsWith('#')) history.replaceState(null, '', location.pathname);
    document.body.classList.add('ready');
  });
});
