// Pàgina de perfil (/clients/perfil.html): avatar, nom, contrasenya i, per als clients,
// els seus projectes actius amb el nom i la imatge editables. Necessita supabase/migrations/20261210000000_perfil.sql.
import { sb } from './supabase.js';
import { AVATARS } from './config.js';
import { avatar } from './compte.js';
import { volume, setVolume, ding, VOL_MAX } from './avisos.js';
import { start, lang, h, uid, cleanName, signIcons, projectIcon } from './pagina.js';

const T = {
  ca: {
    title: 'Perfil · pmq', h: '<span class="hl">Perfil</span>', intro: 'Les teves dades i els teus projectes.', intro_admin: 'Les teves dades, les sol·licituds de client, els teus clients i els teus projectes.',
    avatar: 'Avatar', upload: 'Pujar imatge', remove: 'Treure', avatar_hint: 'PNG, JPG, WEBP o GIF, fins a 5 MB.',
    data: 'Dades personals', name: 'Nom', email: 'Correu', email_hint: 'Per canviar el correu, escriu-me.', save: 'Desar',
    password: 'Contrasenya', new_password: 'Contrasenya nova (mínim 8 caràcters)', repeat: 'Repeteix la contrasenya', change_password: 'Canviar contrasenya',
    projects: 'Els meus projectes', projects_intro: 'Projectes actius on participes. Pots canviar-ne el nom i la imatge.',
    no_projects: 'Encara no tens cap projecte actiu.', project_name: 'Nom del projecte',
    icon_img: 'Imatge de la icona', chat: 'Obrir el xat',
    saved: 'Desat.', saving: 'Desant…', error: 'No s’ha pogut desar. Torna-ho a provar.', too_big: 'La imatge passa de 5 MB.',
    not_image: 'Tria una imatge.', no_name: 'Escriu un nom.', short_password: 'La contrasenya ha de tenir com a mínim 8 caràcters.',
    diff_password: 'Les contrasenyes no coincideixen.', weak_password: 'Aquesta contrasenya és massa fàcil. Prova’n una de més llarga.',
    password_saved: 'Contrasenya canviada.', same_password: 'La contrasenya nova ha de ser diferent de l’actual.',
    sound: 'So de les notificacions', sound_intro: 'Volum del so que fan els missatges i els encàrrecs nous. Es desa al teu compte.',
    volume: 'Volum', test: 'Provar el so', muted_hint: 'A 0 % les notificacions no sonen.',
    need_sql: 'Falta aplicar l’actualització de la base de dades (perfil.sql).',
  },
  es: {
    title: 'Perfil · pmq', h: '<span class="hl">Perfil</span>', intro: 'Tus datos y tus proyectos.', intro_admin: 'Tus datos, las solicitudes de cliente, tus clientes y tus proyectos.',
    avatar: 'Avatar', upload: 'Subir imagen', remove: 'Quitar', avatar_hint: 'PNG, JPG, WEBP o GIF, hasta 5 MB.',
    data: 'Datos personales', name: 'Nombre', email: 'Correo', email_hint: 'Para cambiar el correo, escríbeme.', save: 'Guardar',
    password: 'Contraseña', new_password: 'Contraseña nueva (mínimo 8 caracteres)', repeat: 'Repite la contraseña', change_password: 'Cambiar contraseña',
    projects: 'Mis proyectos', projects_intro: 'Proyectos activos en los que participas. Puedes cambiar su nombre y su imagen.',
    no_projects: 'Todavía no tienes ningún proyecto activo.', project_name: 'Nombre del proyecto',
    icon_img: 'Imagen del icono', chat: 'Abrir el chat',
    saved: 'Guardado.', saving: 'Guardando…', error: 'No se ha podido guardar. Prueba otra vez.', too_big: 'La imagen pasa de 5 MB.',
    not_image: 'Elige una imagen.', no_name: 'Escribe un nombre.', short_password: 'La contraseña necesita al menos 8 caracteres.',
    diff_password: 'Las contraseñas no coinciden.', weak_password: 'Esa contraseña es demasiado fácil. Prueba con otra más larga.',
    password_saved: 'Contraseña cambiada.', same_password: 'La contraseña nueva tiene que ser distinta de la actual.',
    sound: 'Sonido de las notificaciones', sound_intro: 'Volumen del sonido de los mensajes y los encargos nuevos. Se guarda en tu cuenta.',
    volume: 'Volumen', test: 'Probar el sonido', muted_hint: 'Al 0 % las notificaciones no suenan.',
    need_sql: 'Falta aplicar la actualización de la base de datos (perfil.sql).',
  },
  en: {
    title: 'Profile · pmq', h: '<span class="hl">Profile</span>', intro: 'Your details and your projects.', intro_admin: 'Your details, client requests, your clients and your projects.',
    avatar: 'Avatar', upload: 'Upload image', remove: 'Remove', avatar_hint: 'PNG, JPG, WEBP or GIF, up to 5 MB.',
    data: 'Personal details', name: 'Name', email: 'Email', email_hint: 'To change your email, write to me.', save: 'Save',
    password: 'Password', new_password: 'New password (at least 8 characters)', repeat: 'Repeat the password', change_password: 'Change password',
    projects: 'My projects', projects_intro: 'Active projects you are part of. You can change their name and image.',
    no_projects: 'You have no active projects yet.', project_name: 'Project name',
    icon_img: 'Icon image', chat: 'Open the chat',
    saved: 'Saved.', saving: 'Saving…', error: 'Could not save. Please try again.', too_big: 'The image is over 5 MB.',
    not_image: 'Pick an image.', no_name: 'Enter a name.', short_password: 'The password needs at least 8 characters.',
    diff_password: 'The passwords do not match.', weak_password: 'That password is too easy to guess. Try a longer one.',
    password_saved: 'Password changed.', same_password: 'The new password must be different from the current one.',
    sound: 'Notification sound', sound_intro: 'Volume of the sound for new messages and orders. Saved to your account.',
    volume: 'Volume', test: 'Test the sound', muted_hint: 'At 0 % notifications make no sound.',
    need_sql: 'The database update (perfil.sql) has not been applied yet.',
  },
};
const t = (k) => (T[lang] || T.es)[k];
const MAX = 5 * 1024 * 1024;
const root = document.getElementById('perfil');
let user = null;

