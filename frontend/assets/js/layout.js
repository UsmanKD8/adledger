// Builds the sidebar + topbar shell shared by every page inside /pages, and
// decides which pages each role can open. The server checks the role again.
const STAFF = ['Admin', 'Manager', 'Sales'];
const TECHNICAL = ['Admin', 'Developer'];
// One role for each main task of the agency (same list as TEAM in backend/utils/auth.py).
const TEAM = {
  Strategist: { task: 'Strategy and campaign planning', read: ['clients', 'campaigns', 'deliverables', 'users'], write: ['campaigns', 'deliverables'] },
  'Content Creator': { task: 'Content creation: posts, copy and video', read: ['campaigns', 'deliverables', 'users'], write: ['deliverables'] },
  'Ads Specialist': { task: 'Paid ads: spend, impressions and clicks', read: ['campaigns', 'ad_spend'], write: ['ad_spend'] },
  'Community Manager': { task: 'Community: replying to and following up leads', read: ['campaigns', 'leads', 'followups', 'users'], write: ['leads', 'followups'] },
  Analyst: { task: 'Analytics and reporting', read: ['campaigns', 'ad_spend', 'leads', 'sales'], write: [] },
};
const TEAM_ROLES = Object.keys(TEAM);
const AGENCY = [...STAFF, ...TEAM_ROLES]; // everyone who can be given work
const LEAD_CALLERS = ['Manager', 'Sales', 'Community Manager'];

// 24 × 24 line icons.
const ICONS = {
  grid: '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z"/>',
  terminal: '<path d="M3 5h18v14H3zM7 10l3 2.5L7 15M12.5 15H16"/>',
  chart: '<path d="M4 4v16h16M8 16v-4M12.5 16V8M17 16v-6"/>',
  swap: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  nodes: '<path d="M4 4h6v5H4zM14 15h6v5h-6zM7 9v8.5h7"/>',
  building: '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>',
  megaphone: '<path d="M4 10v4h3l9 5V5l-9 5zM8 14.5V19h3v-3M19 10v4"/>',
  coins: '<path d="M12 5c4 0 7 1 7 2.5S16 10 12 10 5 9 5 7.500 8 5 12 5zM5 7.500v9C5 18 8 19 12 19s7-1 7-2.500v-9M5 12c0 1.500 3 2.500 7 2.500s7-1 7-2.500"/>',
  check: '<path d="M4 4h16v16H4zM8 12l3 3 5-6"/>',
  person: '<path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.500 20c.7-3.500 3.700-5 7.500-5s6.800 1.500 7.500 5"/>',
  people: '<path d="M9 5a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM2.500 19c.6-3 3-4.500 6.500-4.500s5.900 1.500 6.500 4.500M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.800c1.900.6 3.100 2 3.500 4.200"/>',
  phone: '<path d="M5 4h4l1.500 5L8 10.500c1 2.300 3.200 4.500 5.500 5.500L15 13.500l5 1.500v4c0 .6-.4 1-1 1C11 20 4 13 4 5c0-.6.4-1 1-1z"/>',
  tag: '<path d="M4 4h8l8 8-8 8-8-8zM8 8h.01"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  card: '<path d="M3 6h18v12H3zM3 10h18M7 15h3"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  leave: '<path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"/>',
  tick: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  save: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 20h16"/>',
  print: '<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>',
  brush: '<path d="M20 4c-5 1.500-9 5-11 9l2 2c4-2 7.500-6 9-11zM8 14c-2.500 0-3 2-3 3.500 0 1-.7 1.800-1.500 2.500 4 .5 6.500-.8 6.500-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const NAV = [
  { section: 'Overview', roles: [...AGENCY, 'Developer'] },
  { key: 'dashboard', label: 'Dashboard', icon: 'grid', roles: STAFF },
  { key: 'team-dashboard', label: 'My Work', icon: 'grid', roles: TEAM_ROLES },
  { key: 'customer-dashboard', label: 'Overview', icon: 'grid', roles: ['Customer'] },
  { key: 'my-campaigns', label: 'Campaigns', icon: 'megaphone', roles: ['Customer'] },
  { key: 'my-leads', label: 'Leads', icon: 'person', roles: ['Customer'] },
  { key: 'my-billing', label: 'Billing', icon: 'file', roles: ['Customer'] },
  { key: 'my-tasks', label: 'Tasks', icon: 'check', roles: ['Customer'] },
  { key: 'dev-dashboard', label: 'Developer Dashboard', icon: 'terminal', roles: TECHNICAL },
  { key: 'site-editor', label: 'Website Editor', icon: 'brush', roles: ['Developer'] },
  { key: 'reports', label: 'Attribution Reports', icon: 'chart', roles: [...STAFF, 'Strategist', 'Ads Specialist', 'Analyst'] },
  { section: 'Database', roles: TECHNICAL },
  { key: 'transactions', label: 'Transaction Monitor', icon: 'swap', roles: TECHNICAL, newTab: true },
  { key: 'diagrams', label: 'ERD & DFD', icon: 'nodes', roles: TECHNICAL },
  { section: 'Marketing', roles: [...STAFF, 'Strategist', 'Content Creator', 'Ads Specialist'] },
  { key: 'clients', label: 'Clients', icon: 'building', roles: STAFF },
  { key: 'campaigns', label: 'Campaigns', icon: 'megaphone', roles: [...STAFF, 'Strategist'] },
  { key: 'ad-spend', label: 'Ad Spend', icon: 'coins', roles: [...STAFF, 'Ads Specialist'] },
  { key: 'deliverables', label: 'Deliverables', icon: 'check', roles: [...STAFF, 'Strategist', 'Content Creator'] },
  { section: 'Sales', roles: [...STAFF, 'Community Manager'] },
  { key: 'leads', label: 'Leads', icon: 'person', roles: [...STAFF, 'Community Manager'] },
  { key: 'followups', label: 'Follow-ups', icon: 'phone', roles: [...STAFF, 'Community Manager'] },
  { key: 'sales', label: 'Sales', icon: 'tag', roles: STAFF },
  { section: 'Billing', roles: STAFF },
  { key: 'invoices', label: 'Invoices', icon: 'file', roles: STAFF },
  { key: 'payments', label: 'Payments', icon: 'card', roles: STAFF },
  { section: 'Access', roles: STAFF },
  { key: 'users', label: 'User Accounts', icon: 'people', roles: STAFF },
  // Opened from the user menu or from a list, not from the sidebar.
  { key: 'account', label: 'My account', roles: [...AGENCY, 'Developer', 'Customer'], hidden: true },
  { key: 'invoice', label: 'Invoice', roles: [...STAFF, 'Customer'], hidden: true },
];

