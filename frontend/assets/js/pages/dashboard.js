Layout.init('dashboard');

UI.loadPage(async () => {
  const d = await API.report('dashboard');
  const isAdmin = Session.get().role === 'Admin';

  document.getElementById('content').innerHTML = `
    <div class="page-head"><div>
      <h1>${isAdmin ? 'Admin Dashboard' : 'Dashboard'}</h1><p class="muted">Agency performance at a glance</p>
    </div></div>
    ${UI.kpiGrid([
      ['Total Ad Spend', UI.money(d.total_spend)],
      ['Total Revenue', UI.money(d.total_revenue)],
      ['Leads', UI.num(d.total_leads)],
      ['Customers', UI.num(d.total_customers)],
      ['Active Clients', UI.num(d.active_clients)],
      ['Active Campaigns', UI.num(d.active_campaigns)],
      ['Outstanding Invoices', UI.money(d.outstanding)],
      ['Pending Deliverables', UI.num(d.pending_deliverables)],
    ])}
    <div class="stack">
      <div class="grid-2">
        ${UI.spendRevenueChart(d.top_campaigns)}
        <div class="stack">
          ${UI.bars('Leads by Status', d.leads_by_status.map(s => [s.status, s.count]))}
          ${isAdmin ? UI.bars('Accounts by Role', d.accounts_by_role.map(a => [a.role, a.count])) : ''}
        </div>
      </div>
      ${UI.table('Overdue Invoices', [
        ['Invoice', r => UI.invoiceNo(r.invoice_id)],
        ['Client', r => UI.esc(r.company_name)],
        ['Due date', r => UI.esc(r.due_date)],
        ['Days late', r => UI.num(r.days_past_due), true],
        ['Balance', r => UI.money(r.balance), true],
      ], d.overdue_invoices, 'No overdue invoices')}
      ${isAdmin ? UI.table('Latest Database Transactions', [
        ['Transaction', r => `<a href="transactions.html#${Number(r.txn_id)}">${UI.esc(r.txn_name)}</a>`],
        ['By', r => UI.esc(r.user_name)],
        ['Result', r => UI.badge(r.status)],
        ['Time', r => UI.time(r.started_at)],
      ], d.recent_transactions, 'No transactions yet') : ''}
      ${UI.table('Top Campaigns by Revenue', [
        ['Campaign', r => UI.esc(r.campaign_name)],
        ['Client', r => UI.esc(r.company_name)],
        ['Spend', r => UI.money(r.total_spend), true],
        ['Revenue', r => UI.money(r.total_revenue), true],
        ['ROAS', r => `${UI.num(r.roas, 2)}x`, true],
      ], d.top_campaigns, 'No campaigns yet')}
    </div>`;
});
