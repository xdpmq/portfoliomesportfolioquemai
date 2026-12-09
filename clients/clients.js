// Login con correo y contraseña y arranque del área de clientes.
// Solo entran al área el admin y los clientes aceptados; el resto ve el estado de su solicitud.
import { sb, signIn, resetPassword, updatePassword, myStatus, signOut } from './supabase.js';

const T = {
  ca: {
    title: 'Àrea de clients · PMQRIEL', h_login: 'Àrea de<br><span class="accent">clients</span>',
    login_intro: 'Entra amb el teu correu i la teva contrasenya.',
    email: 'Correu', password: 'Contrasenya', enter: 'Entrar', entering: 'Entrant…', logout: 'Sortir', admin: 'Admin',
    forgot: 'Has oblidat la contrasenya?', to_signup: 'Client nou? Demana accés →',
    bad_email: 'Escriu un correu vàlid.', no_password: 'Escriu la teva contrasenya.',
    bad_login: 'El correu o la contrasenya no són correctes.',
    not_confirmed: 'Abans d’entrar, confirma el teu correu amb l’enllaç que t’hem enviat.',
    wait: 'Massa intents seguits. Espera un minut i torna-ho a provar.',
    error: 'No s’ha pogut entrar. Torna-ho a provar d’aquí a una estona.',
    forgot_need_email: 'Escriu el teu correu a dalt i torna a clicar.',
    forgot_sent: 'Si hi ha un compte amb aquest correu, t’arribarà un enllaç per posar una contrasenya nova.',
    link_error: 'L’enllaç ha caducat o ja s’ha fet servir. Demana’n un de nou.',
    h_recover: 'Contrasenya<br><span class="accent">nova</span>', new_password: 'Contrasenya nova (mínim 8 caràcters)',
    save: 'Desar', short_password: 'La contrasenya ha de tenir com a mínim 8 caràcters.',
    hello: 'Hola', hello_admin: 'Tauler de<br><span class="accent">clients</span>',
    intro: 'Aquí veuràs els teus projectes i podràs parlar amb mi.',
    intro_admin: 'Sol·licituds, clients, projectes i missatges.',
    pending_title: 'Sol·licitud<br><span class="accent">enviada</span>',
    pending_text: 'En Pau ha d’acceptar la teva sol·licitud. Quan ho faci, entraràs aquí amb el teu correu i la teva contrasenya.',
    rejected_title: 'Sense<br><span class="accent">accés</span>',
    rejected_text: 'La teva sol·licitud no s’ha acceptat. Si creus que és un error, escriu-me a través de la web.',
    none_title: 'Sense<br><span class="accent">accés</span>',
    none_text: 'Aquest compte encara no té accés a l’àrea de clients.',
  },
  es: {
    title: 'Área de clientes · PMQRIEL', h_login: 'Área de<br><span class="accent">clientes</span>',
    login_intro: 'Entra con tu correo y tu contraseña.',
    email: 'Email', password: 'Contraseña', enter: 'Entrar', entering: 'Entrando…', logout: 'Salir', admin: 'Admin',
    forgot: '¿Has olvidado la contraseña?', to_signup: '¿Cliente nuevo? Solicita acceso →',
    bad_email: 'Escribe un email válido.', no_password: 'Escribe tu contraseña.',
    bad_login: 'El correo o la contraseña no son correctos.',
    not_confirmed: 'Antes de entrar, confirma tu correo con el enlace que te hemos enviado.',
    wait: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.',
    error: 'No se ha podido entrar. Prueba de nuevo en un momento.',
    forgot_need_email: 'Escribe tu correo arriba y vuelve a pulsar.',
    forgot_sent: 'Si hay una cuenta con ese correo, te llegará un enlace para poner una contraseña nueva.',
    link_error: 'El enlace ha caducado o ya se ha usado. Pide uno nuevo.',
    h_recover: 'Nueva<br><span class="accent">contraseña</span>', new_password: 'Contraseña nueva (mínimo 8 caracteres)',
    save: 'Guardar', short_password: 'La contraseña necesita al menos 8 caracteres.',
    hello: 'Hola', hello_admin: 'Panel de<br><span class="accent">clientes</span>',
    intro: 'Aquí verás tus proyectos y podrás hablar conmigo.',
    intro_admin: 'Solicitudes, clientes, proyectos y mensajes.',
    pending_title: 'Solicitud<br><span class="accent">enviada</span>',
    pending_text: 'Pau tiene que aceptar tu solicitud. Cuando lo haga, entrarás aquí con tu correo y tu contraseña.',
    rejected_title: 'Sin<br><span class="accent">acceso</span>',
    rejected_text: 'Tu solicitud no ha sido aceptada. Si crees que es un error, escríbeme a través de la web.',
    none_title: 'Sin<br><span class="accent">acceso</span>',
    none_text: 'Esta cuenta todavía no tiene acceso al área de clientes.',
  },
  en: {
    title: 'Client area · PMQRIEL', h_login: 'Client<br><span class="accent">area</span>',
    login_intro: 'Sign in with your email and password.',
    email: 'Email', password: 'Password', enter: 'Sign in', entering: 'Signing in…', logout: 'Sign out', admin: 'Admin',
    forgot: 'Forgot your password?', to_signup: 'New client? Request access →',
    bad_email: 'Enter a valid email.', no_password: 'Enter your password.',
    bad_login: 'Wrong email or password.',
    not_confirmed: 'Before signing in, confirm your email with the link we sent you.',
    wait: 'Too many attempts in a row. Wait a minute and try again.',
    error: 'Could not sign in. Try again in a moment.',
    forgot_need_email: 'Type your email above and press again.',
    forgot_sent: 'If there is an account with that email, you will get a link to set a new password.',
    link_error: 'This link has expired or was already used. Ask for a new one.',
    h_recover: 'New<br><span class="accent">password</span>', new_password: 'New password (at least 8 characters)',
    save: 'Save', short_password: 'The password needs at least 8 characters.',
    hello: 'Hi', hello_admin: 'Client<br><span class="accent">panel</span>',
    intro: 'Here you can see your projects and talk to me.',
    intro_admin: 'Requests, clients, projects and messages.',
    pending_title: 'Request<br><span class="accent">sent</span>',
    pending_text: 'Pau needs to accept your request. Once it is accepted, you will sign in here with your email and password.',
    rejected_title: 'No<br><span class="accent">access</span>',
    rejected_text: 'Your request was not accepted. If you think this is a mistake, get in touch through the website.',
    none_title: 'No<br><span class="accent">access</span>',
    none_text: 'This account does not have access to the client area yet.',
  },
};
// L'idioma el decideix /lang.js (SiteLang): ca, es o en.
let lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => T[lang][k];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