const field = (label, input, hint) => h('label', { class: 'pg-field' }, h('span', { class: 'label' }, label), input, hint ? h('small', { class: 'muted' }, hint) : null);
const msgEl = () => h('p', { class: 'form-msg', role: 'status', 'aria-live': 'polite' });
const say = (el, text, kind) => { el.textContent = text || ''; el.className = 'form-msg' + (kind ? ' ' + kind : ''); };
const sqlMissing = (e) => e && (e.code === 'PGRST202' || /bucket not found|update_my_/i.test(e.message || ''));
const refreshHeader = () => document.dispatchEvent(new CustomEvent('compte:canvi'));

// ---------- Avatar ----------
function avatarSection() {
  const msg = msgEl();
  const preview = h('div', { class: 'pg-ava-wrap' }, avatar(user, 'acc-ava pg-ava'));
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
  const remove = h('button', { type: 'button', class: 'pj-btn', hidden: !user.user_metadata?.avatar_path }, t('remove'));
  const paintAva = () => { preview.replaceChildren(avatar(user, 'acc-ava pg-ava')); remove.hidden = !user.user_metadata?.avatar_path; };
  async function setPath(path) {
    const old = user.user_metadata?.avatar_path;
    const { data, error } = await sb.auth.updateUser({ data: { avatar_path: path } });
    if (error) throw error;
    user = data.user;
    if (old && old !== path) sb.storage.from(AVATARS).remove([old]).then(({ error: e }) => e && console.warn(e));
    paintAva();
    refreshHeader();
  }
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) { say(msg, t('not_image'), 'err'); return; }
    if (f.size > MAX) { say(msg, t('too_big'), 'err'); return; }
    say(msg, t('saving'));
    try {
      const path = `${user.id}/${uid()}-${cleanName(f.name)}`;
      const up = await sb.storage.from(AVATARS).upload(path, f, { contentType: f.type });
      if (up.error) throw up.error;
      await setPath(path);
      say(msg, t('saved'), 'ok');
    } catch (e) { console.error(e); say(msg, t(sqlMissing(e) ? 'need_sql' : 'error'), 'err'); }
  });
  remove.addEventListener('click', async () => {
    try { await setPath(null); say(msg, t('saved'), 'ok'); } catch (e) { console.error(e); say(msg, t('error'), 'err'); }
  });
  return h('section', { class: 'pg-card' },
    h('h2', { class: 'pg-h' }, t('avatar')),
    h('div', { class: 'pg-ava-row' }, preview,
      h('div', { class: 'pg-col' },
        h('div', { class: 'pg-btns' }, h('button', { type: 'button', class: 'pj-btn', onclick: () => file.click() }, t('upload')), remove, file),
        h('small', { class: 'muted' }, t('avatar_hint')))),
    msg);
}

