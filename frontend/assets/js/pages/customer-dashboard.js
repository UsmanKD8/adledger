// Serves the five customer pages: overview, campaigns, leads, billing and tasks.
const VIEW = location.pathname.split('/').pop().replace('.html', '');
Layout.init(VIEW);

function openPayForm(invoice, reload) {
  const body = `
    <p class="muted pay-note">Demo payment: it is saved in the database, but no real money is charged.</p>
    <div class="form-grid">
      <label class="field"><span>Amount (balance ${UI.money(invoice.balance)})</span>
        <input name="amount" type="number" min="1" step="any" max="${Number(invoice.balance)}" value="${Number(invoice.balance)}" required></label>
      ${UI.fieldInput({ key: 'payment_method', label: 'Method', options: ['Bank Transfer', 'Cash', 'Cheque', 'Card'] }, null, {}, true)}
    </div>`;
  UI.openModal(`Pay ${UI.invoiceNo(invoice.invoice_id)}`, body, async form => {
    const { invoice_status } = await API.customerPay({ ...form, invoice_id: invoice.invoice_id });
    UI.toast(`Payment saved. ${UI.invoiceNo(invoice.invoice_id)} is now ${invoice_status}`);
    await reload();
  }, 'Pay');
}

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// What a customer can add. "needs" is the list a record is chosen from.
const ADD = {
  campaigns: { button: 'New campaign', title: 'New Campaign', saved: 'Campaign saved', fields: () => [
    { key: 'campaign_name', label: 'Campaign', required: true },
    { key: 'platform', label: 'Platform', options: ['Meta', 'Google', 'Instagram', 'TikTok', 'LinkedIn', 'YouTube'] },
    { key: 'objective', label: 'Objective', options: ['Awareness', 'Leads', 'Conversions', 'Sales'], default: 'Leads' },
    { key: 'budget', label: 'Budget', type: 'number', required: true },
    { key: 'start_date', label: 'Start Date', type: 'date', required: true, default: today() },
    { key: 'end_date', label: 'End Date', type: 'date' },
  ] },
  leads: { button: 'New lead', title: 'New Lead', saved: 'Lead saved', needs: 'campaign', note: 'Enter an email or a phone number, or both.', fields: () => [
    { key: 'lead_name', label: 'Name', required: true },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'phone', label: 'Phone' },
    { key: 'source', label: 'Source' },
    { key: 'lead_date', label: 'Lead Date', type: 'date', required: true, default: today() },
  ] },
  ad_spend: { button: 'Record ad spend', title: 'New Ad Spend', saved: 'Ad spend saved', needs: 'campaign', note: 'One record per campaign per day.', fields: () => [
    { key: 'spend_date', label: 'Date', type: 'date', required: true, default: today() },
    { key: 'amount', label: 'Amount', type: 'number', required: true },
    { key: 'impressions', label: 'Impressions', type: 'number' },
    { key: 'clicks', label: 'Clicks', type: 'number' },
  ] },
  sales: { button: 'Record sale', title: 'New Sale', saved: 'Sale saved. The lead is now Converted', needs: 'lead', fields: () => [
    { key: 'sale_amount', label: 'Amount', type: 'number', required: true },
    { key: 'sale_date', label: 'Date', type: 'date', required: true, default: today() },
    { key: 'product_service', label: 'Product or service' },
  ] },
  deliverables: { button: 'New task', title: 'New Task', saved: 'Task saved', needs: 'campaign', fields: () => [
    { key: 'title', label: 'Task', required: true },
    { key: 'due_date', label: 'Due Date', type: 'date' },
  ] },
};

// The records a new one can belong to. A lead can be sold to once, and not when it is Lost.
function choices(needs, d) {
  if (needs === 'campaign') return d.campaigns.map(c => [c.campaign_id, c.campaign_name]);
  return d.leads.filter(l => ['New', 'Contacted'].includes(l.status)).map(l => [l.lead_id, `${l.lead_name} (${l.campaign_name})`]);
}

// Same fields as "add", plus the status. A Converted lead keeps its status.
function openEditForm(kind, row) {
  const status = kind === 'campaigns' ? ['Active', 'Paused', 'Completed'] : row.status === 'Converted' ? null : ['New', 'Contacted', 'Lost'];
  const fields = [...ADD[kind].fields(), ...(status ? [{ key: 'status', label: 'Status', options: status }] : [])];
  UI.openModal(`Edit ${kind === 'campaigns' ? 'campaign' : 'lead'}`,
    `<div class="form-grid">${fields.map(f => UI.fieldInput(f, row[f.key], {}, false)).join('')}</div>`,
    async form => {
      await API.customerEdit(kind, row[ID_KEYS[kind]], form, row);
      UI.toast('Changes saved');
      await load();
    });
}

