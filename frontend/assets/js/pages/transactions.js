Layout.init('transactions', { fullScreen: true });

// Every table of the database, grouped the way the app uses them.
const TABLE_MAP = [
  ['Marketing', ['client', 'campaign', 'ad_spend', 'deliverable']],
  ['Sales', ['lead', 'lead_followup', 'sale', 'lead_status_log']],
  ['Billing', ['invoice', 'payment']],
  ['Access and design', ['agency_user', 'site_setting']],
];
const DEMOS = [
  ['commit', 'COMMIT', 'Invoice and payment are both saved'],
  ['rollback', 'ROLLBACK', 'Everything is cancelled, nothing is saved'],
  ['savepoint', 'SAVEPOINT', 'Only the second payment is undone'],
  ['error', 'Error', 'Payment is too big, MySQL undoes it all'],
];
const CHANGES = ['INSERT', 'UPDATE', 'DELETE', 'TRIGGER'];
const REFRESH_MS = 4000;
const STEP_MS = 600;

const state = { data: null, selected: null, follow: true, shown: Infinity, timer: null, demo: null };
const el = id => document.getElementById(id);
const current = () => state.data.items.find(t => t.txn_id === state.selected);

// During playback an undone step still looks saved until its ROLLBACK step is reached.
function resultAt(steps, i) {
  if (steps[i].result !== 'UNDONE') return steps[i].result;
  const undoneBy = steps.findIndex((s, n) => n > i && s.action.startsWith('ROLLBACK'));
  return undoneBy < state.shown ? 'UNDONE' : 'OK';
}

function listHtml() {
  return state.data.items.map(t => `
    <button class="txn-item ${t.txn_id === state.selected ? 'active' : ''}" data-txn="${t.txn_id}">
      <span class="txn-name">${UI.esc(t.txn_name)}</span>${UI.badge(t.status)}
      <small class="muted">#${t.txn_id} · ${UI.esc(t.user_name)} · ${UI.time(t.started_at)}</small>
    </button>`).join('') || '<p class="empty">No transactions yet. Run one of the demos above.</p>';
}

function flowHtml(t) {
  return `<ol class="flow">${t.steps.map((s, i) => {
    const visible = i < state.shown;
    const result = resultAt(t.steps, i);
    const kind = s.action === 'COMMIT' ? 'commit' : s.action.startsWith('ROLLBACK') ? 'rollback'
      : s.action === 'TRIGGER' ? 'trigger' : CHANGES.includes(s.action) ? 'change' : 'plain';
    return `
      <li class="step step-${kind} ${visible ? '' : 'step-waiting'} ${result === 'OK' ? '' : `step-${result.toLowerCase()}`} ${i === state.shown - 1 ? 'step-now' : ''}">
        <div class="step-head"><span class="step-no">${s.step_no}</span><strong>${UI.esc(s.action)}</strong></div>
        <div class="step-table">${s.table_name ? UI.esc(s.table_name) : '&nbsp;'}</div>
        <p>${UI.esc(s.detail)}</p>
        ${result === 'OK' ? '' : `<span class="step-flag">${result === 'UNDONE' ? '↩ Undone' : '✕ Failed'}</span>`}
      </li>`;
  }).join('')}</ol>`;
}

function mapHtml(t) {
  const touched = {};
  t.steps.forEach((s, i) => {
    if (s.table_name && i < state.shown) (touched[s.table_name] ??= []).push({ ...s, result: resultAt(t.steps, i) });
  });
  const tile = name => {
    const steps = touched[name];
    if (!steps) return `<div class="tile"><span>${name}</span></div>`;
    const changes = steps.filter(s => CHANGES.includes(s.action));
    const look = steps.some(s => s.result === 'FAILED') ? 'failed'
      : !changes.length ? 'read' : changes.every(s => s.result === 'UNDONE') ? 'undone' : 'changed';
    return `
      <div class="tile tile-${look}"><span>${name}</span>
        ${steps.map(s => `<small class="${s.result === 'OK' ? '' : 'struck'}">${s.step_no}. ${UI.esc(s.action)}</small>`).join('')}
      </div>`;
  };
  return TABLE_MAP.map(([group, tables]) => `
    <div class="tile-group"><h3>${group}</h3>${tables.map(tile).join('')}</div>`).join('');
}

function outcomeHtml(t) {
  if (state.shown < t.steps.length) return '<div class="outcome">Running… nothing is permanent yet</div>';
  if (t.status === 'ROLLED BACK') return `<div class="outcome outcome-bad"><strong>✕ Nothing was saved.</strong> ${UI.esc(t.error_message)}</div>`;
  const kept = t.steps.filter(s => CHANGES.includes(s.action) && s.result === 'OK');
  const tables = [...new Set(kept.map(s => s.table_name))];
  return `<div class="outcome outcome-good"><strong>✓ Saved permanently.</strong> ${tables.length ? `Changed: ${tables.map(UI.esc).join(', ')}` : 'No data was changed'}</div>`;
}

function demoCountsHtml(t) {
  const d = state.demo;
  if (d?.txn_id !== t.txn_id || state.shown < t.steps.length) return '';
  const cell = key => `<strong>${d.before[key]} → ${d.after[key]}</strong>`;
  return `<p class="demo-counts">Rows before → after: invoice ${cell('invoices')}, payment ${cell('payments')}
    ${t.status === 'COMMITTED' ? '<span class="muted">(the demo rows are then removed by “Demo clean-up”)</span>' : ''}</p>`;
}

