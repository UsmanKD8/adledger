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
      window.location.href = window.location.pathname.includes('/pages/') ? '../signin.html' : 'signin.html';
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
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.list(resource));
    return this.request(`/${resource}`);
  },

  create(resource, record) {
    if (CONFIG.USE_MOCK) return Mock.withHash(resource, record).then(r => Mock.create(resource, r));
    return this.request(`/${resource}`, 'POST', record);
  },

  // before: the row as the form showed it. The save is refused if another user changed it since.
  update(resource, id, record, before) {
    if (CONFIG.USE_MOCK) return Mock.withHash(resource, record).then(r => Mock.update(resource, id, r, before));
    return this.request(`/${resource}/${id}`, 'PUT', { ...record, _before: before });
  },

  remove(resource, id) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.remove(resource, id));
    return this.request(`/${resource}/${id}`, 'DELETE');
  },

  // name: 'dashboard' | 'campaign-performance' | 'client-summary' | 'outstanding-invoices'
  report(name) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.report(name));
    return this.request(`/reports/${name}`);
  },

  login(email, password) {
    if (CONFIG.USE_MOCK) {
      return Mock.login(email, password);
    }
    return this.request('/auth/login', 'POST', { email, password });
  },

  // form: { role, full_name, company_name, email, password }; Admin and Developer get { pending: true }
  signup(form) {
    if (CONFIG.USE_MOCK) return Mock.signup(form);
    return this.request('/auth/signup', 'POST', form);
  },

  customerDashboard() {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.customerDashboard());
    return this.request('/customer/dashboard');
  },

  // Records a demo payment for one of the customer's own invoices.
  customerPay(payment) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.customerPay(payment));
    return this.request('/customer/payments', 'POST', payment);
  },

  // kind: campaigns, leads, ad_spend, sales or deliverables. Saved under the customer's own company.
  customerAdd(kind, record) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.customerAdd(kind, record));
    return this.request(`/customer/${kind}`, 'POST', record);
  },

  // before: the row as the form showed it, see update().
  customerEdit(kind, id, record, before) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.customerEdit(kind, id, record, before));
    return this.request(`/customer/${kind}/${id}`, 'PUT', { ...record, _before: before });
  },

  customerCompany(record) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.customerCompany(record));
    return this.request('/customer/company', 'PUT', record);
  },

  // form: { full_name, current_password, new_password }
  updateMe(form) {
    if (CONFIG.USE_MOCK) return Mock.updateMe(form);
    return this.request('/auth/me', 'PUT', form);
  },

  customerFinishTask(id) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.customerFinishTask(id));
    return this.request(`/customer/deliverables/${id}/done`, 'POST');
  },

  transactions() {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.transactionList());
    return this.request('/transactions');
  },

  // Colours, texts and menus of the website, see theme.js and the Website Editor.
  saveSettings(area, values) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.saveSettings(area, values));
    return this.request(`/settings/${area}`, 'PUT', values);
  },

  // kind: 'commit' | 'rollback' | 'savepoint' | 'error'
  runDemo(kind) {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.runDemo(kind));
    return this.request(`/transactions/demo/${kind}`, 'POST');
  },

  devOverview() {
    if (CONFIG.USE_MOCK) return this.mock(() => Mock.devOverview());
    return this.request('/dev/overview');
  },

  // Runs a demo-mode call on the latest saved data; a thrown rule error rejects the promise.
  async mock(fn) {
    Mock.reload();
    return fn();
  },

  // Runs login/signup against the server. If the server or database cannot be
  // reached, switches to demo mode and runs it again on the sample data.
  async withDemoFallback(fn) {
    const useDemo = async () => {
      const result = await fn();
      localStorage.setItem('adledger_demo', '1');
      return result;
    };
    if (CONFIG.USE_MOCK) return useDemo();
    try {
      return await fn();
    } catch (err) {
      // 4xx = the server answered (wrong password, email taken, ...): show that error.
      if (err.status >= 400 && err.status < 500) throw err;
      CONFIG.USE_MOCK = true;
      return useDemo();
    }
  },

  logout() {
    if (CONFIG.USE_MOCK) return Promise.resolve({ ok: true });
    return this.request('/auth/logout', 'POST');
  },
};
