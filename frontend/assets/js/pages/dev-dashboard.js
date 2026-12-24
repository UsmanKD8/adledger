Layout.init('dev-dashboard');

UI.loadPage(async () => {
  const [d, txns] = await Promise.all([API.devOverview(), API.transactions()]);
  const ofType = type => d.objects.filter(o => o.object_type === type);
  const failed = txns.items.filter(t => t.status === 'ROLLED BACK').slice(0, 6);
  const code = text => `<code>${UI.esc(text)}</code>`;

  document.getElementById('content').innerHTML = `
    <div class="page-head">
      <div><h1>Developer Dashboard</h1><p class="muted">Database and API health</p></div>
      <div class="page-actions">
        <button type="button" class="btn" data-code="backend/app.py">Source code</button>
        <a class="btn" href="diagrams.html">ERD & DFD</a>
        <a class="btn" href="site-editor.html">Website Editor</a>
        <a class="btn btn-primary" href="transactions.html">Open Transaction Monitor</a>
      </div>
    </div>
    ${UI.kpiGrid([
      ['MySQL version', d.server.version],
      ['Database response', d.server.ping_ms === null ? 'Demo mode' : `${UI.num(d.server.ping_ms, 1)} ms`],
      ['Isolation level', d.server.isolation.replace('-', ' ').toLowerCase()],
      ['Transactions', UI.num(txns.summary.total)],
      ['Rolled back', UI.num(txns.summary.rolled_back)],
      ['Tables', UI.num(d.tables.length)],
      ['Triggers', UI.num(ofType('Trigger').length)],
      ['API routes', UI.num(d.routes.length)],
    ])}
    <div class="stack">
      <div class="grid-even">
        ${UI.bars('Rows in Each Table', d.tables.map(t => [t.table_name, t.row_count]))}
        ${UI.table('Latest Rollbacks', [
          ['Transaction', t => `<a href="transactions.html#${Number(t.txn_id)}">${UI.esc(t.txn_name)}</a>`],
          ['Reason', t => `<span class="wrap">${UI.esc(t.error_message)}</span>`],
          ['Time', t => UI.time(t.started_at)],
        ], failed, 'No transaction has failed')}
      </div>
      <div class="grid-even">
        ${UI.table('Triggers', [['Name', o => code(o.object_name)], ['Table', o => code(o.on_table)]], ofType('Trigger'), 'No triggers')}
        ${UI.table('Views and Procedures', [['Name', o => code(o.object_name)], ['Type', o => UI.esc(o.object_type)]],
          [...ofType('View'), ...ofType('Procedure')], 'No views')}
      </div>
      ${UI.table('API Routes', [['Method', r => UI.badge(r.method)], ['Path', r => code(r.path)]], d.routes, 'No routes')}
    </div>`;
});
