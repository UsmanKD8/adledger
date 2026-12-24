Layout.init('site-editor');

// The four parts of the project. "roles": whose menu a part shows.
const AREAS = {
  website: { label: 'Website', about: 'Home page, project tour, sign in and sign up' },
  admin: { label: 'Admin portal', about: 'Admin, Manager, Sales and the five team roles', roles: AGENCY, home: 'Admin Dashboard' },
  customer: { label: 'Customer portal', about: 'Every client company', roles: ['Customer'], home: 'Overview' },
  dev: { label: 'Dev portal', about: 'These pages', roles: ['Developer'], home: 'Developer Dashboard' },
};
// name: [main, background top, background bottom]; empty = the original design
const PRESETS = {
  Original: ['', '', ''], Ocean: ['#0369a1', '#cde7f5', '#d5dff7'], Forest: ['#1f6b3f', '#d3e8d3', '#e6ecd2'],
  Sunset: ['#b5420f', '#fbe3d0', '#f7d6d9'], Lavender: ['#5b3fb5', '#e2dcf6', '#d9e4f8'], Rose: ['#a8265f', '#f8dde6', '#ece0f4'],
  Sand: ['#7a4f14', '#f2e8d3', '#e8e6da'], Slate: ['#334155', '#dde3ea', '#e6e9ee'],
};
const LOOK = ['main', 'bg', 'bg2', 'theme', 'corners', 'size'];
const ORIGINAL = { main: '#0b4f8a', bg: '#c6e2de', bg2: '#cddcee' };

const content = document.getElementById('content');
let area = 'website';
let saved;  // as in the database
let draft;  // with the changes made on this page
const clean = values => Object.fromEntries(Object.entries(values).filter(([, v]) => v).sort(([a], [b]) => (a < b ? -1 : 1)));
const isChanged = a => JSON.stringify(clean(draft[a])) !== JSON.stringify(clean(saved[a]));
const changedAreas = () => Object.keys(AREAS).filter(isChanged);

const colour = (key, label) => `
  <label class="colour"><input type="color" data-key="${key}" value="${draft[area][key] || ORIGINAL[key]}"><span>${label}</span></label>`;