// ---------- Nom ----------
function dataSection(isAdmin) {
  const msg = msgEl();
  const name = h('input', { name: 'name', maxlength: 120, autocomplete: 'name', value: user.user_metadata?.name || '' });
  const form = h('form', { class: 'pg-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const v = name.value.trim();
    if (!v) { say(msg, t('no_name'), 'err'); name.focus(); return; }
    say(msg, t('saving'));
    try {
      const { data, error } = await sb.auth.updateUser({ data: { name: v } });
      if (error) throw error;
      user = data.user;
      // La fitxa de client és el nom que veu Pau al tauler i al xat.
      if (!isAdmin) {
        const r = await sb.rpc('update_my_name', { new_name: v });
        if (r.error) { say(msg, t(sqlMissing(r.error) ? 'need_sql' : 'error'), 'err'); refreshHeader(); return; }
      }
      refreshHeader();
      say(msg, t('saved'), 'ok');
    } catch (err) { console.error(err); say(msg, t('error'), 'err'); }
  } },
    field(t('name'), name),
    field(t('email'), h('input', { type: 'email', value: user.email || '', disabled: true }), isAdmin ? null : t('email_hint')),
    h('div', { class: 'pg-btns' }, h('button', { type: 'submit', class: 'btn primary' }, t('save'))),
    msg);
  return h('section', { class: 'pg-card' }, h('h2', { class: 'pg-h' }, t('data')), form);
}

// ---------- Contrasenya ----------
function passwordSection() {
  const msg = msgEl();
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const form = h('form', { class: 'pg-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (p1.value.length < 8) { say(msg, t('short_password'), 'err'); p1.focus(); return; }
    if (p1.value !== p2.value) { say(msg, t('diff_password'), 'err'); p2.focus(); return; }
    say(msg, t('saving'));
    const { error } = await sb.auth.updateUser({ password: p1.value });
    if (error) {
      console.error(error);
      say(msg, t(error.code === 'weak_password' ? 'weak_password' : error.code === 'same_password' ? 'same_password' : 'error'), 'err');
      return;
    }
    p1.value = p2.value = '';
    say(msg, t('password_saved'), 'ok');
  } },
    field(t('new_password'), p1), field(t('repeat'), p2),
    h('div', { class: 'pg-btns' }, h('button', { type: 'submit', class: 'btn primary' }, t('change_password'))),
    msg);
  return h('section', { class: 'pg-card' }, h('h2', { class: 'pg-h' }, t('password')), form);
}

// ---------- So de les notificacions ----------
function soundSection() {
  const msg = msgEl();
  const pct = (v) => `${Math.round(v * 100)} %`;
  const range = h('input', { type: 'range', min: 0, max: VOL_MAX * 100, step: 10, value: Math.round(volume() * 100), 'aria-label': t('volume') });
  const out = h('output', { class: 'pg-vol-val' }, pct(volume()));
  const hint = h('small', { class: 'muted' }, t('muted_hint'));
  let timer = null;
  const paint = () => { const v = range.value / 100; out.textContent = pct(v); hint.hidden = v > 0; range.style.setProperty('--p', `${(range.value / range.max) * 100}%`); };
  range.addEventListener('input', () => { setVolume(range.value / 100); paint(); say(msg, ''); });
  // En deixar anar el control: sona amb el volum nou i es desa al compte.
  range.addEventListener('change', () => {
    const v = range.value / 100;
    ding({ force: true, vol: v });
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const { data, error } = await sb.auth.updateUser({ data: { notif_volume: v } });
      if (error) { console.error(error); say(msg, t('error'), 'err'); return; }
      user = data.user;
      say(msg, t('saved'), 'ok');
    }, 400);
  });
  paint();
  return h('section', { class: 'pg-card' },
    h('h2', { class: 'pg-h' }, t('sound')),
    h('p', { class: 'muted pg-intro' }, t('sound_intro')),
    h('div', { class: 'pg-field' }, h('span', { class: 'label' }, t('volume')),
      h('div', { class: 'pg-vol' }, range, out), hint),
    h('div', { class: 'pg-btns' }, h('button', { type: 'button', class: 'pj-btn', onclick: () => ding({ force: true, vol: range.value / 100 }) }, t('test'))),
    msg);
}