function stepsHtml(t) {
  if (!t) return '<h2>What happened</h2><p class="empty">Choose a transaction to see its steps.</p>';
  return `
    <div class="detail-head">
      <div>
        <h2>${UI.esc(t.txn_name)} <small class="muted">#${t.txn_id}</small></h2>
        <p class="muted">${UI.esc(t.user_name)}${t.user_role ? ` (${UI.esc(t.user_role)})` : ''} · ${UI.time(t.started_at)} · ${UI.num(t.duration_ms, 1)} ms</p>
      </div>
      <button class="btn btn-sm" id="replayBtn">▶ Play step by step</button>
    </div>
    ${outcomeHtml(t)}
    ${demoCountsHtml(t)}
    ${flowHtml(t)}
    <details class="sql" ${state.sqlOpen ? 'open' : ''}><summary>SQL that ran</summary>
      <ol>${t.steps.map(s => `<li value="${s.step_no}">${s.sql_text ? `<code>${UI.esc(s.sql_text)}</code>` : '<span class="muted">Run by a MySQL trigger</span>'}</li>`).join('')}</ol>
      <p class="muted">%s marks a value. Values are never stored in the SQL.</p>
    </details>`;
}

function whereHtml(t) {
  return `
    <h2>Where it happened</h2>
    <div class="legend map-legend">
      <span><i class="key-changed"></i>Changed</span><span><i class="key-read"></i>Read or locked</span>
      <span><i class="key-undone"></i>Undone or failed</span>
    </div>
    ${mapHtml(t || { steps: [] })}`;
}

function render() {
  const s = state.data.summary;
  el('kpis').innerHTML = UI.kpiGrid([
    ['Transactions', UI.num(s.total)], ['Committed', UI.num(s.committed)],
    ['Rolled back', UI.num(s.rolled_back)], ['Average time', `${UI.num(s.avg_ms, 1)} ms`],
  ]);
  el('txnList').innerHTML = listHtml();
  renderDetail();
}

function renderDetail() {
  el('detail').innerHTML = stepsHtml(current());
  el('where').innerHTML = whereHtml(current());
}

function stopPlay() {
  clearInterval(state.timer);
  state.timer = null;
  state.shown = Infinity;
}

function play() {
  stopPlay();
  const total = current().steps.length;
  state.shown = 1;
  renderDetail();
  state.timer = setInterval(() => {
    state.shown += 1;
    if (state.shown >= total) stopPlay();
    renderDetail();
  }, STEP_MS);
}

function setFollow(on) {
  state.follow = on;
  el('follow').checked = on;
}

async function refresh() {
  const data = await API.transactions();
  const changed = !state.data || data.items[0]?.txn_id !== state.data.items[0]?.txn_id;
  state.data = data;
  if (!state.timer && (state.follow || !current())) state.selected = data.items[0]?.txn_id ?? null;
  if (!changed) return;
  if (state.timer) el('txnList').innerHTML = listHtml(); // do not disturb a running playback
  else render();
}

async function runDemo(kind, buttons) {
  buttons.forEach(b => { b.disabled = true; });
  try {
    state.demo = await API.runDemo(kind);
    setFollow(false);
    stopPlay();
    state.selected = state.demo.txn_id;
    await refresh();
    render();
    play();
    if (window.innerWidth < 1100) el('detail').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    UI.toast(err.message, 'err');
  }
  buttons.forEach(b => { b.disabled = false; });
}

UI.loadPage(async () => {
  stopPlay();
  state.data = null;
  const first = await API.transactions();
  el('content').innerHTML = `
    <div class="demo-row">${DEMOS.map(([kind, name, text]) => `
      <button class="card demo demo-${kind}" data-demo="${kind}"><strong>▶ ${name}</strong><span class="muted">${text}</span></button>`).join('')}
    </div>
    <div id="kpis"></div>
    <div class="monitor">
      <div class="card txn-panel">
        <div class="chart-head"><h2>Latest</h2>
          <label class="check"><input type="checkbox" id="follow"> Follow newest</label></div>
        <div id="txnList"></div>
      </div>
      <div class="card" id="detail"></div>
      <div class="card" id="where"></div>
    </div>`;

  state.data = first;
  const wanted = Number(location.hash.slice(1));
  const linked = first.items.some(t => t.txn_id === wanted);
  setFollow(!linked);
  state.selected = linked ? wanted : first.items[0]?.txn_id ?? null;
  const setLive = ok => {
    el('live').className = `live ${ok ? '' : 'live-off'}`;
    el('live').textContent = !ok ? 'Connection lost, trying again'
      : CONFIG.USE_MOCK ? 'Live · simulated in this browser' : 'Live from MySQL';
  };
  setLive(true);
  render();

  const buttons = [...document.querySelectorAll('[data-demo]')];
  buttons.forEach(b => b.addEventListener('click', () => runDemo(b.dataset.demo, buttons)));
  el('follow').addEventListener('change', e => {
    state.follow = e.target.checked;
    if (state.follow) { stopPlay(); state.selected = state.data.items[0]?.txn_id ?? null; render(); }
  });
  el('txnList').addEventListener('click', e => {
    const item = e.target.closest('[data-txn]');
    if (!item) return;
    stopPlay();
    setFollow(false);
    state.selected = Number(item.dataset.txn);
    render();
  });
  el('detail').addEventListener('click', e => { if (e.target.id === 'replayBtn') play(); });
  el('detail').addEventListener('toggle', e => { if (e.target.matches('.sql')) state.sqlOpen = e.target.open; }, true);

  clearInterval(state.poll);
  state.poll = setInterval(async () => {
    if (document.hidden) return;
    try { await refresh(); setLive(true); } catch { setLive(false); }
  }, REFRESH_MS);
});