let current = null;    // { session, isAdmin } cuando hay acceso al área
let waiting = null;    // 'pending' | 'rejected' | 'none' cuando hay sesión sin acceso
let recovering = false; // se ha abierto el enlace de recuperar contraseña

function texts() {
  document.documentElement.lang = lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t(el.dataset.t); });
  $('lang').value = lang;
  if (current) paintArea();
  if (waiting) paintWaiting();
}

function paintArea() {
  const { session, isAdmin: admin } = current;
  $('who').textContent = session.user.email;
  $('admin-badge').hidden = !admin;
  const name = (session.user.user_metadata && session.user.user_metadata.name) || session.user.email.split('@')[0];
  $('hello').innerHTML = admin ? t('hello_admin') : `${t('hello')}<br><span class="accent">${esc(name)}</span>`;
  $('area-intro').textContent = t(admin ? 'intro_admin' : 'intro');
}

function paintWaiting() {
  $('waiting-title').innerHTML = t(waiting + '_title');
  $('waiting-text').textContent = t(waiting + '_text');
}

function msg(id, text, kind) {
  const el = $(id);
  el.textContent = text;
  el.className = 'form-msg' + (kind ? ' ' + kind : '');
}

function screen(name) {
  for (const s of ['login', 'recover', 'waiting', 'area']) $(s).hidden = s !== name;
}

