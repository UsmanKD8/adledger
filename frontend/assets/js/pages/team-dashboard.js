Layout.init('team-dashboard');

// The first page of the five team roles: only the figures and the work of that role's task.
const me = Session.get();
const total = (rows, key) => rows.reduce((sum, r) => sum + Number(r[key] || 0), 0);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const nameOf = (rows, key, id, label) => UI.esc(rows.find(r => r[key] === id)?.[label] ?? '-');
const percent = (part, whole) => (whole ? `${UI.num((part / whole) * 100, 1)}%` : '–');

const isLate = d => d.status !== 'Done' && d.due_date && d.due_date < today();
const dueDate = d => `${UI.esc(d.due_date || '-')}${isLate(d) ? ' <strong class="late">Late</strong>' : ''}`;

// The next step of a record, saved with one click.
const STEPS = {
  deliverables: { Pending: ['In Progress', 'Start'], 'In Progress': ['Done', 'Mark done'] },
  leads: { New: ['Contacted', 'Mark contacted'] },
};
function stepButton(resource, row) {
  const [next, label] = STEPS[resource][row.status] || [];
  return next ? `<button class="btn btn-sm btn-primary" data-resource="${resource}" data-id="${Number(row[ID_KEYS[resource]])}" data-next="${next}">${label}</button>` : '';
}
const taskTable = (title, tasks, campaigns, users) => UI.table(title, [
  ['Task', d => UI.esc(d.title)],
  ['Campaign', d => nameOf(campaigns, 'campaign_id', d.campaign_id, 'campaign_name')],
  ...(users ? [['Assigned to', d => nameOf(users, 'user_id', d.user_id, 'full_name')]] : []),
  ['Due', dueDate],
  ['Status', d => UI.badge(d.status)],
  ['', d => stepButton('deliverables', d)],
], tasks, 'No open tasks', '<a class="btn btn-sm" href="deliverables.html">All deliverables</a>');