const pick = (key, label, options) => `
  <label class="field"><span>${label}</span><select data-key="${key}">${options.map(([value, text]) =>
    `<option value="${value}" ${(draft[area][key] || '') === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
const text = (key, label, max, placeholder, rows) => `
  <label class="field field-wide"><span>${label}</span>${rows
    ? `<textarea data-key="${key}" rows="${rows}" maxlength="${max}" placeholder="${UI.esc(placeholder)}">${UI.esc(draft[area][key])}</textarea>`
    : `<input data-key="${key}" maxlength="${max}" placeholder="${UI.esc(placeholder)}" value="${UI.esc(draft[area][key])}">`}</label>`;

function menuCard() {
  const { roles } = AREAS[area];
  if (!roles) return '';
  const pages = NAV.filter(n => n.key && !n.hidden && n.roles.some(r => roles.includes(r)));
  return `
    <section class="card"><h2>Menu</h2>
      <p class="muted">Rename a page, or take it out of the menu. This does not change who may open a page.</p>
      <ul class="menu-edit">${pages.map(p => {
    const fixed = FIXED_PAGES.includes(p.key);
    return `<li>${icon(p.icon)}<input data-key="label:${p.key}" maxlength="30" placeholder="${UI.esc(p.label)}" value="${UI.esc(draft[area][`label:${p.key}`])}" aria-label="Name of ${UI.esc(p.label)}">
        ${fixed ? '<span class="muted">Always shown</span>' : `<label><input type="checkbox" data-hide="hide:${p.key}" ${draft[area][`hide:${p.key}`] ? '' : 'checked'}> Show</label>`}</li>`;
  }).join('')}</ul>
    </section>`;
}

function drawForm() {
  content.querySelectorAll('[data-area]').forEach(b => b.setAttribute('aria-pressed', b.dataset.area === area));
  document.getElementById('editForm').innerHTML = `
    <section class="card"><h2>Colours</h2>
      <div class="presets">${Object.entries(PRESETS).map(([name, [main, bg, bg2]]) => `
        <button type="button" data-preset="${name}" aria-pressed="${[main, bg, bg2].every((c, i) => (draft[area][['main', 'bg', 'bg2'][i]] || '') === c)}">
          <i style="background:linear-gradient(135deg, ${bg || ORIGINAL.bg}, ${bg2 || ORIGINAL.bg2})"><b style="background:${main || ORIGINAL.main}"></b></i>${name}</button>`).join('')}</div>
      <div class="colours">${colour('main', 'Buttons and links')}${colour('bg', 'Background, top')}${colour('bg2', 'Background, bottom')}</div>
      <p class="muted">Text always stays readable: a colour that is too light or too dark is adjusted a little.</p>
    </section>
    <section class="card"><h2>Style</h2>
      <div class="form-grid">
        ${pick('theme', 'Theme for new visitors', [['', 'Same as their device'], ['light', 'Light'], ['dark', 'Dark']])}
        ${pick('corners', 'Corners', [['', 'Original'], ['square', 'Square'], ['round', 'Round']])}
        ${pick('size', 'Size of text and buttons', [['', 'Normal'], ['small', 'Small'], ['large', 'Large']])}
      </div>
      <button type="button" class="btn btn-sm" id="everywhere">Use these colours and style in all four parts</button>
    </section>
    <section class="card"><h2>Texts</h2>
      <div class="form-grid">
        ${area === 'website' ? text('app_name', 'Name of the app, shown everywhere', 30, 'AdLedger')
    + text('headline', 'Headline of the home page', 80, 'Know which ad campaign made the sale')
    + text('intro', 'Text under the headline', 300, 'AdLedger keeps ad spend, leads, sales, invoices and payments in one place…', 3) : ''}
        ${text('notice', `Announcement at the top of ${area === 'website' ? 'the website' : 'every page'}`, 200, 'Empty = no announcement', 2)}
      </div>
    </section>
    ${menuCard()}
    <section class="card"><h2>Start again</h2>
      <p class="muted">Puts the ${AREAS[area].label} back to its original design. It is saved only when you press Save.</p>
      <button type="button" class="btn" id="original">Original design</button>
    </section>`;
  drawPreview();
}

// A small copy of the chosen part. It uses the real styles with the colours of the draft.
let dark = document.documentElement.dataset.theme === 'dark';
function drawPreview() {
  const values = draft[area];
  const name = UI.esc(draft.website.app_name || 'AdLedger');
  const notice = values.notice ? `<p class="site-notice">${UI.esc(values.notice)}</p>` : '';
  const brand = `<span class="brand"><img class="logo" src="../assets/img/logo.svg" alt="">${name}</span>`;
  const box = document.getElementById('preview');
  box.dataset.theme = dark ? 'dark' : 'light';
  box.dataset.corners = values.corners || '';
  box.dataset.size = values.size || '';
  box.style.cssText = siteVars(values, dark);
  box.innerHTML = area === 'website' ? `
    <div class="pre-top">${brand}<span class="btn btn-sm">Sign in</span></div>${notice}
    <div class="pre-hero"><strong>${UI.esc(values.headline || 'Know which ad campaign made the sale')}</strong>
      <p>${UI.esc(values.intro || `${draft.website.app_name || 'AdLedger'} keeps ad spend, leads, sales, invoices and payments in one place.`)}</p></div>
    <div class="pre-body"><div class="card"><h2>One campaign, from first rupee to return</h2><p class="muted">Spend, leads and sales</p><span class="btn btn-primary btn-sm">Sign up</span></div></div>` : `
    <div class="pre-app"><div class="pre-side">${brand}${menuFor(AREAS[area].roles, values).map((n, i) => (n.section
    ? `<div class="nav-section">${n.section}</div>` : `<span class="nav-link ${n.key === AREAS_HOME[area] ? 'active' : ''}">${icon(n.icon)}${UI.esc(n.label)}</span>`)).join('')}</div>
      <div class="pre-main">${notice}<div class="pre-body"><h1>${AREAS[area].home}</h1>
        ${UI.kpiGrid([['Revenue', 'Rs 1,250,000'], ['Leads', '24']])}
        <div class="card"><h2>Campaigns</h2><p><a>Summer Glow Launch</a><br><span class="muted">Meta, 5 leads</span></p>
          <span class="btn btn-primary btn-sm">Add campaign</span> <span class="btn btn-sm">Export</span></div></div></div></div>`;
  document.getElementById('preTheme').textContent = dark ? 'Show in light' : 'Show in dark';
  const changed = changedAreas();
  document.getElementById('save').disabled = document.getElementById('undo').disabled = !changed.length;
  document.getElementById('state').textContent = changed.length ? `Not saved yet: ${changed.map(a => AREAS[a].label).join(', ')}` : 'Everything is saved';
}
const AREAS_HOME = { admin: 'dashboard', customer: 'customer-dashboard', dev: 'dev-dashboard' };

function change(key, value) {
  if (value) draft[area][key] = value; else delete draft[area][key];
}
const copyOf = settings => Object.fromEntries(Object.keys(AREAS).map(a => [a, { ...settings?.[a] }]));

content.addEventListener('input', e => {
  const { key, hide } = e.target.dataset;
  if (hide) change(hide, e.target.checked ? '' : '1');
  else if (key) change(key, e.target.value.trim());
  else return;
  drawPreview();
  if (e.target.type === 'color') content.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false'));
});

content.addEventListener('click', async e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.area) { area = button.dataset.area; drawForm(); }
  if (button.dataset.preset) {
    PRESETS[button.dataset.preset].forEach((c, i) => change(['main', 'bg', 'bg2'][i], c));
    drawForm();
    content.querySelector(`[data-preset="${button.dataset.preset}"]`).focus();
  }
  if (button.id === 'preTheme') { dark = !dark; drawPreview(); }
  if (button.id === 'undo') { draft = copyOf(saved); drawForm(); }
  if (button.id === 'original') { draft[area] = {}; drawForm(); }
  if (button.id === 'everywhere') {
    const look = Object.fromEntries(LOOK.map(k => [k, draft[area][k]]));
    Object.keys(AREAS).forEach(a => { draft[a] = clean({ ...draft[a], ...look }); });
    drawPreview();
    UI.toast('Copied to all four parts. Press Save to publish it');
  }
  if (button.id === 'save') {
    button.disabled = true;
    try {
      let settings;
      for (const a of changedAreas()) ({ settings } = await API.saveSettings(a, clean(draft[a])));
      saved = copyOf(settings);
      draft = copyOf(settings);
      Site.set(settings);
      UI.toast('Saved. Everyone sees it when they open or reload a page');
    } catch (err) { UI.toast(err.message, 'err'); }
    drawPreview();
  }
});
addEventListener('beforeunload', e => { if (draft && changedAreas().length) e.preventDefault(); });

UI.loadPage(async () => {
  await Site.load();
  saved = copyOf(Site.all());
  draft = copyOf(saved);
  content.innerHTML = `
    <div class="page-head">
      <div><h1>Website Editor</h1><p class="muted">Change the design, texts and menus of the website and every portal</p></div>
      <div class="page-actions"><span class="muted state-text" id="state" role="status"></span>
        <button type="button" class="btn" id="undo">Undo changes</button><button type="button" class="btn btn-primary" id="save">Save</button></div>
    </div>
    <div class="areas" role="group" aria-label="Part to edit">${Object.entries(AREAS).map(([key, a]) =>
    `<button type="button" data-area="${key}"><b>${a.label}</b><small>${a.about}</small></button>`).join('')}</div>
    <div class="editor"><div class="stack" id="editForm"></div>
      <aside><div class="pre-head"><h2>Preview</h2><button type="button" class="btn btn-sm" id="preTheme"></button></div><div id="preview" class="preview" inert></div></aside></div>`;
  drawForm();
});