// The first page after signing in.
function homePage(user) {
  if (TEAM[user.role]) return 'team-dashboard.html';
  return { Customer: 'customer-dashboard.html', Developer: 'dev-dashboard.html' }[user.role] || 'dashboard.html';
}

// These stay in the menu, so nobody loses the way back (same list in backend/routes/settings.py).
const FIXED_PAGES = ['dashboard', 'team-dashboard', 'customer-dashboard', 'dev-dashboard', 'site-editor', 'users'];

// The menu of one role with the names and hidden pages of the Website Editor.
function menuFor(roles, values = Site.get()) {
  const items = NAV.filter(n => !n.hidden && n.roles.some(role => roles.includes(role)))
    .filter(n => n.section || FIXED_PAGES.includes(n.key) || values[`hide:${n.key}`] !== '1')
    .map(n => (n.section ? n : { ...n, label: values[`label:${n.key}`] || n.label }));
  return items.filter((n, i) => !n.section || (items[i + 1] && !items[i + 1].section)); // no empty sections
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
    if (!user) { window.location.replace('../signin.html'); throw new Error('Not logged in'); }
    const nav = NAV.filter(n => n.roles.includes(user.role));
    if (!nav.some(n => n.key === activeKey)) {
      window.location.replace(homePage(user));
      throw new Error('This role cannot open this page');
    }

    this.watchAccount(user);

    if (fullScreen) {
      document.body.innerHTML = `
        <header class="screen-bar">
          <div class="brand"><img class="logo" src="../assets/img/logo.svg" alt=""><span class="app-name"></span> <span class="screen-title">${nav.find(n => n.key === activeKey).label}</span></div>
          <span class="live" id="live"></span>
          <div class="user">
            <span>${UI.esc(user.full_name)} <small>(${UI.esc(user.role)})</small></span>
            ${themeButton}
            <a class="btn btn-sm" href="${homePage(user)}">Back to the app</a>
          </div>
        </header>
        <main id="content" class="content screen"></main>`;
      this.followSite();
      return;
    }

    document.body.innerHTML = `
      <div class="app">
        <aside class="sidebar">
          <a class="brand" href="${homePage(user)}"><img class="logo" src="../assets/img/logo.svg" alt=""><span class="app-name"></span></a>
          <nav></nav>
        </aside>
        <div class="main">
          <header class="topbar">
            <button class="icon-btn menu-btn" aria-label="Menu">☰</button>
            <span>${CONFIG.USE_MOCK ? '<span class="badge badge-contacted" title="The database is offline, so data is saved only in this browser">Demo mode<span class="long-only">: saved in this browser only</span></span>' : ''}</span>
            <div class="top-tools">${themeButton}<div class="user">
              <button class="user-btn" id="userBtn" aria-label="Account menu" aria-expanded="false">
                <span class="avatar">${UI.esc(user.full_name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</span>
                <span id="userName">${UI.esc(user.full_name)}<small>${UI.esc(user.role)}</small></span>${icon('down')}
              </button>
              <div class="menu" id="userMenu" hidden>
                <a href="account.html">${icon('person')}My account</a>
                <button id="logoutBtn">${icon('leave')}Sign out</button>
              </div>
            </div></div>
          </header>
          <main id="content" class="content"></main>
        </div>
      </div>`;
    this.followSite(() => {
      document.querySelector('.sidebar nav').innerHTML = menuFor([user.role]).map(n => (n.section
        ? `<div class="nav-section">${n.section}</div>`
        : `<a href="${n.key}.html" ${n.newTab ? 'target="_blank" title="Opens in its own tab"' : ''} class="nav-link ${n.key === activeKey ? 'active' : ''}">${icon(n.icon)}${UI.esc(n.label)}${n.newTab ? `<span class="new-tab">${icon('out')}</span>` : ''}</a>`)).join('');
      Site.notice(document.querySelector('.topbar'));
    });

    document.querySelector('.menu-btn').addEventListener('click', e => {
      e.stopPropagation();
      document.body.classList.toggle('nav-open');
    });
    document.querySelector('.main').addEventListener('click', () => document.body.classList.remove('nav-open'));
    const userBtn = document.getElementById('userBtn');
    const menu = document.getElementById('userMenu');
    const toggleMenu = open => { menu.hidden = !open; userBtn.setAttribute('aria-expanded', open); };
    userBtn.addEventListener('click', e => { e.stopPropagation(); toggleMenu(menu.hidden); });
    document.addEventListener('click', () => toggleMenu(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleMenu(false); });
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      const btn = document.getElementById('logoutBtn');
      btn.disabled = true;
      try {
        await API.logout();
      } catch (err) {
        btn.disabled = false;
        UI.toast(`You are still signed in. ${err.message}`, 'err');
        return;
      }
      localStorage.removeItem('adledger_demo');
      Session.clear();
      window.location.replace('../signin.html');
    });
  },

  // Draws the parts a Developer can change, now and after each change.
  followSite(draw = () => {}) {
    const all = () => {
      document.querySelector('.app-name').textContent = Site.name();
      draw();
    };
    all();
    addEventListener('sitechange', all);
  },

  // All tabs share one login. When it changes in another tab, this tab follows, so it
  // never shows one account while the server uses another.
  watchAccount(user) {
    const follow = () => {
      const now = Session.get();
      if (!now) window.location.replace('../signin.html');
      else if (now.user_id !== user.user_id || now.role !== user.role) window.location.replace(homePage(now));
    };
    window.addEventListener('storage', e => { if (e.key === 'adledger_user' || e.key === null) follow(); });
    // The Back button can show a saved copy of a page from before signing out.
    window.addEventListener('pageshow', e => { if (e.persisted) follow(); });
    if (CONFIG.USE_MOCK) return;
    API.request('/auth/me').then(({ user: real }) => {
      if (real.user_id !== user.user_id || real.role !== user.role) { Session.set(real); follow(); }
    }).catch(err => {
      if (err.status === 401) { Session.clear(); follow(); }
    });
  },
};