function openAddForm(kind, d, parentId) {
  const spec = ADD[kind];
  const pick = spec.needs ? `
    <label class="field pick-parent"><span>${spec.needs === 'lead' ? 'Lead' : 'Campaign'} *</span><select name="${spec.needs}_id" required>
      ${choices(spec.needs, d).map(([id, name]) => `<option value="${Number(id)}" ${id === parentId ? 'selected' : ''}>${UI.esc(name)}</option>`).join('')}</select></label>` : '';
  const body = `${spec.note ? `<p class="muted pay-note">${spec.note}</p>` : ''}${pick}
    <div class="form-grid">${spec.fields().map(f => UI.fieldInput(f, null, {}, true)).join('')}</div>`;
  UI.openModal(spec.title, body, async form => {
    await API.customerAdd(kind, form);
    UI.toast(spec.saved);
    await load();
  });
}

function addButton(kind, d, look = '') {
  const { button, needs } = ADD[kind];
  const blocked = needs && !choices(needs, d).length;
  return `<button class="btn ${look}" data-add="${kind}" ${blocked ? `disabled title="Add a ${needs} first"` : ''}>${icon('plus')}${button}</button>`;
}

// Shown to a new company until it has made its first sale.
function startHere(d) {
  if (d.summary.total_revenue > 0) return '';
  const steps = [
    ['campaigns', 'Create your first campaign', d.campaigns.length > 0],
    ['ad_spend', 'Record what you spent on ads', d.summary.total_spend > 0],
    ['leads', 'Add the people who showed interest', d.leads.length > 0],
    ['sales', 'Record a sale, and see your revenue', false],
  ];
  return `<div class="card start-here"><h2>Set up your company</h2><ol>${steps.map(([kind, text, done]) =>
    `<li class="${done ? 'done' : ''}"><span>${text}</span>${done ? icon('tick') : addButton(kind, d, 'btn-sm')}</li>`).join('')}</ol></div>`;
}

const page = (title, note, buttons, body) => `
  <div class="page-head"><div><h1>${UI.esc(title)}</h1><p class="muted">${UI.esc(note)}</p></div>
  <div class="head-actions">${buttons}</div></div>${body}`;

// The overview shows the first few rows and a link to the full page.
const more = (rows, limit, href) => (limit && rows.length > limit ? `<a href="${href}">See all ${rows.length}</a>` : '');

const campaignTable = (d, limit) => UI.table(limit ? 'Campaigns' : '', [
  ['Campaign', c => `<strong>${UI.esc(c.campaign_name)}</strong>`],
  ['Platform', c => UI.esc(c.platform)],
  ['Status', c => UI.badge(c.status)],
  ['Budget', c => UI.money(c.budget), true],
  ['Spent', c => UI.money(c.total_spend), true],
  ['Leads', c => UI.num(c.total_leads), true],
  ['Revenue', c => UI.money(c.total_revenue), true],
  ['ROAS', c => (c.total_spend > 0 ? `${UI.num(c.roas, 2)}x` : '–'), true],
  ['', c => `<button class="btn btn-sm" data-campaign="${Number(c.campaign_id)}">Edit</button>`, true],
], d.campaigns.slice(0, limit), 'No campaigns yet', more(d.campaigns, limit, 'my-campaigns.html'));

function leadTable(d, limit) {
  const actions = l => `${['New', 'Contacted'].includes(l.status)
    ? `<button class="btn btn-sm btn-primary" data-sell="${Number(l.lead_id)}">Record sale</button> ` : ''}
    <button class="btn btn-sm" data-lead="${Number(l.lead_id)}">Edit</button>`;
  return UI.table(limit ? 'Latest leads' : '', [
    ['Name', l => `<strong>${UI.esc(l.lead_name)}</strong>`],
    ...(limit ? [] : [['Email', l => UI.esc(l.email || '–')], ['Phone', l => UI.esc(l.phone || '–')]]),
    ['Campaign', l => UI.esc(l.campaign_name)],
    ...(limit ? [] : [['Date', l => UI.esc(l.lead_date)]]),
    ['Status', l => UI.badge(l.status)],
    ...(limit ? [] : [['', actions, true]]),
  ], d.leads.slice(0, limit), 'No leads yet', more(d.leads, limit, 'my-leads.html'));
}

