// Builds the sidebar + topbar shell shared by every page inside /pages, and
// decides which pages each role can open. The server checks the role again.
const STAFF = ['Admin', 'Manager', 'Sales'];
const TECHNICAL = ['Admin', 'Developer'];

const NAV = [
  { section: 'Overview', roles: [...STAFF, 'Developer', 'Customer'] },
  { key: 'dashboard', label: 'Dashboard', icon: '▦', roles: STAFF },
  { key: 'customer-dashboard', label: 'My Dashboard', icon: '▦', roles: ['Customer'] },
  { key: 'dev-dashboard', label: 'Developer Dashboard', icon: '⌘', roles: TECHNICAL },
  { key: 'reports', label: 'Attribution Reports', icon: '◔', roles: STAFF },
  { section: 'Database', roles: TECHNICAL },
  { key: 'transactions', label: 'Transaction Monitor', icon: '⇄', roles: TECHNICAL, newTab: true },
  { key: 'diagrams', label: 'ERD & DFD', icon: '◇', roles: TECHNICAL },
  { section: 'Marketing', roles: STAFF },
  { key: 'clients', label: 'Clients', icon: '◉', roles: STAFF },
  { key: 'campaigns', label: 'Campaigns', icon: '➤', roles: STAFF },
  { key: 'ad-spend', label: 'Ad Spend', icon: '₨', roles: STAFF },
  { key: 'deliverables', label: 'Deliverables', icon: '☑', roles: STAFF },
  { section: 'Sales', roles: STAFF },
  { key: 'leads', label: 'Leads', icon: '☺', roles: STAFF },
  { key: 'followups', label: 'Follow-ups', icon: '☎', roles: STAFF },
  { key: 'sales', label: 'Sales', icon: '$', roles: STAFF },
  { section: 'Billing', roles: STAFF },
  { key: 'invoices', label: 'Invoices', icon: '▤', roles: STAFF },
  { key: 'payments', label: 'Payments', icon: '✓', roles: STAFF },
  { section: 'Access', roles: STAFF },
  { key: 'users', label: 'User Accounts', icon: '⚙', roles: STAFF },
];

// The first page after signing in.
function homePage(user) {
  return { Customer: 'customer-dashboard.html', Developer: 'dev-dashboard.html' }[user.role] || 'dashboard.html';
}

const Session = {
  get() { try { return JSON.parse(localStorage.getItem('adledger_user')); } catch { return null; } },
  set(user) { try { localStorage.setItem('adledger_user', JSON.stringify(user)); } catch {} },
  clear() { try { localStorage.removeItem('adledger_user'); } catch {} },
};

const Layout = {
  // fullScreen: the page gets its own screen without the sidebar.
  init(activeKey, { fullScreen = false } = {}) {
    const user = Session.get();
    if (!user) { window.location.replace('../index.html'); throw new Error('Not logged in'); }
    const nav = NAV.filter(n => n.roles.includes(user.role));
    if (!nav.some(n => n.key === activeKey)) {
      window.location.replace(homePage(user));
      throw new Error('This role cannot open this page');
    }

    if (fullScreen) {
      document.body.innerHTML = `
        <header class="screen-bar">
          <div class="brand"><img class="logo" src="../assets/img/logo.svg" alt="">${CONFIG.APP_NAME} <span class="screen-title">${nav.find(n => n.key === activeKey).label}</span></div>
          <span class="live" id="live"></span>
          <div class="user">
            <span>${UI.esc(user.full_name)} <small>(${UI.esc(user.role)})</small></span>
            <a class="btn btn-sm" href="${homePage(user)}">Back to the app</a>
          </div>
        </header>
        <main id="content" class="content screen"></main>`;
      return;
    }

    document.body.innerHTML = `
      <div class="app">
        <aside class="sidebar">
          <div class="brand"><img class="logo" src="../assets/img/logo.svg" alt="">${CONFIG.APP_NAME}</div>
          <nav>${nav.map(n => n.section
            ? `<div class="nav-section">${n.section}</div>`
            : `<a href="${n.key}.html" ${n.newTab ? 'target="_blank" title="Opens in its own tab"' : ''} class="nav-link ${n.key === activeKey ? 'active' : ''}"><i>${n.icon}</i>${n.label}${n.newTab ? '<span class="new-tab">↗</span>' : ''}</a>`).join('')}
          </nav>
        </aside>
        <div class="main">
          <header class="topbar">
            <button class="icon-btn menu-btn" aria-label="Menu">☰</button>
            <span class="muted">${CONFIG.USE_MOCK ? '<span class="badge badge-contacted" title="The database is offline, so sample data saved in this browser is shown">Demo mode · sample data</span>' : ''}</span>
            <div class="user">
              <span>${UI.esc(user.full_name)} <small class="muted">(${UI.esc(user.role)})</small></span>
              <button class="btn btn-sm" id="logoutBtn">Logout</button>
            </div>
          </header>
          <main id="content" class="content"></main>
        </div>
      </div>`;

    document.querySelector('.menu-btn').addEventListener('click', e => {
      e.stopPropagation();
      document.body.classList.toggle('nav-open');
    });
    document.querySelector('.main').addEventListener('click', () => document.body.classList.remove('nav-open'));
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await API.logout();
      Session.clear();
      localStorage.removeItem('adledger_demo');
      window.location.href = '../index.html';
    });
  },
};
