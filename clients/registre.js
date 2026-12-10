// Crear el compte d'un client nou (/clients/registre.html?i=<invitació>).
// Només funciona amb l'enllaç que en Pau genera en acceptar una petició del formulari de Contacte
// (public.invites). Amb l'enllaç, el compte entra directament com a client.
import { sb, signUp, rememberRole } from './supabase.js';

const T = {
  ca: {
    title: 'Crear compte · pmq',
    name: 'Nom', email: 'Correu', password: 'Contrasenya', hint: 'Mínim 8 caràcters', show: 'Mostra la contrasenya', hide: 'Amaga la contrasenya', password2: 'Confirmar contrasenya',
    send: 'Crear compte', sending: 'Creant…', checking: 'Comprovant l’enllaç…',
    invalid: 'Aquest enllaç no és vàlid o ja s’ha fet servir. Si encara no ets client, escriu-me des del formulari de contacte.',
    no_name: 'Escriu el teu nom.', bad_email: 'Escriu un correu vàlid.',
    short_password: 'La contrasenya ha de tenir com a mínim 8 caràcters.', diff_password: 'Les contrasenyes no coincideixen.',
    weak_password: 'Aquesta contrasenya és massa fàcil. Prova’n una de més llarga.',
    exists: 'Ja hi ha un compte amb aquest correu. Entra amb Accedir.',
    done: 'Compte creat! Ja pots entrar a l’àrea de clients amb el teu correu i la teva contrasenya.',
    wait: 'Massa intents seguits. Espera uns minuts i torna-ho a provar.',
    error: 'No s’ha pogut crear el compte. Torna-ho a provar d’aquí a una estona.',
  },
  es: {
    title: 'Crear cuenta · pmq',
    name: 'Nombre', email: 'Email', password: 'Contraseña', hint: 'Mínimo 8 caracteres', show: 'Mostrar la contraseña', hide: 'Ocultar la contraseña', password2: 'Confirmar contraseña',
    send: 'Crear cuenta', sending: 'Creando…', checking: 'Comprobando el enlace…',
    invalid: 'Este enlace no es válido o ya se ha usado. Si aún no eres cliente, escríbeme desde el formulario de contacto.',
    no_name: 'Escribe tu nombre.', bad_email: 'Escribe un email válido.',
    short_password: 'La contraseña necesita al menos 8 caracteres.', diff_password: 'Las contraseñas no coinciden.',
    weak_password: 'Esa contraseña es demasiado fácil. Prueba con otra más larga.',
    exists: 'Ya hay una cuenta con ese correo. Entra con Acceder.',
    done: '¡Cuenta creada! Ya puedes entrar en el área de clientes con tu correo y tu contraseña.',
    wait: 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.',
    error: 'No se ha podido crear la cuenta. Prueba de nuevo en un momento.',
  },
  en: {
    title: 'Create account · pmq',
    name: 'Name', email: 'Email', password: 'Password', hint: 'At least 8 characters', show: 'Show password', hide: 'Hide password', password2: 'Confirm password',
    send: 'Create account', sending: 'Creating…', checking: 'Checking the link…',
    invalid: 'This link is not valid or has already been used. If you are not a client yet, write to me from the contact form.',
    no_name: 'Enter your name.', bad_email: 'Enter a valid email.',
    short_password: 'The password needs at least 8 characters.', diff_password: 'The passwords do not match.',
    weak_password: 'That password is too easy to guess. Try a longer one.',
    exists: 'There is already an account with that email. Sign in with Sign in.',
    done: 'Account created! You can now sign in to the client area with your email and password.',
    wait: 'Too many attempts in a row. Wait a few minutes and try again.',
    error: 'Could not create the account. Try again in a moment.',
  },
};
// L'idioma el decideix /lang.js (SiteLang): ca, es o en.
let lang = globalThis.SiteLang ? SiteLang.get() : 'es';
const t = (k) => T[lang][k];
const $ = (id) => document.getElementById(id);
const invite = new URLSearchParams(location.search).get('i') || '';
let state = 'checking'; // checking | invalid | form | done