const taskTable = (d, limit) => UI.table(limit ? 'Tasks' : '', [
  ['Task', w => `<strong>${UI.esc(w.title)}</strong>`],
  ...(limit ? [] : [['Campaign', w => UI.esc(w.campaign_name)]]),
  ['Due', w => UI.esc(w.due_date || '–')],
  ['Status', w => UI.badge(w.status)],
  ...(limit ? [] : [['', w => (w.status === 'Done' ? '' : `<button class="btn btn-sm" data-done="${Number(w.deliverable_id)}">Mark done</button>`), true]]),
], d.deliverables.slice(0, limit), 'No tasks yet', more(d.deliverables, limit, 'my-tasks.html'));

function billing(d) {
  const buttons = i => `<a class="btn btn-sm" href="invoice.html?id=${Number(i.invoice_id)}">View</a>
    ${i.balance > 0 ? `<button class="btn btn-sm btn-primary" data-pay="${Number(i.invoice_id)}">Pay</button>` : ''}`;
  return `<div class="stack">
    ${UI.table('Invoices', [
      ['Invoice', i => `<strong>${UI.invoiceNo(i.invoice_id)}</strong>`],
      ['Due date', i => UI.esc(i.due_date)],
      ['Status', i => UI.badge(i.status)],
      ['Total', i => UI.money(i.total_amount), true],
      ['Paid', i => UI.money(i.amount_paid), true],
      ['Balance', i => UI.money(i.balance), true],
      ['', buttons, true],
    ], d.invoices, 'No invoices yet. The agency sends them')}
    ${UI.table('Payments', [
      ['Invoice', p => UI.invoiceNo(p.invoice_id)],
      ['Date', p => UI.esc(p.payment_date)],
      ['Method', p => UI.esc(p.payment_method)],
      ['Amount', p => UI.money(p.amount), true],
    ], d.payments, 'No payments yet')}</div>`;
}

const VIEWS = {
  'customer-dashboard': d => page(d.company.company_name, 'Everything recorded for your company', addButton('campaigns', d, 'btn-primary'), `
    ${startHere(d)}
    ${UI.kpiGrid([
      ['Campaigns', UI.num(d.summary.total_campaigns)],
      ['Ad spend', UI.money(d.summary.total_spend)],
      ['Leads', UI.num(d.summary.total_leads)],
      ['Revenue', UI.money(d.summary.total_revenue)],
      ['Balance to pay', UI.money(d.summary.outstanding)],
    ])}
    <div class="stack">
      ${d.campaigns.length ? UI.spendRevenueChart(d.campaigns) : ''}
      ${campaignTable(d, 5)}
      <div class="grid-even">${leadTable(d, 5)}${taskTable(d, 5)}</div>
    </div>`),
  'my-campaigns': d => page('Campaigns', `${d.campaigns.length} in total`,
    addButton('ad_spend', d) + addButton('campaigns', d, 'btn-primary'), campaignTable(d)),
  'my-leads': d => page('Leads', `${d.leads.length} in total`,
    addButton('sales', d) + addButton('leads', d, 'btn-primary'), leadTable(d)),
  'my-tasks': d => page('Tasks', `${d.deliverables.filter(t => t.status !== 'Done').length} open`,
    addButton('deliverables', d, 'btn-primary'), taskTable(d)),
  'my-billing': d => page('Billing', `${UI.money(d.summary.outstanding)} to pay`, '', billing(d)),
};

async function load() {
  const d = await API.customerDashboard();
  if (!UI.changed(d)) return;
  const content = document.getElementById('content');
  content.innerHTML = VIEWS[VIEW](d);

  const on = (name, run) => content.querySelectorAll(`[data-${name}]`).forEach(b => b.addEventListener('click', () => run(b.dataset[name], b)));
  on('add', kind => openAddForm(kind, d));
  on('campaign', id => openEditForm('campaigns', d.campaigns.find(c => c.campaign_id == id)));
  on('lead', id => openEditForm('leads', d.leads.find(l => l.lead_id == id)));
  on('sell', id => openAddForm('sales', d, Number(id)));
  on('pay', id => openPayForm(d.invoices.find(i => i.invoice_id == id), load));
  on('done', async (id, b) => {
    b.disabled = true;
    try {
      await API.customerFinishTask(id);
      UI.toast('Task is done');
      await load();
    } catch (err) {
      UI.toast(err.message, 'err');
      b.disabled = false;
    }
  });
}

UI.loadPage(load, true);
