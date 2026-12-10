// Mode dia / mode nit. Per defecte sempre mode nit (fons negre), encara que el sistema digui el contrari.
// L'elecció es guarda a localStorage ('tema' = 'dia' | 'nit'). Es carrega al <head> sense defer perquè
// el tema s'apliqui abans de pintar (sense flaix). El botó es posa al capçal, just abans del selector d'idioma.
(function () {
  var root = document.documentElement;
  var KEY = 'tema';
  function get() { try { return localStorage.getItem(KEY) === 'dia' ? 'dia' : 'nit'; } catch (e) { return 'nit'; } }
  function apply(t) { if (t === 'dia') root.setAttribute('data-theme', 'dia'); else root.removeAttribute('data-theme'); }
  apply(get());

  var TXT = {
    ca: { dia: 'Canvia a mode dia', nit: 'Canvia a mode nit' },
    es: { dia: 'Cambiar a modo día', nit: 'Cambiar a modo noche' },
    en: { dia: 'Switch to light mode', nit: 'Switch to dark mode' },
  };
  var SUN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>';

  function label(btn) {
    var t = get();
    var lang = (root.lang || 'es').slice(0, 2);
    var tx = TXT[lang] || TXT.es;
    // Al mode nit es mostra el sol (per passar a dia); al mode dia, la lluna.
    btn.innerHTML = t === 'dia' ? MOON : SUN;
    var l = t === 'dia' ? tx.nit : tx.dia;
    btn.setAttribute('aria-label', l);
    btn.title = l;
    btn.setAttribute('aria-pressed', t === 'dia' ? 'true' : 'false');
  }

  function mount() {
    var spot = document.querySelector('.site-header .lang-pick');
    if (!spot || document.querySelector('.theme-btn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip theme-btn';
    label(btn);
    btn.addEventListener('click', function () {
      var t = get() === 'dia' ? 'nit' : 'dia';
      try { localStorage.setItem(KEY, t); } catch (e) {}
      apply(t);
      label(btn);
    });
    document.addEventListener('lang:canvi', function () { label(btn); });
    spot.parentNode.insertBefore(btn, spot);
  }

  // Si es canvia en una altra pestanya, s'aplica també aquí.
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    apply(get());
    var b = document.querySelector('.theme-btn');
    if (b) label(b);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
