// Crear el compte d'un client nou (/clients/registre.html?i=<invitació>).
// Només funciona amb l'enllaç que en Pau genera en acceptar una petició del formulari de Contacte
// (public.invites). Amb l'enllaç, el compte entra directament com a client.
import { sb, signUp, rememberRole } from './supabase.js';

const T = {
  ca: {
    title: 'Crear compte · pmq',
    name: 'Nom', email: 'Correu', password: 'Contrasenya (mínim 8 caràcters)', password2: 'Confirmar contrasenya',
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
    name: 'Nombre', email: 'Email', password: 'Contraseña (mínimo 8 caracteres)', password2: 'Confirmar contraseña',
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
    name: 'Name', email: 'Email', password: 'Password (at least 8 characters)', password2: 'Confirm password',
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
  if (state === 'checking' || state === 'invalid' || state === 'done') msg(t(state), state === 'invalid' ? 'err' : state === 'done' ? 'ok' : '');
}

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
  if (!v('name')) { msg(t('no_name'), 'err'); $('name').focus(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg(t('bad_email'), 'err'); $('email').focus(); return; }
  if (password.length < 8) { msg(t('short_password'), 'err'); $('password').focus(); return; }
  if (password !== $('password2').value) { msg(t('diff_password'), 'err'); $('password2').focus(); return; }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = t('sending');
  msg('');
  const { data, error } = await signUp({ email, password, name: v('name'), invite });
  btn.disabled = false;
  btn.textContent = t('send');
  if (error) {
    msg(t(error.status === 429 ? 'wait' : error.code === 'weak_password' ? 'weak_password' : error.code === 'user_already_exists' ? 'exists' : 'error'), 'err');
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
