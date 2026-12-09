// Formulario de registro de clientes nuevos (/clients/registre.html).
// Crea la cuenta con correo y contraseña; la base de datos guarda una solicitud pendiente
// que Pau acepta o rechaza desde su panel. Hasta entonces la cuenta no ve nada.
import { signUp, signOut } from './supabase.js';

const T = {
  es: {
    title: 'Solicitar acceso · PMQRIEL', to_login: 'Ya tengo cuenta', h_signup: 'Solicitar<br><span class="accent">acceso</span>',
    intro: 'Cuéntame quién eres. Recibiré tu solicitud y, cuando la acepte, podrás entrar al área de clientes con tu correo y tu contraseña.',
    name: 'Nombre', email: 'Email', company: 'Canal o empresa (opcional)', message: '¿Qué necesitas? (opcional)',
    password: 'Contraseña (mínimo 8 caracteres)', password2: 'Repite la contraseña', send: 'Enviar solicitud', sending: 'Enviando…',
    no_name: 'Escribe tu nombre.', bad_email: 'Escribe un email válido.',
    short_password: 'La contraseña necesita al menos 8 caracteres.', diff_password: 'Las contraseñas no coinciden.',
    weak_password: 'Esa contraseña es demasiado fácil. Prueba con otra más larga.',
    done: 'Solicitud enviada. Te hemos mandado un correo para confirmar tu dirección: ábrelo. Cuando Pau acepte la solicitud, podrás entrar con tu correo y tu contraseña.',
    wait: 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.',
    error: 'No se ha podido enviar. Prueba de nuevo en un momento.', switch: 'EN',
  },
  en: {
    title: 'Request access · PMQRIEL', to_login: 'I already have an account', h_signup: 'Request<br><span class="accent">access</span>',
    intro: 'Tell me who you are. I will get your request and, once I accept it, you can sign in to the client area with your email and password.',
    name: 'Name', email: 'Email', company: 'Channel or company (optional)', message: 'What do you need? (optional)',
    password: 'Password (at least 8 characters)', password2: 'Repeat the password', send: 'Send request', sending: 'Sending…',
    no_name: 'Enter your name.', bad_email: 'Enter a valid email.',
    short_password: 'The password needs at least 8 characters.', diff_password: 'The passwords do not match.',
    weak_password: 'That password is too easy to guess. Try a longer one.',
    done: 'Request sent. We have emailed you a link to confirm your address: open it. Once Pau accepts the request, you can sign in with your email and password.',
    wait: 'Too many attempts in a row. Wait a few minutes and try again.',
    error: 'Could not send. Try again in a moment.', switch: 'ES',
  },
};
let lang = 'es';
try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'es'; } catch (e) {}
const t = (k) => T[lang][k];
const $ = (id) => document.getElementById(id);

function texts() {
  document.documentElement.lang = lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t(el.dataset.t); });
  $('lang').textContent = t('switch');
}

function msg(text, kind) {
  $('msg').textContent = text;
  $('msg').className = 'form-msg' + (kind ? ' ' + kind : '');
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
  const { data, error } = await signUp({ email, password, name: v('name'), company: v('company'), message: v('message') });
  btn.disabled = false;
  btn.textContent = t('send');
  if (error) {
    msg(t(error.status === 429 ? 'wait' : error.code === 'weak_password' ? 'weak_password' : 'error'), 'err');
    return;
  }
  // Si Supabase no pide confirmar el correo, devuelve una sesión: la cerramos, aún no tiene acceso.
  if (data && data.session) await signOut();
  $('signup-form').reset();
  $('signup-form').querySelectorAll('input, textarea, button').forEach((el) => { el.disabled = true; });
  msg(t('done'), 'ok');
});

$('lang').addEventListener('click', () => {
  lang = lang === 'es' ? 'en' : 'es';
  try { localStorage.setItem('lang', lang); } catch (e) {}
  texts();
});

texts();