async function show(session) {
  const logged = !!session;
  $('who').hidden = $('logout').hidden = !logged;
  if (!logged) {
    current = waiting = null;
    $('admin-badge').hidden = true;
    screen('login');
    return;
  }
  $('who').textContent = session.user.email;
  if (recovering) { screen('recover'); return; }
  // Mismo usuario (p. ej. al refrescar el token): no se vuelve a montar el área.
  if (current && current.session.user.id === session.user.id) { current.session = session; return; }
  const status = await myStatus();
  if (status !== 'admin' && status !== 'client') {
    current = null;
    waiting = status === 'pending' || status === 'rejected' ? status : 'none';
    paintWaiting();
    screen('waiting');
    return;
  }
  waiting = null;
  current = { session, isAdmin: status === 'admin' };
  paintArea();
  screen('area');
  document.dispatchEvent(new CustomEvent('area:ready', { detail: current }));
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('email').value.trim().toLowerCase();
  const password = $('password').value;
  if (!validEmail(email)) { msg('login-msg', t('bad_email'), 'err'); $('email').focus(); return; }
  if (!password) { msg('login-msg', t('no_password'), 'err'); $('password').focus(); return; }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = t('entering');
  msg('login-msg', '');
  const { error } = await signIn(email, password);
  btn.disabled = false;
  btn.textContent = t('enter');
  if (!error) { $('password').value = ''; return; } // onAuthStateChange pinta el resto
  const code = error.code || '';
  msg('login-msg', t(code === 'email_not_confirmed' ? 'not_confirmed' : error.status === 429 ? 'wait' : error.status === 400 ? 'bad_login' : 'error'), 'err');
});

$('forgot').addEventListener('click', async () => {
  const email = $('email').value.trim().toLowerCase();
  if (!validEmail(email)) { msg('login-msg', t('forgot_need_email'), 'err'); $('email').focus(); return; }
  const { error } = await resetPassword(email);
  if (error && error.status === 429) msg('login-msg', t('wait'), 'err');
  else msg('login-msg', t('forgot_sent'), 'ok');
});

$('recover-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = $('new-password').value;
  if (password.length < 8) { msg('recover-msg', t('short_password'), 'err'); return; }
  const { data, error } = await updatePassword(password);
  if (error) { msg('recover-msg', t('error'), 'err'); return; }
  recovering = false;
  $('new-password').value = '';
  const { data: s } = await sb.auth.getSession();
  queue = queue.then(() => show(s.session || (data && data.session)));
});

$('logout').addEventListener('click', async () => {
  await signOut();
  location.reload(); // deja limpio lo que hayan pintado los módulos
});

// Dins de l'àrea, el tauler i el xat es tornen a carregar en el nou idioma; fora, només canvien els textos.
SiteLang.picker($('lang'), (v) => {
  if (current) { location.reload(); return; }
  lang = v;
  texts();
});

// Enlace caducado o ya usado: Supabase vuelve con #error=...
if (/[#&?]error(_code)?=/.test(location.hash + location.search)) {
  history.replaceState(null, '', location.pathname);
  queueMicrotask(() => msg('login-msg', t('link_error'), 'err'));
}

texts();
// Los cambios de sesión se procesan de uno en uno y fuera del callback,
// que no debe esperar a otras llamadas de Supabase.
let queue = Promise.resolve();
sb.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') recovering = true;
  queue = queue.then(() => show(session)).catch((e) => console.error(e)).finally(() => {
    if (location.href.endsWith('#')) history.replaceState(null, '', location.pathname);
    document.body.classList.add('ready');
  });
});
