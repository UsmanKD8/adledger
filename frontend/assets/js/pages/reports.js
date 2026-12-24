Layout.init('reports');

// A ratio is NULL when there is nothing to divide by (e.g. no customers yet).
const orDash = (v, format) => (v === null || v === undefined ? '–' : format(v));

const REPORT_TABLES = [
  {
    title: 'Campaign Performance',
    report: 'campaign-performance',
    cols: [
      ['Campaign', r => UI.esc(r.campaign_name)],
      ['Client', r => UI.esc(r.company_name)],
      ['Platform', r => UI.esc(r.platform)],
      ['Spend', r => UI.money(r.total_spend), 1],
      ['Leads', r => UI.num(r.total_leads), 1],
      ['Customers', r => UI.num(r.total_customers), 1],
      ['Revenue', r => UI.money(r.total_revenue), 1],
      ['Cost / Lead', r => orDash(r.cost_per_lead, UI.money), 1],
      ['Cost / Customer', r => orDash(r.cost_per_customer, UI.money), 1],
      ['Conv. Rate', r => orDash(r.conversion_rate, v => `${UI.num(v, 1)}%`), 1],
      ['ROAS', r => orDash(r.roas, v => `${UI.num(v, 2)}x`), 1],
    ],
  },
  {
    title: 'Client Summary',
    report: 'client-summary',
    roles: [...STAFF, 'Strategist', 'Analyst'],
    cols: [
      ['Client', r => UI.esc(r.company_name)],
      ['Status', r => UI.badge(r.status)],
      ['Campaigns', r => UI.num(r.total_campaigns), 1],
      ['Spend', r => UI.money(r.total_spend), 1],
      ['Leads', r => UI.num(r.total_leads), 1],
      ['Revenue', r => UI.money(r.total_revenue), 1],
      ['Outstanding', r => UI.money(r.outstanding), 1],
    ],
  },
  {
    title: 'Outstanding Invoices',
    report: 'outstanding-invoices',
    roles: STAFF,
    cols: [
      ['Invoice', r => `INV-${String(r.invoice_id).padStart(4, '0')}`],
      ['Client', r => UI.esc(r.company_name)],
      ['Due Date', r => UI.esc(r.due_date)],
      ['Total', r => UI.money(r.total_amount), 1],
      ['Paid', r => UI.money(r.amount_paid), 1],
      ['Balance', r => UI.money(r.balance), 1],
      ['Days Past Due', r => UI.num(r.days_past_due), 1],
      ['Status', r => UI.badge(r.status)],
    ],
  },
];

function downloadCsv(name, rows) {
  const keys = Object.keys(rows[0] || {});
  const csv = [keys.join(','), ...rows.map(r => keys.map(k => `"${String(r[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

UI.loadPage(async () => {
  const role = Session.get().role;
  const tables = REPORT_TABLES.filter(t => !t.roles || t.roles.includes(role));
  const data = await Promise.all(tables.map(t => API.report(t.report)));
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-head">
      <div><h1>Campaign-to-Revenue Attribution</h1>
      <p class="muted">Spend → Leads → Customers → Revenue for every campaign</p></div>
    </div>
    <div class="stack">
      ${tables.map((t, i) => `
        <section class="card table-wrap">
          <div class="page-head card-title"><h2>${t.title}</h2><button class="btn btn-sm" data-export="${i}">Export CSV</button></div>
          <table class="table">
            <thead><tr>${t.cols.map(([label, , num]) => `<th class="${num ? 'num' : ''}">${label}</th>`).join('')}</tr></thead>
            <tbody>${data[i].map(r => `<tr>${t.cols.map(([, cell, num]) => `<td class="${num ? 'num' : ''}">${cell(r)}</td>`).join('')}</tr>`).join('')
              || `<tr><td class="empty" colspan="${t.cols.length}">No records found</td></tr>`}
            </tbody>
          </table>
        </section>`).join('')}
    </div>`;

  content.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () =>
    downloadCsv(tables[b.dataset.export].report, data[b.dataset.export])));
});