function texts() {
  document.documentElement.lang = lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t(el.dataset.t); });
  document.querySelectorAll('.reg-eye').forEach(eyeLabel);
  document.querySelectorAll('.reg-err').forEach((el) => { if (el.dataset.k && el.dataset.k !== 'short_password') el.textContent = t(el.dataset.k); });
  if (state === 'checking' || state === 'invalid' || state === 'done') msg(t(state), state === 'invalid' ? 'err' : state === 'done' ? 'ok' : '');
}

// Errors al costat de cada camp (es netegen en tornar-hi a escriure).
function fieldErr(id, key) {
  const el = $(id + '-err');
  el.dataset.k = key || '';
  // La llargada mínima ja la diu la pista de sota la contrasenya: només es posa en vermell.
  el.textContent = key && key !== 'short_password' ? t(key) : '';
  $(id).closest('.reg-field').classList.toggle('bad', !!key);
  if (key) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
}

// Botó per veure o amagar la contrasenya.
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.5 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';
function eyeLabel(btn) {
  const shown = $(btn.dataset.for).type === 'text';
  btn.innerHTML = shown ? EYE_OFF : EYE;
  btn.setAttribute('aria-label', t(shown ? 'hide' : 'show'));
  btn.title = t(shown ? 'hide' : 'show');
  btn.setAttribute('aria-pressed', shown ? 'true' : 'false');
}
document.querySelectorAll('.reg-eye').forEach((btn) => btn.addEventListener('click', () => {
  const inp = $(btn.dataset.for);
  inp.type = inp.type === 'password' ? 'text' : 'password';
  eyeLabel(btn);
  inp.focus();
}));

// Indicacions en directe: llargada mínima i coincidència de les contrasenyes.
function live() {
  const p1 = $('password').value, p2 = $('password2').value;
  $('password-hint').classList.toggle('ok', p1.length >= 8);
  $('password2').closest('.reg-field').classList.toggle('match', p2.length >= 8 && p1 === p2);
}
['name', 'email', 'password', 'password2'].forEach((id) => $(id).addEventListener('input', () => {
  if ($(id + '-err').dataset.k) fieldErr(id, '');
  if (id === 'password' && $('password2-err').dataset.k === 'diff_password') fieldErr('password2', '');
  live();
}));

function msg(text, kind) {
  $('msg').textContent = text;
  $('msg').className = 'form-msg' + (kind ? ' ' + kind : '');
}

async function check() {
  if (!/^[0-9a-f-]{36}$/i.test(invite)) { state = 'invalid'; texts(); return; }
  const { data, error } = await sb.rpc('invite_info', { invite });
  const row = !error && data && data[0];
  if (!row) { state = 'invalid'; texts(); return; }
  state = 'form';
  msg('');
  if (row.name) $('name').value = row.name;
  if (row.email) $('email').value = row.email;
  $('signup-form').hidden = false;
  $(row.name ? (row.email ? 'password' : 'email') : 'name').focus();
}

$('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = (id) => $(id).value.trim();
  const email = v('email').toLowerCase();
  const password = $('password').value;
  const errs = [
    ['name', !v('name') && 'no_name'],
    ['email', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && 'bad_email'],
    ['password', password.length < 8 && 'short_password'],
    ['password2', password.length >= 8 && password !== $('password2').value && 'diff_password'],
  ];
  errs.forEach(([id, k]) => fieldErr(id, k));
  const first = errs.find(([, k]) => k);
  if (first) { msg(''); $(first[0]).focus(); return; }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = t('sending');
  msg('');
  const { data, error } = await signUp({ email, password, name: v('name'), invite });
  btn.disabled = false;
  btn.textContent = t('send');
  if (error) {
    if (error.code === 'weak_password') { fieldErr('password', 'weak_password'); $('password').focus(); return; }
    if (error.code === 'user_already_exists') { fieldErr('email', 'exists'); $('email').focus(); return; }
    msg(t(error.status === 429 ? 'wait' : 'error'), 'err');
    return;
  }
  $('signup-form').hidden = true;
  state = 'done';
  texts();
  // Sense confirmació de correu, Supabase ja torna la sessió: directe a l'àrea de clients.
  if (data && data.session) { rememberRole('client'); location.href = '/clients/'; }
});

SiteLang.picker($('lang'), (v) => { lang = v; texts(); });

texts();
check();
