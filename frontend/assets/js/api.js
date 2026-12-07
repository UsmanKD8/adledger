// Single place where the frontend talks to the backend.
// Every resource name matches a Flask route:  GET/POST /api/<resource>,
// PUT/DELETE /api/<resource>/<id>,  GET /api/reports/<name>.
const ID_KEYS = {
  users: 'user_id', clients: 'client_id', campaigns: 'campaign_id', ad_spend: 'spend_id',
  leads: 'lead_id', followups: 'followup_id', sales: 'sale_id', invoices: 'invoice_id',
  payments: 'payment_id', deliverables: 'deliverable_id',
};

const API = {
  async request(path, method = 'GET', body) {
    let res;
    try {
      res = await fetch(CONFIG.API_BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      const err = new Error('Cannot reach the server. Check that the backend is running.');
      err.status = 0;
      throw err;
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith('/auth/')) {
      Session.clear();
      window.location.href = window.location.pathname.includes('/pages/') ? '../index.html' : 'index.html';
      return new Promise(() => {}); // page is leaving; nothing more to show
    }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  list(resource) {
    if (CONFIG.USE_MOCK) return Promise.resolve([...MOCK[resource]]);
    return this.request(`/${resource}`);
  },

  create(resource, record) {
    if (CONFIG.USE_MOCK) return Mock.run(() => Mock.create(resource, record));
    return this.request(`/${resource}`, 'POST', record);
  },

  update(resource, id, record) {
    if (CONFIG.USE_MOCK) return Mock.run(() => Mock.update(resource, id, record));
    return this.request(`/${resource}/${id}`, 'PUT', record);
  },

  remove(resource, id) {
    if (CONFIG.USE_MOCK) return Mock.run(() => Mock.remove(resource, id));
    return this.request(`/${resource}/${id}`, 'DELETE');
  },

  // name: 'dashboard' | 'campaign-performance' | 'client-summary' | 'outstanding-invoices'
  report(name) {
    if (CONFIG.USE_MOCK) return Promise.resolve(Mock.report(name));
    return this.request(`/reports/${name}`);
  },

  login(email, password) {
    if (CONFIG.USE_MOCK) {
      return Mock.login(email, password);
    }
    return this.request('/auth/login', 'POST', { email, password });
  },

  signup(fullName, email, password) {
    if (CONFIG.USE_MOCK) return Mock.signup(fullName, email, password);
    return this.request('/auth/signup', 'POST', { full_name: fullName, email, password });
  },

  // Runs login/signup against the server. If the server or database cannot be
  // reached, switches to demo mode and runs it again on the sample data.
  async withDemoFallback(fn) {
    try {
      return await fn();
    } catch (err) {
      // 4xx = the server answered (wrong password, email taken, ...): show that error.
      if (CONFIG.USE_MOCK || (err.status >= 400 && err.status < 500)) throw err;
      CONFIG.USE_MOCK = true;
      const result = await fn();
      localStorage.setItem('adledger_demo', '1');
      return result;
    }
  },

  logout() {
    if (CONFIG.USE_MOCK) return Promise.resolve({ ok: true });
    return this.request('/auth/logout', 'POST').catch(() => ({}));
  },
};

// In-memory stand-in for the database, including the behaviour that the
// real DB gets from triggers and views.
const Mock = {
  // Demo accounts keep only a SHA-256 hash of their password, never the password itself.
  async hash(text) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  },

  publicUser(u) {
    return { user_id: u.user_id, full_name: u.full_name, email: u.email, role: u.role };
  },

  async login(email, password) {
    const user = MOCK.users.find(u => u.email === String(email).trim().toLowerCase());
    // Seeded users (04_seed.sql) use password123; demo sign-ups use their own password.
    const ok = user && (user.demo_hash ? user.demo_hash === await this.hash(password) : password === 'password123');
    if (!ok) throw Object.assign(new Error('Invalid email or password'), { status: 401 });
    return { user: this.publicUser(user) };
  },

  async signup(fullName, email, password) {
    email = String(email).trim().toLowerCase();
    fullName = String(fullName).trim();
    if (!fullName || !email || !password) throw new Error('Name, email and password are required');
    if (password.length < 8) throw new Error('Password must be at least 8 characters');
    if (MOCK.users.some(u => u.email === email)) throw new Error('An account with this email already exists');
    const demo_hash = await this.hash(password);
    const row = await this.run(() => this.create('users', { full_name: fullName, email, role: 'Sales', demo_hash }));
    return { user: this.publicUser(row) };
  },

  // Runs a change, saves the demo data, and turns thrown rule errors into a rejected promise.
  run(fn) {
    try {
      const result = fn();
      localStorage.setItem('adledger_mock', JSON.stringify(MOCK));
      return Promise.resolve(result);
    } catch (err) {
      return Promise.reject(err);
    }
  },

  create(resource, record) {
    const key = ID_KEYS[resource];
    const id = Math.max(0, ...MOCK[resource].map(r => r[key])) + 1;
    if (resource === 'payments') this.checkBalance(record.invoice_id, record.amount, null);
    const row = { ...record, [key]: id };
    if (resource === 'invoices') { MOCK.invoices.push(row); this.syncInvoiceStatus(id); MOCK.invoices.pop(); }
    MOCK[resource].push(row);
    if (resource === 'payments') this.syncInvoiceStatus(row.invoice_id);
    return row;
  },

  update(resource, id, record) {
    const key = ID_KEYS[resource];
    const row = MOCK[resource].find(r => r[key] == id);
    if (resource === 'payments') this.checkBalance(record.invoice_id ?? row.invoice_id, record.amount ?? row.amount, id);
    Object.assign(row, record);
    if (resource === 'payments' || resource === 'invoices') this.syncInvoiceStatus(row.invoice_id);
    return row;
  },

  remove(resource, id) {
    const key = ID_KEYS[resource];
    const row = MOCK[resource].find(r => r[key] == id);
    MOCK[resource] = MOCK[resource].filter(r => r[key] != id);
    if (resource === 'payments' && row) this.syncInvoiceStatus(row.invoice_id);
    return { ok: true };
  },

  // Mirrors trg_payment_before_insert / _update.
  checkBalance(invoiceId, amount, skipPaymentId) {
    const inv = MOCK.invoices.find(i => i.invoice_id == invoiceId);
    if (!inv) throw new Error('Invoice not found');
    const paid = MOCK.payments.filter(p => p.invoice_id == invoiceId && p.payment_id != skipPaymentId)
      .reduce((s, p) => s + Number(p.amount), 0);
    if (paid + Number(amount) > Number(inv.total_amount)) throw new Error('Payment exceeds the remaining invoice balance');
  },

  // Mirrors the "invoice -> Paid" trigger.
  syncInvoiceStatus(invoiceId) {
    const inv = MOCK.invoices.find(i => i.invoice_id == invoiceId);
    if (!inv) return;
    const paid = MOCK.payments.filter(p => p.invoice_id == invoiceId).reduce((s, p) => s + Number(p.amount), 0);
    const overdue = new Date(inv.due_date) < new Date(new Date().toDateString());
    inv.status = paid >= inv.total_amount ? 'Paid' : paid > 0 ? 'Partial' : overdue ? 'Overdue' : 'Unpaid';
  },

  // Mirrors the vw_campaign_performance view.
  campaignPerformance() {
    return MOCK.campaigns.map(c => {
      const client = MOCK.clients.find(cl => cl.client_id == c.client_id);
      const spend = MOCK.ad_spend.filter(s => s.campaign_id == c.campaign_id).reduce((s, r) => s + Number(r.amount), 0);
      const leads = MOCK.leads.filter(l => l.campaign_id == c.campaign_id);
      const sales = MOCK.sales.filter(s => leads.some(l => l.lead_id == s.lead_id));
      const revenue = sales.reduce((s, r) => s + Number(r.sale_amount), 0);
      const customers = new Set(sales.map(s => s.lead_id)).size;
      return {
        campaign_id: c.campaign_id,
        campaign_name: c.campaign_name,
        company_name: client ? client.company_name : '-',
        platform: c.platform,
        total_spend: spend,
        total_leads: leads.length,
        total_customers: customers,
        total_revenue: revenue,
        cost_per_lead: leads.length ? spend / leads.length : 0,
        cost_per_customer: customers ? spend / customers : 0,
        conversion_rate: leads.length ? (customers / leads.length) * 100 : 0,
        roas: spend ? revenue / spend : 0,
      };
    });
  },

  report(name) {
    const perf = this.campaignPerformance();
    if (name === 'campaign-performance') return perf;
    if (name === 'dashboard') {
      const sum = (arr, k) => arr.reduce((s, r) => s + Number(r[k]), 0);
      const invoiced = sum(MOCK.invoices, 'total_amount');
      const received = sum(MOCK.payments, 'amount');
      return {
        active_clients: MOCK.clients.filter(c => c.status === 'Active').length,
        active_campaigns: MOCK.campaigns.filter(c => c.status === 'Active').length,
        total_spend: sum(perf, 'total_spend'),
        total_leads: sum(perf, 'total_leads'),
        total_customers: sum(perf, 'total_customers'),
        total_revenue: sum(perf, 'total_revenue'),
        outstanding: invoiced - received,
        pending_deliverables: MOCK.deliverables.filter(d => d.status !== 'Done').length,
        top_campaigns: [...perf].sort((a, b) => b.total_revenue - a.total_revenue).slice(0, 5),
        leads_by_status: ['New', 'Contacted', 'Converted', 'Lost'].map(s => ({
          status: s, count: MOCK.leads.filter(l => l.status === s).length,
        })),
      };
    }
    const company = id => MOCK.clients.find(c => c.client_id == id)?.company_name || '-';
    const open = MOCK.invoices.map(i => {
      const amount_paid = MOCK.payments.filter(p => p.invoice_id == i.invoice_id).reduce((s, p) => s + Number(p.amount), 0);
      const days = Math.floor((Date.now() - new Date(i.due_date)) / 86400000);
      return { ...i, company_name: company(i.client_id), amount_paid, balance: i.total_amount - amount_paid, days_past_due: Math.max(days, 0) };
    }).filter(i => i.balance > 0);
    if (name === 'outstanding-invoices') return open;
    if (name === 'client-summary') {
      return MOCK.clients.map(c => {
        const mine = perf.filter(p => p.company_name === c.company_name);
        const sum = k => mine.reduce((s, r) => s + Number(r[k]), 0);
        return {
          client_id: c.client_id, company_name: c.company_name, status: c.status, total_campaigns: mine.length,
          total_spend: sum('total_spend'), total_leads: sum('total_leads'), total_revenue: sum('total_revenue'),
          outstanding: open.filter(i => i.client_id == c.client_id).reduce((s, i) => s + i.balance, 0),
        };
      });
    }
    return [];
  },
};
