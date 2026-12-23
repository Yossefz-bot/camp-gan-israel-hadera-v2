/*
 * V28 — shared look and feel for every public page.
 * Runs in <head> so the saved colours are applied before the first paint, and
 * derives readable text colours from whatever theme is chosen in the admin.
 */
(() => {
  const STORE = 'camp-theme-colors';
  const COLORS = { theme_primary:'--primary', theme_secondary:'--secondary', theme_accent:'--accent', theme_green:'--green', theme_purple:'--purple', theme_bg:'--bg', theme_surface:'--surface' };
  const DARK_BG = '#0c1727', INK = '#0b2138', WHITE = '#ffffff';
  const isHex = value => /^#[0-9a-f]{6}$/i.test(value || '');
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const toHex = parts => `#${parts.map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
  const luminance = hex => {
    const [r, g, b] = rgb(hex).map(n => { const c = n / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  const mix = (a, b, t) => toHex(rgb(a).map((n, i) => n + (rgb(b)[i] - n) * t));
  const readable = (color, background, towards) => {
    for (let t = 0; t <= 1; t += .05) { const candidate = mix(color, towards, t); if (contrast(candidate, background) >= 4.6) return candidate; }
    return towards;
  };
  const onColor = color => contrast(INK, color) >= contrast(WHITE, color) ? INK : WHITE;

  function paint(colors) {
    const style = document.documentElement.style;
    const primary = isHex(colors.theme_primary) ? colors.theme_primary : '#ff6b16';
    const secondary = isHex(colors.theme_secondary) ? colors.theme_secondary : '#173b67';
    const surface = isHex(colors.theme_surface) ? colors.theme_surface : WHITE;
    const lightBg = luminance(surface) > .4 ? surface : WHITE;
    // Colours that dark mode replaces are set as light-only values, so they do not leak into it.
    Object.entries(COLORS).forEach(([key, name]) => { if (isHex(colors[key])) style.setProperty(['--bg','--surface'].includes(name) ? `--light${name.slice(1)}` : name, colors[key]); });
    style.setProperty('--on-primary', onColor(primary));
    style.setProperty('--on-secondary', onColor(secondary));
    style.setProperty('--on-green', onColor(isHex(colors.theme_green) ? colors.theme_green : '#31b86b'));
    style.setProperty('--ink-light', readable(primary, mix(lightBg, primary, .13), INK));
    style.setProperty('--ink-dark', readable(primary, mix('#132238', primary, .13), WHITE));
    style.setProperty('--ink-on-secondary', readable(primary, secondary, onColor(secondary)));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', secondary);
  }

  function apply(settings = {}) {
    const colors = Object.fromEntries(Object.keys(COLORS).filter(key => isHex(settings[key])).map(key => [key, settings[key]]));
    paint(colors);
    try { localStorage.setItem(STORE, JSON.stringify(colors)); } catch {}
  }

  /* Ask for a light version of an uploaded picture; the server falls back to the original. */
  const img = (url, width = 640) => /^\/api\/media\//.test(url || '') && !url.includes('?') ? `${url}?w=${width}` : (url || '');

  /*
   * A bare class such as ".eyebrow" matches many elements. It is meant for the
   * first one, otherwise every section gets the same text.
   */
  const overrideTargets = selector => {
    const nodes = [...document.querySelectorAll(selector)];
    return /^\.[\w-]+$/.test(String(selector).trim()) ? nodes.slice(0, 1) : nodes;
  };

  /* Inner pages (team, FAQ, gallery) take the logo, name and colours from the same settings. */
  async function brandInnerPage() {
    try {
      const response = await fetch('/api/site');
      if (!response.ok) return;
      const { settings = {} } = await response.json();
      apply(settings);
      const key = settings.logo_key;
      if (key) document.querySelectorAll('.brand-mark').forEach(mark => {
        const logo = new Image();
        logo.alt = ''; logo.src = img(`/api/media/${key.split('/').map(encodeURIComponent).join('/')}`);
        mark.replaceChildren(logo); mark.classList.add('has-logo');
      });
    } catch {}
  }

  /* Decorative animations rest while their section is off screen. */
  function restHiddenAnimations() {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('is-offscreen', !entry.isIntersecting)), { rootMargin:'120px 0px' });
    document.querySelectorAll('main > section').forEach(section => observer.observe(section));
  }

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch {}
  paint(saved);
  window.CampTheme = { apply, img, overrideTargets };
  document.addEventListener('DOMContentLoaded', () => { restHiddenAnimations(); if (document.documentElement.dataset.page === 'inner') brandInnerPage(); });
})();
