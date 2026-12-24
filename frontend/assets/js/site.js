// The look a Developer chose in the Website Editor: colours, theme, corners, texts
// and menus, separately for the website and each portal. Loaded first in <head> from
// the copy saved in this browser, so a page never flashes in the old colours. The
// newest settings are then read from the API (table site_setting).
const SITE_KEY = 'adledger_site';

// ---------------------------------------------------------------- colour maths
const Colour = {
  parts: hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)),
  mix(a, b, share) {
    const y = this.parts(b);
    return `#${this.parts(a).map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('')}`;
  },
  light(hex) {
    const [r, g, b] = this.parts(hex).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  },
  contrast(a, b) {
    const [hi, lo] = [this.light(a), this.light(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  },
  // Moves a colour towards black or white until it can be read against the other one.
  readable(hex, against, towards, ratio) {
    let out = hex;
    for (let i = 1; i <= 25 && this.contrast(out, against) < ratio; i++) out = this.mix(hex, towards, i / 25);
    return out;
  },
};

// The CSS variables of style.css for the chosen colours. Text stays readable whatever is chosen.
function siteVars(values, dark) {
  const [W, K] = ['#ffffff', '#000000'];
  const { mix } = Colour;
  const m = mix.bind(Colour);
  const read = Colour.readable.bind(Colour);
  const hex = v => (/^#[0-9a-f]{6}$/.test(v || '') ? v : null);
  const main = hex(values.main);
  const vars = dark ? { page: 'none' } : {};
  let page = dark ? '#252b33' : '#c6e2de'; // the least favourable background for text
  const first = hex(values.bg) || hex(values.bg2);
  if (first && dark) {
    Object.entries({ bg: '#111418', surface: '#1a1e24', side: '#1a1e24', border: '#313842', hover: '#252b33', subtle: '#20252c', track: '#2c333c' })
      .forEach(([name, base]) => { vars[name] = m(base, first, 0.07); });
    page = vars.track;
  } else if (first) {
    const calm = c => read(read(c, '#48545e', W, 4.8), '#17693a', W, 4.8); // light enough for grey and green text
    const [a, b] = [first, hex(values.bg2) || first].map(calm);
    const mid = calm(m(a, b, 0.5));
    page = Colour.light(a) < Colour.light(b) ? a : b;
    Object.assign(vars, {
      bg: mid, page: `linear-gradient(155deg, ${a} 0%, ${mid} 48%, ${b} 100%)`,
      surface: m(mid, W, 0.78), side: m(mid, W, 0.45), border: m(mid, K, 0.08), hover: m(mid, W, 0.5),
      subtle: m(mid, W, 0.62), track: m(mid, W, 0.18), control: m(mid, K, 0.2),
    });
  }
  if (main && dark) {
    const selected = m('#1a1e24', main, 0.25);
    const primary = read(main, W, K, 4.6);
    Object.assign(vars, {
      primary, 'primary-dark': m(primary, K, 0.15), selected, read: selected, brand: read(main, W, K, 9),
      link: read(main, page, W, 5), 'link-strong': read(m(main, W, 0.3), selected, W, 5.5),
    });
  } else if (main) {
    const primary = read(main, W, K, 5);
    const selected = m(primary, W, 0.8);
    Object.assign(vars, {
      primary, 'primary-dark': m(primary, K, 0.25), selected, read: selected, brand: read(main, W, K, 7),
      link: read(primary, page, K, 4.8), 'link-strong': read(m(primary, K, 0.25), selected, K, 5.5),
    });
  }
  return Object.entries(vars).map(([name, value]) => `--${name}:${value}`).join(';');
}

// ---------------------------------------------------------------- the settings
const Site = {
  // website, or the portal of the signed-in account.
  area: (() => {
    if (!/\/pages\//.test(location.pathname)) return 'website';
    let role;
    try { role = JSON.parse(localStorage.getItem('adledger_user'))?.role; } catch { /* signed out */ }
    return { Customer: 'customer', Developer: 'dev' }[role] || 'admin';
  })(),
  all() { try { return JSON.parse(localStorage.getItem(SITE_KEY)) || {}; } catch { return {}; } },
  get(area = this.area) { return this.all()[area] || {}; },
  name() { return this.get('website').app_name || 'AdLedger'; },

  apply() {
    const values = this.get();
    let style = document.getElementById('siteStyle');
    if (!style) {
      style = document.createElement('style');
      style.id = 'siteStyle';
      document.head.appendChild(style);
    }
    style.textContent = `html:not([data-theme=dark]){${siteVars(values, false)}}html[data-theme=dark]{${siteVars(values, true)}}`;
    const page = document.documentElement.dataset;
    page.corners = values.corners || '';
    page.size = values.size || '';
  },

  // Saves new settings in this browser and shows them at once.
  set(settings) {
    const text = JSON.stringify(settings || {});
    if (text === localStorage.getItem(SITE_KEY)) return;
    try { localStorage.setItem(SITE_KEY, text); } catch { return; }
    this.changed();
  },
  changed() {
    this.apply();
    this.texts();
    dispatchEvent(new Event('sitechange'));
  },

  // Demo mode keeps the settings with the other sample data of this browser.
  demo() { try { return JSON.parse(localStorage.getItem('adledger_mock_v3'))?.settings || {}; } catch { return {}; } },
  async load() {
    if (CONFIG.USE_MOCK) { this.set(this.demo()); return; }
    try {
      const res = await fetch(`${CONFIG.API_BASE}/settings`, { credentials: 'include' });
      if (res.ok) this.set((await res.json()).settings || this.demo());
    } catch { /* offline: keep the saved look */ }
  },

  // The name in every title; the headline and message of the website pages.
  texts() {
    const name = this.name();
    this.title ??= document.title;
    document.title = this.title.replaceAll('AdLedger', name);
    if (this.area !== 'website') return;
    if (!this.nodes) {
      this.nodes = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        if (walk.currentNode.data.includes('AdLedger') && walk.currentNode.parentNode.tagName !== 'SCRIPT') this.nodes.push([walk.currentNode, walk.currentNode.data]);
      }
      this.hero = ['.hero h1', '.hero h1 + p'].map(q => document.querySelector(q)).map(el => [el, el?.textContent]);
    }
    this.nodes.forEach(([node, text]) => { node.data = text.replaceAll('AdLedger', name); });
    const { headline, intro } = this.get();
    [headline, intro].forEach((text, i) => {
      const [el, original] = this.hero[i];
      if (el && document.body.classList.contains('home-page')) el.textContent = text || original.replaceAll('AdLedger', name);
    });
    const bar = document.querySelector('.site-bar');
    if (bar) this.notice(bar);
  },

  // The announcement under a header.
  notice(header) {
    const text = this.get().notice;
    let box = document.querySelector('.site-notice');
    if (!text) { box?.remove(); return; }
    if (!box) {
      box = document.createElement('p');
      box.className = 'site-notice';
      box.setAttribute('role', 'status');
      header.after(box);
    }
    box.textContent = text;
  },
};
Site.apply();
document.addEventListener('DOMContentLoaded', () => { Site.texts(); Site.load(); });
addEventListener('storage', e => { if (e.key === SITE_KEY) Site.changed(); });