const VIEWS = {
  Strategist: {
    link: ['campaigns.html', 'Plan campaigns'],
    load: () => Promise.all([API.report('campaign-performance'), API.list('deliverables'), API.list('campaigns'), API.list('users')]),
    draw([perf, tasks, campaigns, users]) {
      const open = tasks.filter(d => d.status !== 'Done');
      const running = perf.filter(c => c.status === 'Active');
      return [[
        ['Active campaigns', UI.num(running.length)], ['Budget of active campaigns', UI.money(total(running, 'budget'))],
        ['Open tasks', UI.num(open.length)], ['Late tasks', UI.num(open.filter(isLate).length)],
      ], UI.table('Active campaigns', [
        ['Campaign', c => UI.esc(c.campaign_name)], ['Client', c => UI.esc(c.company_name)], ['Platform', c => UI.esc(c.platform)],
        ['Budget', c => UI.money(c.budget), true], ['Budget used', c => percent(c.total_spend, c.budget), true],
        ['Leads', c => UI.num(c.total_leads), true], ['ROAS', c => (c.roas === null ? '–' : `${UI.num(c.roas, 2)}x`), true],
      ], running, 'No active campaigns') + taskTable('Open tasks of the team', open, campaigns, users)];
    },
  },
  'Content Creator': {
    link: ['deliverables.html', 'Add content'],
    load: () => Promise.all([API.list('deliverables'), API.list('campaigns')]),
    draw([all, campaigns]) {
      const mine = all.filter(d => d.user_id === me.user_id);
      const count = status => UI.num(mine.filter(d => d.status === status).length);
      return [[['To start', count('Pending')], ['In progress', count('In Progress')], ['Finished', count('Done')], ['Late', UI.num(mine.filter(isLate).length)]],
        taskTable('My content', mine.filter(d => d.status !== 'Done'), campaigns)
        + UI.table('Finished content', [
          ['Task', d => UI.esc(d.title)], ['Campaign', d => nameOf(campaigns, 'campaign_id', d.campaign_id, 'campaign_name')], ['Due', d => UI.esc(d.due_date || '-')],
        ], mine.filter(d => d.status === 'Done'), 'Nothing finished yet')];
    },
  },
  'Ads Specialist': {
    link: ['ad-spend.html', 'Record ad spend'],
    load: () => Promise.all([API.list('ad_spend'), API.list('campaigns')]),
    draw([spend, campaigns]) {
      const clicks = total(spend, 'clicks');
      const rows = campaigns.map(c => {
        const mine = spend.filter(s => s.campaign_id === c.campaign_id);
        return { ...c, spent: total(mine, 'amount'), views: total(mine, 'impressions'), clicks: total(mine, 'clicks') };
      });
      return [[
        ['Total ad spend', UI.money(total(spend, 'amount'))], ['Impressions', UI.num(total(spend, 'impressions'))],
        ['Clicks', UI.num(clicks)], ['Cost per click', clicks ? UI.money(total(spend, 'amount') / clicks) : '–'],
      ], UI.table('Ads by campaign', [
        ['Campaign', c => UI.esc(c.campaign_name)], ['Platform', c => UI.esc(c.platform)], ['Status', c => UI.badge(c.status)],
        ['Spent', c => UI.money(c.spent), true], ['Budget left', c => UI.money(c.budget - c.spent), true],
        ['Clicks', c => UI.num(c.clicks), true], ['Click rate', c => percent(c.clicks, c.views), true],
      ], rows, 'No campaigns yet')];
    },
  },
  'Community Manager': {
    link: ['followups.html', 'Record a follow-up'],
    load: () => Promise.all([API.list('leads'), API.list('followups'), API.list('campaigns')]),
    draw([leads, calls, campaigns]) {
      const count = status => UI.num(leads.filter(l => l.status === status).length);
      const waiting = calls.filter(c => c.user_id === me.user_id && c.outcome === 'Pending');
      return [[['New leads', count('New')], ['Contacted', count('Contacted')], ['Became customers', count('Converted')], ['My open follow-ups', UI.num(waiting.length)]],
        UI.table('Leads waiting for a reply', [
          ['Lead', l => UI.esc(l.lead_name)], ['Campaign', l => nameOf(campaigns, 'campaign_id', l.campaign_id, 'campaign_name')],
          ['Phone', l => UI.esc(l.phone || '-')], ['Email', l => UI.esc(l.email || '-')], ['Since', l => UI.esc(l.lead_date)], ['', l => stepButton('leads', l)],
        ], leads.filter(l => l.status === 'New'), 'Every lead has been contacted', '<a class="btn btn-sm" href="leads.html">All leads</a>')
        + UI.table('My open follow-ups', [
          ['Lead', c => nameOf(leads, 'lead_id', c.lead_id, 'lead_name')], ['Method', c => UI.esc(c.method)], ['Date', c => UI.esc(c.followup_date)], ['Notes', c => UI.esc(c.notes || '-')],
        ], waiting, 'No open follow-ups')];
    },
  },
  Analyst: {
    link: ['reports.html', 'Open full reports'],
    load: () => Promise.all([API.report('campaign-performance'), API.list('leads')]),
    draw([perf, leads]) {
      const [spend, revenue] = [total(perf, 'total_spend'), total(perf, 'total_revenue')];
      const sources = Object.entries(leads.reduce((all, l) => ({ ...all, [l.source || 'Unknown']: (all[l.source || 'Unknown'] || 0) + 1 }), {}));
      return [[
        ['Ad spend', UI.money(spend)], ['Revenue', UI.money(revenue)],
        ['Return on ad spend', spend ? `${UI.num(revenue / spend, 2)}x` : '–'], ['Cost per lead', leads.length ? UI.money(spend / leads.length) : '–'],
      ], `<div class="grid-2">${UI.spendRevenueChart([...perf].sort((a, b) => b.total_revenue - a.total_revenue))}
        ${UI.bars('Leads by Source', sources.sort((a, b) => b[1] - a[1]))}</div>`];
    },
  },
};
const view = VIEWS[me.role];
const content = document.getElementById('content');

async function load() {
  const data = await view.load();
  if (!UI.changed(data)) return;
  const [figures, work] = view.draw(data);
  content.innerHTML = `
    <div class="page-head">
      <div><h1>${UI.esc(me.role)}</h1><p class="muted">${UI.esc(TEAM[me.role].task)}</p></div>
      <div class="page-actions"><a class="btn btn-primary" href="${view.link[0]}">${view.link[1]}</a></div>
    </div>
    ${UI.kpiGrid(figures)}
    <div class="stack">${work}</div>`;
}
content.addEventListener('click', async e => {
  const { resource, id, next } = e.target.dataset;
  if (!next) return;
  e.target.disabled = true;
  try { await API.update(resource, id, { status: next }); UI.toast(`Saved as ${next}`); await load(); } catch (err) { UI.toast(err.message, 'err'); e.target.disabled = false; }
});
UI.loadPage(load, true);
