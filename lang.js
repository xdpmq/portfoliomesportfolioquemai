// Idioma de la web (portfolio i àrea de clients): català, castellà o anglès.
// Es guarda a localStorage ('lang'). Si no s'ha triat mai, es fa servir l'idioma del navegador.
// Cada pàgina posa un <div class="lang-pick" id="lang"></div> i crida SiteLang.picker(select, (nou) => { ...tornar a pintar... }).
(function (g) {
  const LANGS = [
    { code: 'ca', short: 'CAT', name: 'Català', locale: 'ca-ES' },
    { code: 'es', short: 'ESP', name: 'Español', locale: 'es-ES' },
    { code: 'en', short: 'ENG', name: 'English', locale: 'en-GB' },
  ];
  const CODES = LANGS.map((l) => l.code);

  function fromBrowser() {
    const list = (g.navigator && (g.navigator.languages || [g.navigator.language])) || [];
    for (const l of list) {
      const c = String(l || '').slice(0, 2).toLowerCase();
      if (CODES.includes(c)) return c;
    }
    return 'es';
  }

  function get() {
    try {
      const v = g.localStorage.getItem('lang');
      if (CODES.includes(v)) return v;
    } catch (e) {}
    return fromBrowser();
  }

  function set(code) {
    if (!CODES.includes(code)) return;
    try { g.localStorage.setItem('lang', code); } catch (e) {}
    if (g.document) {
      g.document.documentElement.lang = code;
      g.document.dispatchEvent(new CustomEvent('lang:canvi', { detail: code }));
    }
  }

  const locale = (code) => (LANGS.find((l) => l.code === code) || LANGS[1]).locale;

  // Banderes en SVG (els emojis de bandera no surten a Windows i no n'hi ha de la senyera).
  const svg = (w, h, body) => 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`);
  const FLAGS = {
    ca: svg(9, 6, '<rect width="9" height="6" fill="#FCDD09"/>' +
      [2, 4, 6, 8].map((i) => `<rect y="${(i - 1) * 6 / 9}" width="9" height="${6 / 9}" fill="#DA121A"/>`).join('')),
    es: svg(3, 2, '<rect width="3" height="2" fill="#AA151B"/><rect y=".5" width="3" height="1" fill="#F1BF00"/>'),
    en: svg(60, 30, '<clipPath id="t"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath>' +
      '<rect width="60" height="30" fill="#012169"/><path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/>' +
      '<path d="M0,0L60,30M60,0L0,30" clip-path="url(#t)" stroke="#C8102E" stroke-width="4"/>' +
      '<path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/>'),
  };

  // Desplegable propi (un <select> no pot mostrar imatges): botó amb la bandera i l'idioma actual,
  // i una llista amb les tres opcions. Es tanca amb Esc, en clicar fora o en triar.
  function picker(box, onChange) {
    if (!box) return;
    const d = g.document;
    const el = (tag, attrs, ...kids) => {
      const e = d.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
      e.append(...kids);
      return e;
    };
    const label = (l) => [el('img', { class: 'flag', src: FLAGS[l.code], alt: '', width: '20', height: '14' }), el('span', { lang: l.code, title: l.name }, l.short)];
    const btn = el('button', { type: 'button', class: 'lang chip lang-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': 'Idioma · Language' });
    const menu = el('ul', { class: 'lang-menu', role: 'menu', hidden: '' });
    const items = LANGS.map((l) => {
      const b = el('button', { type: 'button', role: 'menuitemradio', 'data-code': l.code, 'aria-label': l.name }, ...label(l));
      b.addEventListener('click', () => choose(l.code));
      menu.append(el('li', { role: 'none' }, b));
      return b;
    });
    const paint = () => {
      const cur = get();
      btn.replaceChildren(...label(LANGS.find((l) => l.code === cur)));
      items.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.code === cur)));
    };
    const open = (on) => {
      menu.hidden = !on;
      btn.setAttribute('aria-expanded', String(on));
      if (on) (items.find((b) => b.dataset.code === get()) || items[0]).focus();
    };
    function choose(code) {
      const changed = code !== get();
      set(code);
      paint();
      open(false);
      btn.focus();
      if (changed && onChange) onChange(code);
    }
    btn.addEventListener('click', () => open(menu.hidden));
    menu.addEventListener('keydown', (e) => {
      const i = items.indexOf(d.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        open(false);
        if (e.key === 'Escape') btn.focus();
      }
    });
    d.addEventListener('click', (e) => { if (!box.contains(e.target)) open(false); });
    box.replaceChildren(btn, menu);
    paint();
  }

  g.SiteLang = { LANGS, CODES, get, set, locale, picker };
})(typeof window !== 'undefined' ? window : globalThis);