// ---------- Projectes (clients) ----------
async function projectsSection() {
  const sec = h('section', { class: 'pg-card pg-wide' }, h('h2', { class: 'pg-h' }, t('projects')), h('p', { class: 'muted pg-intro' }, t('projects_intro')));
  const { data, error } = await sb.from('projects').select('id,title,icon,icon_path,color,status').eq('status', 'active').order('created_at', { ascending: false });
  if (error) { console.error(error); sec.append(h('p', { class: 'form-msg err' }, t('error'))); return sec; }
  if (!data.length) { sec.append(h('p', { class: 'muted' }, t('no_projects'))); return sec; }
  const urls = await signIcons(data);
  sec.append(h('ul', { class: 'pg-projects' }, data.map((p) => projectRow(p, urls))));
  return sec;
}

function projectRow(p, urls) {
  const msg = msgEl();
  let img = null;           // { file, url } imatge nova triada
  let clearImg = false;     // treure la imatge actual
  const title = h('input', { name: 'title', maxlength: 120, value: p.title || '', 'aria-label': t('project_name') });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const preview = h('span', { class: 'pg-pv' });
  const removeImg = h('button', { type: 'button', class: 'pj-btn' }, t('remove'));
  const paintPv = () => {
    const cur = { ...p, title: title.value, icon_path: clearImg ? null : p.icon_path };
    const u = new Map(urls);
    if (img) { cur.icon_path = '__new'; u.set('__new', img.url); }
    preview.replaceChildren(projectIcon(cur, u, 'pg-picon big'));
    removeImg.hidden = !(img || (!clearImg && p.icon_path));
  };
  title.addEventListener('input', paintPv);
  file.addEventListener('change', () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) { say(msg, t('not_image'), 'err'); return; }
    if (f.size > MAX) { say(msg, t('too_big'), 'err'); return; }
    img = { file: f, url: URL.createObjectURL(f) };
    clearImg = false;
    paintPv();
  });
  removeImg.addEventListener('click', () => { img = null; clearImg = true; paintPv(); });
  const form = h('form', { class: 'pg-project', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (!title.value.trim()) { say(msg, t('no_name'), 'err'); title.focus(); return; }
    say(msg, t('saving'));
    try {
      let path = null;
      if (img) {
        path = `${p.id}/icon/${uid()}-${cleanName(img.file.name)}`;
        const up = await sb.storage.from('project-files').upload(path, img.file, { contentType: img.file.type || undefined });
        if (up.error) throw up.error;
      }
      const { data, error } = await sb.rpc('update_my_project', {
        p: p.id, new_title: title.value.trim(), new_icon: '', new_icon_path: path, set_icon_path: !!img || clearImg,
      });
      if (error) throw error;
      if (path) { const m = await signIcons([data]); m.forEach((v, k) => urls.set(k, v)); }
      Object.assign(p, data);
      img = null; clearImg = false;
      paintPv();
      say(msg, t('saved'), 'ok');
    } catch (err) { console.error(err); say(msg, t(sqlMissing(err) ? 'need_sql' : 'error'), 'err'); }
  } },
    preview,
    h('div', { class: 'pg-col pg-grow' },
      field(t('project_name'), title),
      h('div', { class: 'pg-icon-row' },
        h('div', { class: 'pg-field' }, h('span', { class: 'label' }, t('icon_img')),
          h('div', { class: 'pg-btns' }, h('button', { type: 'button', class: 'pj-btn', onclick: () => file.click() }, t('upload')), removeImg, file))),
      h('div', { class: 'pg-btns' },
        h('button', { type: 'submit', class: 'btn primary' }, t('save')),
        h('button', { type: 'button', class: 'pj-btn', onclick: () => document.dispatchEvent(new CustomEvent('projecte:obert', { detail: { projectId: p.id } })) }, t('chat'))),
      msg));
  paintPv();
  return h('li', null, form);
}

(async () => {
  const ctx = await start({ ca: T.ca.title, es: T.es.title, en: T.en.title });
  if (!ctx) return;
  user = ctx.session.user;
  const hero = h('section', { class: 'hero area-hero' }, h('h1', { class: 'display' }), h('p', null, t(ctx.isAdmin ? 'intro_admin' : 'intro')));
  hero.firstChild.innerHTML = t('h');
  const grid = h('div', { class: 'pg-grid' }, avatarSection(), dataSection(ctx.isAdmin), passwordSection(), soundSection());
  root.replaceChildren(hero, grid);
  if (!ctx.isAdmin) grid.append(await projectsSection());
})().catch((e) => { console.error(e); document.body.classList.add('ready'); });
