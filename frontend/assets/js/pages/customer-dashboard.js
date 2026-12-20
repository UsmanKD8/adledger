Layout.init('customer-dashboard');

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

async function load() {
  const d = await API.customerDashboard();
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-head"><div>
      <h1>${UI.esc(d.company.company_name)}</h1><p class="muted">Your campaigns, results and invoices</p>
    </div></div>
    ${UI.kpiGrid([
      ['Campaigns', UI.num(d.summary.total_campaigns)],
      ['Ad Spend', UI.money(d.summary.total_spend)],
      ['Leads', UI.num(d.summary.total_leads)],
      ['Revenue', UI.money(d.summary.total_revenue)],
      ['Balance to Pay', UI.money(d.summary.outstanding)],
    ])}
    <div class="stack">
      ${UI.table('Invoices', [
        ['Invoice', i => UI.invoiceNo(i.invoice_id)],
        ['Due date', i => UI.esc(i.due_date)],
        ['Total', i => UI.money(i.total_amount), true],
        ['Paid', i => UI.money(i.amount_paid), true],
        ['Balance', i => UI.money(i.balance), true],
        ['Status', i => UI.badge(i.status)],
        ['', i => (i.balance > 0 ? `<button class="btn btn-sm btn-primary" data-pay="${Number(i.invoice_id)}">Pay</button>` : '')],
      ], d.invoices, 'No invoices yet')}
      ${UI.spendRevenueChart(d.campaigns)}
      ${UI.table('Your Campaigns', [
        ['Campaign', c => UI.esc(c.campaign_name)],
        ['Platform', c => UI.esc(c.platform)],
        ['Status', c => UI.badge(c.status)],
        ['Leads', c => UI.num(c.total_leads), true],
        ['Customers', c => UI.num(c.total_customers), true],
        ['ROAS', c => `${UI.num(c.roas, 2)}x`, true],
      ], d.campaigns, 'The agency has not added a campaign yet')}
      <div class="grid-even">
        ${UI.table('Payments', [
          ['Invoice', p => UI.invoiceNo(p.invoice_id)],
          ['Date', p => UI.esc(p.payment_date)],
          ['Method', p => UI.esc(p.payment_method)],
          ['Amount', p => UI.money(p.amount), true],
        ], d.payments, 'No payments yet')}
        ${UI.table('Work in Progress', [
          ['Task', w => UI.esc(w.title)],
          ['Campaign', w => UI.esc(w.campaign_name)],
          ['Status', w => UI.badge(w.status)],
        ], d.deliverables, 'No tasks yet')}
      </div>
    </div>`;
  content.querySelectorAll('[data-pay]').forEach(b =>
    b.addEventListener('click', () => openPayForm(d.invoices.find(i => i.invoice_id == b.dataset.pay), load)));
}

UI.loadPage(load);
