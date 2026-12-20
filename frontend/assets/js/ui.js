// Shared UI helpers: formatting, modal, toast and the generic CRUD page.

// How a foreign-key row is shown in tables and dropdowns.
const REF_LABEL = {
  users: r => r.full_name,
  clients: r => r.company_name,
  campaigns: r => r.campaign_name,
  leads: r => r.lead_name,
  invoices: r => `${UI.invoiceNo(r.invoice_id)} (${UI.money(r.total_amount)}, ${r.status})`,
};

const UI = {
  esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  money(v) {
    return `${CONFIG.CURRENCY} ${Number(v || 0).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
  },
  num(v, digits = 0) {
    return Number(v || 0).toLocaleString('en-PK', { maximumFractionDigits: digits });
  },
  badge(v) {
    return `<span class="badge badge-${String(v).toLowerCase().replace(/\s+/g, '-')}">${UI.esc(v)}</span>`;
  },

  invoiceNo: id => `INV-${String(id).padStart(4, '0')}`,
  // "12:04:31" today, "18 Dec, 12:04" on other days.
  time(iso) {
    const d = new Date(iso);
    return d.toDateString() === new Date().toDateString()
      ? d.toLocaleTimeString('en-GB')
      : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  },
  kpiGrid(items) {
    return `<div class="kpi-grid${items.length === 8 ? " kpi-4x2" : ""}">${items.map(([label, value]) =>
      `<div class="card kpi"><div class="label">${UI.esc(label)}</div><div class="value">${UI.esc(value)}</div></div>`).join('')}</div>`;
  },
  // columns: [heading, row => html, isNumber]
  table(title, columns, rows, empty) {
    return `
      <div class="card table-wrap">
        <h2 class="card-title">${UI.esc(title)}</h2>
        <table class="table">
          <thead><tr>${columns.map(([h, , num]) => `<th class="${num ? 'num' : ''}">${UI.esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(r => `<tr>${columns.map(([, cell, num]) => `<td class="${num ? 'num' : ''}">${cell(r)}</td>`).join('')}</tr>`).join('')
            || `<tr><td colspan="${columns.length}" class="empty">${UI.esc(empty)}</td></tr>`}</tbody>
        </table>
      </div>`;
  },
  // rows: [label, value] drawn as bars on one scale
  bars(title, rows) {
    const max = Math.max(1, ...rows.map(([, v]) => v));
    return `
      <div class="card">
        <h2>${UI.esc(title)}</h2>
        ${rows.map(([label, v]) => `
          <div class="bar-row"><span title="${UI.esc(label)}">${UI.esc(label)}</span>
          <div class="bar"><span style="width:${(v / max) * 100}%"></span></div>
          <strong>${UI.num(v)}</strong></div>`).join('')}
      </div>`;
  },

  // Two bars per campaign on one shared scale, so spend and revenue compare directly.
  spendRevenueChart(campaigns) {
    const max = Math.max(1, ...campaigns.flatMap(c => [c.total_spend, c.total_revenue]));
    const bar = (value, series, label) => `
      <div class="cmp-bar" style="width:${(value / max) * 100}%;background:var(--series-${series})" title="${label}: ${UI.money(value)}">
        <span>${UI.money(value)}</span></div>`;
    return `
      <div class="card">
        <div class="chart-head">
          <h2>Ad Spend vs Revenue by Campaign</h2>
          <div class="legend">
            <span><i style="background:var(--series-spend)"></i>Ad spend</span>
            <span><i style="background:var(--series-revenue)"></i>Revenue</span>
          </div>
        </div>
        ${campaigns.map(c => `
          <div class="cmp-row" title="${UI.esc(c.campaign_name)} · ROAS ${UI.num(c.roas, 2)}x">
            <div class="cmp-name">${UI.esc(c.campaign_name)}</div>
            <div class="cmp-bars">${bar(c.total_spend, 'spend', 'Ad spend')}${bar(c.total_revenue, 'revenue', 'Revenue')}</div>
          </div>`).join('') || '<p class="empty">No campaigns yet</p>'}
      </div>`;
  },

  loading() {
    document.getElementById('content').innerHTML = '<div class="state"><div class="spinner"></div>Loading…</div>';
  },

  // Runs a page's load function; shows a spinner first and an error box with Retry if it fails.
  async loadPage(fn) {
    UI.loading();
    try { await fn(); } catch (err) {
      const content = document.getElementById('content');
      content.innerHTML = `
        <div class="card state" role="alert">
          <h2>Could not load this page</h2>
          <p class="muted">${UI.esc(err.message)}</p>
          <button class="btn btn-primary">Try again</button>
        </div>`;
      content.querySelector('button').addEventListener('click', () => UI.loadPage(fn));
    }
  },

  toast(msg, type = 'ok') {
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  },

  openModal(title, bodyHtml, onSubmit, submitLabel = 'Save') {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <form class="modal">
        <div class="modal-head"><h2>${UI.esc(title)}</h2><button type="button" class="icon-btn" data-close>&times;</button></div>
        <div class="modal-body">${bodyHtml}</div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">${UI.esc(submitLabel)}</button>
        </div>
      </form>`;
    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.hasAttribute('data-close')) close(); });
    wrap.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      const save = e.target.querySelector('[type=submit]');
      save.disabled = true;
      try { await onSubmit(data); close(); } catch (err) { UI.toast(err.message, 'err'); }
      save.disabled = false;
    });
    document.body.appendChild(wrap);
    wrap.querySelector('input, select, textarea')?.focus();
  },

  fieldInput(f, value, refs, isNew) {
    const v = value ?? (isNew ? f.default : '') ?? '';
    const required = f.required || (isNew && f.requiredOnCreate);
    const req = required ? 'required' : '';
    let input;
    if (f.ref) {
      input = `<select name="${f.key}" ${req}><option value="">Select…</option>${refs[f.ref]
        .filter(r => !f.refFilter || f.refFilter(r) || r[ID_KEYS[f.ref]] == v)
        .map(r => `<option value="${r[ID_KEYS[f.ref]]}" ${r[ID_KEYS[f.ref]] == v ? 'selected' : ''}>${UI.esc(REF_LABEL[f.ref](r))}</option>`).join('')}</select>`;
    } else if (f.options) {
      input = `<select name="${f.key}" ${req}>${f.options.map(o => `<option ${o == v ? 'selected' : ''}>${UI.esc(o)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea name="${f.key}" rows="3" ${req}>${UI.esc(v)}</textarea>`;
    } else {
      const extra = f.type === 'number' ? 'min="0" step="any"' : f.minlength ? `minlength="${f.minlength}"` : '';
      input = `<input name="${f.key}" type="${f.type || 'text'}" value="${UI.esc(v)}" ${extra} ${req}>`;
    }
    return `<label class="field ${f.type === 'textarea' ? 'field-wide' : ''}"><span>${UI.esc(f.label)}${required ? ' *' : ''}</span>${input}${!isNew && f.editHint ? `<small>${UI.esc(f.editHint)}</small>` : ''}</label>`;
  },

  cellValue(f, row, refs) {
    const v = row[f.key];
    if (f.ref) {
      const r = refs[f.ref].find(x => x[ID_KEYS[f.ref]] == v);
      return r ? UI.esc(REF_LABEL[f.ref](r)) : '-';
    }
    if (f.money) return UI.money(v);
    if (f.type === 'number') return UI.num(v);
    if (f.badge) return UI.badge(v);
    return UI.esc(v);
  },

  // Plain text of a cell, used by the search box and sorting.
  cellText(f, row, refs) {
    if (f.ref) {
      const r = refs[f.ref].find(x => x[ID_KEYS[f.ref]] == row[f.key]);
      return r ? REF_LABEL[f.ref](r) : '';
    }
    return String(row[f.key] ?? '');
  },

  // Same rules as the backend (resources.py / crud.py), so users only see buttons that work.
  can(action, resource) {
    const role = Session.get()?.role;
    if (resource === 'users' && role !== 'Admin') return false;
    return action === 'delete' ? role === 'Admin' || role === 'Manager' : true;
  },

  /**
   * Builds a full list/add/edit/delete page from a config object:
   * { resource, title, singular, fields: [{ key, label, type, required, ref, options, money, badge, table, form }] }
   * table: false hides the field in the list, form: false hides it in the form.
   */
  crudPage(cfg) {
    return UI.loadPage(() => UI.buildCrudPage(cfg));
  },

  async buildCrudPage(cfg) {
    const idKey = ID_KEYS[cfg.resource];
    const canWrite = UI.can('write', cfg.resource);
    const canDelete = UI.can('delete', cfg.resource);

    // Load the rows and every table used in dropdowns together.
    const refs = {};
    const refNames = [...new Set(cfg.fields.filter(f => f.ref).map(f => f.ref))];
    const loadRefs = async () => {
      const lists = await Promise.all(refNames.map(n => API.list(n)));
      refNames.forEach((n, i) => { refs[n] = lists[i]; });
    };
    let rows = [];
    const fetchAll = async () => { [rows] = await Promise.all([API.list(cfg.resource), loadRefs()]); };
    await fetchAll();

    const content = document.getElementById('content');
    content.innerHTML = `
      <div class="page-head">
        <div><h1>${cfg.title}</h1><p class="muted">${cfg.subtitle || ''} · <span id="rowCount"></span></p></div>
        <div class="page-actions">
          <input type="search" class="search" placeholder="Search…" aria-label="Search ${cfg.title}">
          ${canWrite ? `<button class="btn btn-primary" id="addBtn">+ Add ${cfg.singular}</button>` : ''}
        </div>
      </div>
      <div class="card table-wrap"><table class="table"><thead></thead><tbody></tbody></table></div>`;

    const cols = cfg.fields.filter(f => f.table !== false);
    const tbody = content.querySelector('tbody');
    const search = content.querySelector('.search');
    content.querySelector('thead').innerHTML =
      `<tr><th>#</th>${cols.map(c => `<th class="${c.type === 'number' ? 'num' : ''}">${c.label}</th>`).join('')}<th></th></tr>`;

    const render = () => {
      const q = search.value.toLowerCase();
      const shown = rows.filter(r => !q || cols.some(c => UI.cellText(c, r, refs).toLowerCase().includes(q)));
      content.querySelector('#rowCount').textContent = `${shown.length} of ${rows.length} records`;
      tbody.innerHTML = shown.length
        ? shown.map(r => `
          <tr>
            <td class="muted">${r[idKey]}</td>
            ${cols.map(c => `<td class="${c.type === 'number' ? 'num' : ''}">${UI.cellValue(c, r, refs)}</td>`).join('')}
            <td class="row-actions">
              ${canWrite ? `<button class="btn btn-sm" data-edit="${r[idKey]}">Edit</button>` : ''}
              ${canDelete ? `<button class="btn btn-sm btn-danger" data-del="${r[idKey]}">Delete</button>` : ''}
            </td>
          </tr>`).join('')
        : `<tr><td colspan="${cols.length + 2}" class="empty">No records found</td></tr>`;
    };
    const load = async () => { await fetchAll(); render(); };

    const openForm = row => {
      const body = `<div class="form-grid">${cfg.fields.filter(f => f.form !== false)
        .map(f => UI.fieldInput(f, row?.[f.key], refs, !row)).join('')}</div>`;
      UI.openModal(`${row ? 'Edit' : 'Add'} ${cfg.singular}`, body, async data => {
        if (row) await API.update(cfg.resource, row[idKey], data);
        else await API.create(cfg.resource, data);
        UI.toast(`${cfg.singular} saved`);
        await load();
      });
    };

    search.addEventListener('input', render);
    content.querySelector('#addBtn')?.addEventListener('click', () => openForm(null));
    tbody.addEventListener('click', async e => {
      const editId = e.target.dataset.edit;
      const delId = e.target.dataset.del;
      if (editId) openForm(rows.find(r => r[idKey] == editId));
      if (delId && confirm(`Delete this ${cfg.singular.toLowerCase()}?`)) {
        try { await API.remove(cfg.resource, delId); UI.toast(`${cfg.singular} deleted`); await load(); }
        catch (err) { UI.toast(err.message, 'err'); }
      }
    });

    render();
  },
};
