Layout.init('invoice');

// One invoice on paper. Customers get only their own invoices from the server.
async function readInvoice(id) {
  if (Session.get().role === 'Customer') {
    const d = await API.customerDashboard();
    return { invoice: d.invoices.find(i => i.invoice_id === id), client: d.company, payments: d.payments.filter(p => p.invoice_id === id) };
  }
  const [invoices, clients, payments] = await Promise.all(['invoices', 'clients', 'payments'].map(n => API.list(n)));
  const invoice = invoices.find(i => i.invoice_id === id);
  return { invoice, client: clients.find(c => c.client_id === invoice?.client_id), payments: payments.filter(p => p.invoice_id === id) };
}

UI.loadPage(async () => {
  const { invoice, client, payments } = await readInvoice(Number(new URLSearchParams(location.search).get('id')));
  if (!invoice) throw new Error('This invoice does not exist, or it belongs to another company');
  const no = UI.invoiceNo(invoice.invoice_id);
  const paid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  document.title = `${no} · AdLedger`; // also the file name when saved as PDF
  document.getElementById('content').innerHTML = `
    <div class="page-head">
      <div><h1>${no}</h1><p>${UI.badge(invoice.status)}</p></div>
      <div class="page-actions">
        <a class="btn" href="${Session.get().role === 'Customer' ? 'my-billing' : 'invoices'}.html">Back to invoices</a>
        <button class="btn btn-primary" id="printBtn">${icon('print')}Print or save as PDF</button>
      </div>
    </div>
    <article class="paper">
      <header>
        <div class="brand"><img class="logo" src="../assets/img/logo.svg" alt="">AdLedger</div>
        <div><h1>Invoice</h1><p>${no}</p></div>
      </header>
      <div class="to">
        <div><p class="muted">Billed to</p><p><strong>${UI.esc(client.company_name)}</strong></p>
          ${[client.contact_person, client.email, client.phone].filter(Boolean).map(v => `<p>${UI.esc(v)}</p>`).join('')}</div>
        <dl><dt>Issued</dt><dd>${UI.esc(invoice.issue_date)}</dd><dt>Due</dt><dd>${UI.esc(invoice.due_date)}</dd><dt>Status</dt><dd>${UI.esc(invoice.status)}</dd></dl>
      </div>
      <table class="table"><tbody>
        <tr><td>Marketing services</td><td class="num">${UI.money(invoice.total_amount)}</td></tr>
        <tr><td>Paid so far</td><td class="num">${UI.money(paid)}</td></tr>
        <tr class="total"><td>Balance due</td><td class="num">${UI.money(invoice.total_amount - paid)}</td></tr>
      </tbody></table>
      ${payments.length ? `<h2>Payments received</h2><table class="table"><thead><tr><th>Date</th><th>Method</th><th class="num">Amount</th></tr></thead>
        <tbody>${payments.map(p => `<tr><td>${UI.esc(p.payment_date)}</td><td>${UI.esc(p.payment_method)}</td><td class="num">${UI.money(p.amount)}</td></tr>`).join('')}</tbody></table>` : ''}
    </article>`;
  document.getElementById('printBtn').addEventListener('click', () => window.print());
});
