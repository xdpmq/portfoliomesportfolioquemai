// Idioma de la web (portfolio i àrea de clients): català, castellà o anglès.
// Es guarda a localStorage ('lang'). Si no s'ha triat mai, es fa servir l'idioma del navegador.
// Cada pàgina posa un <select id="lang"> i crida SiteLang.picker(select, (nou) => { ...tornar a pintar... }).
(function (g) {
  const LANGS = [
    { code: 'ca', name: 'Català', locale: 'ca-ES' },
    { code: 'es', name: 'Español', locale: 'es-ES' },
    { code: 'en', name: 'English', locale: 'en-GB' },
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
    if (g.document) g.document.documentElement.lang = code;
  }

  const locale = (code) => (LANGS.find((l) => l.code === code) || LANGS[1]).locale;

  // Omple el desplegable i avisa quan canvia.
  function picker(sel, onChange) {
    if (!sel) return;
    sel.replaceChildren(...LANGS.map((l) => {
      const o = g.document.createElement('option');
      o.value = l.code;
      o.textContent = l.name;
      o.lang = l.code;
      return o;
    }));
    sel.value = get();
    sel.setAttribute('aria-label', 'Idioma · Language');
    sel.addEventListener('change', () => {
      set(sel.value);
      if (onChange) onChange(sel.value);
    });
  }

  g.SiteLang = { LANGS, CODES, get, set, locale, picker };
})(typeof window !== 'undefined' ? window : globalThis);
