// Demo mode: an in-browser stand-in for the Flask API and the MySQL database.
// It returns the same shapes as the real API and copies the rules that the
// database enforces (constraints, triggers, views and transactions).
// A transaction here keeps a copy of the data and puts it back on ROLLBACK.

const MOCK_TABLES = {
  users: ['agency_user', 'user account'], clients: ['client', 'client'], campaigns: ['campaign', 'campaign'],
  ad_spend: ['ad_spend', 'ad spend record'], leads: ['lead', 'lead'], followups: ['lead_followup', 'follow-up'],
  sales: ['sale', 'sale'], invoices: ['invoice', 'invoice'], payments: ['payment', 'payment'],
  deliverables: ['deliverable', 'deliverable'],
};

// Foreign keys of 01_schema.sql: [child, column, parent, what happens when the parent is deleted]
const MOCK_FOREIGN_KEYS = [
  ['users', 'client_id', 'clients', 'RESTRICT'],
  ['campaigns', 'client_id', 'clients', 'RESTRICT'],
  ['invoices', 'client_id', 'clients', 'RESTRICT'],
  ['ad_spend', 'campaign_id', 'campaigns', 'CASCADE'],
  ['deliverables', 'campaign_id', 'campaigns', 'CASCADE'],
  ['leads', 'campaign_id', 'campaigns', 'RESTRICT'],
  ['sales', 'lead_id', 'leads', 'RESTRICT'],
  ['followups', 'lead_id', 'leads', 'CASCADE'],
  ['lead_status_log', 'lead_id', 'leads', 'CASCADE'],
  ['followups', 'user_id', 'users', 'RESTRICT'],
  ['deliverables', 'user_id', 'users', 'RESTRICT'],
  ['payments', 'invoice_id', 'invoices', 'CASCADE'],
];

const Mock = {
  today: () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
  invoiceNo: id => `INV-${String(id).padStart(4, '0')}`,
  find: (resource, id) => MOCK[resource].find(r => r[ID_KEYS[resource]] == id),
  sum: (rows, key) => rows.reduce((s, r) => s + Number(r[key]), 0),
  paid(invoiceId, skipPaymentId) {
    return this.sum(MOCK.payments.filter(p => p.invoice_id == invoiceId && p.payment_id != skipPaymentId), 'amount');
  },

  // Other tabs may have changed the data, so every call starts from the saved copy.
  reload() {
    const saved = localStorage.getItem(MOCK_KEY);
    if (saved) Object.assign(MOCK, JSON.parse(saved));
    // Unpaid invoices become Overdue once their due date passes (vw_invoice_balance).
    MOCK.invoices.filter(i => i.status === 'Unpaid').forEach(i => this.refreshStatus(i.invoice_id));
  },
  save() { localStorage.setItem(MOCK_KEY, JSON.stringify(MOCK)); },

  // ------------------------------------------------------------ transactions

  /** Same idea as backend/utils/transaction.py: run the steps, then commit or undo all of them. */
  transaction(name, work) {
    this.reload();
    const copy = JSON.stringify(MOCK);
    const clock = performance.now();
    const t = {
      steps: [],
      userId: Session.get()?.user_id ?? null,
      cancelReason: null,
      add(action, table_name, detail, sql_text = null, result = 'OK') {
        this.steps.push({ step_no: this.steps.length + 1, action, table_name, detail, sql_text, result });
      },
      run(action, table, sql, detail, fn) {
        try {
          const value = fn?.();
          this.add(action, table, detail, sql);
          return value;
        } catch (err) {
          this.add(action, table, `${detail}: ${err.message}`, sql, 'FAILED');
          throw err;
        }
      },
      undo(from) {
        this.steps.slice(from).forEach(s => {
          if (s.result === 'OK' && ['INSERT', 'UPDATE', 'DELETE', 'TRIGGER'].includes(s.action)) s.result = 'UNDONE';
        });
      },
      savepoint(label) {
        this.add('SAVEPOINT', null, `Mark a point to return to: ${label}`, `SAVEPOINT ${label}`);
        this.point = { label, data: JSON.stringify(MOCK), at: this.steps.length };
      },
      rollbackToSavepoint() {
        Object.assign(MOCK, JSON.parse(this.point.data));
        this.undo(this.point.at);
        this.add('ROLLBACK TO', null, `Undo only the steps after ${this.point.label}`, `ROLLBACK TO SAVEPOINT ${this.point.label}`);
      },
    };

    t.add('BEGIN', null, 'Start: nothing is permanent until COMMIT', 'START TRANSACTION');
    let value;
    let error = null;
    try { value = work(t); } catch (err) { error = err; }
    const reason = error ? error.message : t.cancelReason;
    if (reason) {
      Object.assign(MOCK, JSON.parse(copy));
      t.undo(0);
      t.add('ROLLBACK', null, 'Every change was undone', 'ROLLBACK');
    } else {
      t.add('COMMIT', null, 'All steps saved permanently', 'COMMIT');
    }

    const user = MOCK.users.find(u => u.user_id === t.userId);
    const txn_id = (MOCK.transactions.at(-1)?.txn_id ?? 0) + 1;
    MOCK.transactions.push({
      txn_id, txn_name: name, status: reason ? 'ROLLED BACK' : 'COMMITTED',
      user_name: user?.full_name ?? 'Visitor', user_role: user?.role ?? null,
      started_at: new Date().toISOString(), duration_ms: Math.round((performance.now() - clock) * 10) / 10,
      error_message: reason, steps: t.steps,
    });
    MOCK.transactions = MOCK.transactions.slice(-200);
    this.save();
    if (error) throw error;
    return { value, txn_id };
  },

  // ------------------------------------------------------------- constraints

  // CHECK, UNIQUE and BEFORE-trigger rules of the database.
  validate(resource, row) {
    const key = ID_KEYS[resource];
    const taken = test => MOCK[resource].some(r => r[key] != row[key] && test(r));
    const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    const fail = message => { throw new Error(message); };
    const rules = {
      users() {
        if (taken(r => same(r.email, row.email))) fail(`A record with this value already exists: ${row.email}`);
        if ((row.role === 'Customer') !== Boolean(row.client_id)) fail('A Customer account must be linked to a client');
      },
      clients() {
        if (taken(r => same(r.company_name, row.company_name))) fail(`A record with this value already exists: ${row.company_name}`);
      },
      campaigns() {
        if (Number(row.budget) < 0) fail('Budget cannot be negative');
        if (row.end_date && row.end_date < row.start_date) fail('End date cannot be before the start date');
      },
      ad_spend() {
        if (taken(r => r.campaign_id == row.campaign_id && r.spend_date === row.spend_date)) fail('This campaign already has a spend record for that date');
        if (Number(row.amount) < 0) fail('Amount cannot be negative');
        if (Number(row.clicks || 0) > Number(row.impressions || 0)) fail('Clicks cannot be negative or more than impressions');
      },
      leads() {
        if (!row.email && !row.phone) fail('Enter at least an email or a phone number for the lead');
        const old = Mock.find('leads', row.lead_id)?.status;
        const sold = MOCK.sales.some(s => s.lead_id == row.lead_id);
        if (row.status !== old && row.status === 'Converted' && !sold) fail('A lead becomes Converted only when a sale is recorded');
        if (row.status !== old && old === 'Converted' && sold) fail('This lead has a sale, so it stays Converted');
      },
      sales() {
        if (taken(r => r.lead_id == row.lead_id)) fail('This lead already has a sale');
        if (!(Number(row.sale_amount) > 0)) fail('Sale amount must be more than 0');
        if (Mock.find('sales', row.sale_id)?.lead_id != row.lead_id && Mock.find('leads', row.lead_id)?.status === 'Lost') fail('Cannot record a sale for a lost lead');
      },
      invoices() {
        if (!(Number(row.total_amount) > 0)) fail('Invoice total must be more than 0');
        if (row.due_date < row.issue_date) fail('Due date cannot be before the issue date');
        if (row.invoice_id && Mock.paid(row.invoice_id) > Number(row.total_amount)) fail('Invoice total cannot be less than the amount already paid');
      },
      payments() {
        if (!(Number(row.amount) > 0)) fail('Payment amount must be more than 0');
        const invoice = Mock.find('invoices', row.invoice_id) || fail('Invoice not found');
        if (Mock.paid(row.invoice_id, row.payment_id) + Number(row.amount) > Number(invoice.total_amount)) {
          fail('Payment exceeds the remaining invoice balance');
        }
      },
    };
    rules[resource]?.();
    MOCK_FOREIGN_KEYS.forEach(([child, column, parent]) => {
      if (child === resource && row[column] && !this.find(parent, row[column])) fail('The selected related record does not exist');
    });
  },

  insertRow(resource, record) {
    const key = ID_KEYS[resource];
    const row = { ...record };
    Object.keys(row).forEach(k => { if (row[k] === '') row[k] = null; });
    this.validate(resource, row);
    row[key] = Math.max(0, ...MOCK[resource].map(r => r[key])) + 1;
    MOCK[resource].push(row);
    if (resource === 'invoices') this.refreshStatus(row.invoice_id);
    return row;
  },

  deleteRow(resource, id) {
    for (const [child, column, parent, rule] of MOCK_FOREIGN_KEYS) {
      if (parent !== resource) continue;
      const used = MOCK[child].filter(r => r[column] == id);
      if (used.length && rule === 'RESTRICT') throw new Error('This record is used by other records, so it cannot be deleted');
      MOCK[child] = MOCK[child].filter(r => r[column] != id);
    }
    MOCK[resource] = MOCK[resource].filter(r => r[ID_KEYS[resource]] != id);
  },

  // ---------------------------------------------------------------- triggers

  refreshStatus(invoiceId) {
    const inv = this.find('invoices', invoiceId);
    const paid = this.paid(invoiceId);
    inv.status = paid >= Number(inv.total_amount) ? 'Paid' : paid > 0 ? 'Partial' : inv.due_date < this.today() ? 'Overdue' : 'Unpaid';
    return inv.status;
  },

  noteStatus(t, trigger, invoiceId, before) {
    const after = this.refreshStatus(invoiceId);
    t.add('TRIGGER', 'invoice', `${trigger}: ${this.invoiceNo(invoiceId)} status ${before !== after ? `${before} → ${after}` : `stays ${after}`}`);
    return after;
  },

  logLeadStatus(leadId, oldStatus, newStatus) {
    MOCK.lead_status_log.push({ lead_id: Number(leadId), old_status: oldStatus, new_status: newStatus });
  },

  // --------------------------------------------------------------- API calls

  lockInvoice(t, invoiceId, clientId) {
    return t.run('LOCK', 'invoice',
      `SELECT invoice_id, status FROM invoice WHERE invoice_id = %s${clientId ? ' AND client_id = %s' : ''} FOR UPDATE`,
      'Lock the invoice row', () => {
        const inv = this.find('invoices', invoiceId);
        if (!inv || (clientId && inv.client_id != clientId)) throw new Error('Invoice not found');
        return inv;
      });
  },

  insertPayment(t, record) {
    const before = this.find('invoices', record.invoice_id).status;
    const row = t.run('INSERT', 'payment',
      'INSERT INTO payment (invoice_id, payment_date, amount, payment_method) VALUES (%s, %s, %s, %s)',
      `Payment of Rs ${record.amount} for ${this.invoiceNo(record.invoice_id)}`,
      () => this.insertRow('payments', record));
    this.noteStatus(t, 'trg_payment_after_insert', record.invoice_id, before);
    return row;
  },

  // The contacts of a lead are private: only the roles that contact leads get them (as in crud.py).
  list(resource) {
    const role = Session.get()?.role;
    if (TEAM[role] && !TEAM[role].read.includes(resource)) throw new Error('Your account cannot open this');
    if (resource !== 'leads' || LEAD_CALLERS.includes(role)) return [...MOCK[resource]];
    return MOCK.leads.map(({ email, phone, ...lead }) => lead);
  },

  // Same as backend/routes/settings.py: replaces all settings of one area.
  saveSettings(area, values) {
    if (Session.get()?.role !== 'Developer') throw new Error('Your account cannot open this');
    return this.transaction(`Edit website settings: ${area}`, t => {
      const next = Object.fromEntries(Object.entries(values).filter(([, v]) => v));
      t.run('UPDATE', 'site_setting', 'INSERT INTO site_setting (area, name, value, updated_by) VALUES (%s, %s, %s, %s) ...',
        `Save ${Object.keys(next).length} settings of ${area}`, () => { MOCK.settings = { ...MOCK.settings, [area]: next }; });
      return { settings: MOCK.settings };
    }).value;
  },

  create(resource, record) {
    const [table, label] = MOCK_TABLES[resource];
    record = this.cleanUser(resource, record);
    if (resource === 'payments') {
      return this.transaction('Record payment', t => {
        this.lockInvoice(t, record.invoice_id);
        return this.insertPayment(t, record);
      }).value;
    }
    const columns = Object.keys(record).filter(k => k !== 'demo_hash');
    return this.transaction(`Add ${label}`, t => {
      let lead;
      if (resource === 'sales') {
        lead = t.run('LOCK', 'lead', 'SELECT status FROM `lead` WHERE lead_id = %s FOR UPDATE', 'Lock the lead that bought',
          () => this.find('leads', record.lead_id));
      }
      const row = t.run('INSERT', table, `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '%s').join(', ')})`,
        `New ${label}`, () => this.insertRow(resource, record));
      if (lead) this.convertLead(t, lead);
      return row;
    }).value;
  },

  lockRow(t, resource, id) {
    const [table, label] = MOCK_TABLES[resource];
    return t.run('LOCK', table, `SELECT * FROM ${table} WHERE ${ID_KEYS[resource]} = %s FOR UPDATE`, `Lock ${label} #${id}`, () => {
      const row = this.find(resource, id);
      if (!row) throw new Error('Record not found');
      return row;
    });
  },

  update(resource, id, record, before) {
    const [table, label] = MOCK_TABLES[resource];
    record = this.cleanUser(resource, record);
    if (resource === 'users' && id == Session.get()?.user_id && record.role && record.role !== 'Admin') {
      throw new Error('You cannot change your own role');
    }
    if (resource === 'users' && id == Session.get()?.user_id && record.status === 'Pending') {
      throw new Error('You cannot deactivate your own account');
    }
    return this.transaction(`Edit ${label}`, t => {
      const row = this.lockRow(t, resource, id);
      const old = { ...row };
      this.checkUnchanged(row, before);
      const invoiceIds = resource === 'payments' ? [...new Set([Number(old.invoice_id), Number(record.invoice_id ?? old.invoice_id)])] : [];
      const statuses = invoiceIds.map(i => this.lockInvoice(t, i).status);
      const columns = Object.keys(record).filter(k => k !== 'demo_hash');
      t.run('UPDATE', table, `UPDATE ${table} SET ${columns.map(c => `${c} = %s`).join(', ')} WHERE ${ID_KEYS[resource]} = %s`,
        `Change ${label} #${id}`, () => {
          const next = { ...row, ...record };
          Object.keys(next).forEach(k => { if (next[k] === '') next[k] = null; });
          this.validate(resource, next);
          Object.assign(row, next);
        });
      invoiceIds.forEach((i, n) => this.noteStatus(t, 'trg_payment_after_update', i, statuses[n]));
      if (resource === 'invoices') this.noteStatus(t, 'trg_invoice_before_update', id, old.status);
      if (resource === 'sales' && row.lead_id != old.lead_id) {
        this.convertLead(t, this.find('leads', row.lead_id), 'trg_sale_after_update');
        this.reopenLead(t, old.lead_id, 'trg_sale_after_update');
      }
      if (resource === 'leads' && row.status !== old.status) {
        this.logLeadStatus(id, old.status, row.status);
        t.add('TRIGGER', 'lead_status_log', `trg_lead_status_log: ${old.status} → ${row.status} written to the history`);
      }
      return row;
    }).value;
  },

  remove(resource, id) {
    const [table, label] = MOCK_TABLES[resource];
    if (resource === 'users' && id == Session.get()?.user_id) throw new Error('You cannot delete your own account');
    this.transaction(`Delete ${label}`, t => {
      const row = this.lockRow(t, resource, id);
      const before = resource === 'payments' ? this.lockInvoice(t, row.invoice_id).status : null;
      t.run('DELETE', table, `DELETE FROM ${table} WHERE ${ID_KEYS[resource]} = %s`, `Remove ${label} #${id}`, () => this.deleteRow(resource, id));
      if (before) this.noteStatus(t, 'trg_payment_after_delete', row.invoice_id, before);
      if (resource === 'sales') this.reopenLead(t, row.lead_id, 'trg_sale_after_delete');
    });
    return { ok: true };
  },

  // Only customer accounts belong to a client. Passwords are stored as a hash (see withHash).
  cleanUser(resource, record) {
    if (resource !== 'users') return record;
    const { password, ...rest } = record;
    if (rest.role && rest.role !== 'Customer') rest.client_id = null;
    return rest;
  },

  // ---------------------------------------------------------------- accounts

  // Demo accounts live in this browser. Their passwords are stored salted and slow to guess, like on the server.
  async hash(password, salt = this.hex(crypto.getRandomValues(new Uint8Array(16)))) {
    const text = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 210000 }, key, 256);
    return `${salt}:${this.hex(new Uint8Array(bits))}`;
  },
  hex: bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join(''),

  // Seeded users (04_seed.sql) use password123; accounts made in demo mode use their own password.
  async rightPassword(user, password) {
    const saved = user.demo_hash;
    if (!saved) return password === 'password123';
    if (saved.includes(':')) return saved === await this.hash(password, saved.split(':')[0]);
    // Saved by an older version of this page.
    return saved === this.hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password))));
  },

  async withHash(resource, record) {
    if (resource !== 'users' || !record.password) return record;
    if (record.password.length < 8) throw new Error('Password must be at least 8 characters');
    return { ...record, demo_hash: await this.hash(record.password) };
  },

  publicUser(u) {
    return { user_id: u.user_id, full_name: u.full_name, email: u.email, role: u.role, client_id: u.client_id ?? null };
  },

  async login(email, password) {
    this.reload();
    const user = MOCK.users.find(u => u.email === String(email).trim().toLowerCase());
    const ok = user && await this.rightPassword(user, password);
    if (!ok) throw Object.assign(new Error('Invalid email or password'), { status: 401 });
    if (user.status === 'Pending') throw Object.assign(new Error('This account is waiting for approval by an Admin'), { status: 403 });
    return { user: this.publicUser(user) };
  },

  async updateMe({ full_name, current_password, new_password }) {
    this.reload();
    const user = this.find('users', Session.get().user_id);
    const name = String(full_name).trim();
    if (!name) throw new Error('Enter your name (up to 100 characters)');
    let demo_hash;
    if (new_password) {
      if (!await this.rightPassword(user, current_password)) throw new Error('The current password is wrong');
      if (new_password.length < 8) throw new Error('Password must be at least 8 characters');
      demo_hash = await this.hash(new_password);
    }
    this.transaction('Edit own account', t => {
      const row = this.find('users', user.user_id);
      t.run('UPDATE', 'agency_user', 'UPDATE agency_user SET full_name = %s WHERE user_id = %s', 'Change own name', () => { row.full_name = name; });
      if (demo_hash) {
        t.run('UPDATE', 'agency_user', 'UPDATE agency_user SET password_hash = %s WHERE user_id = %s', 'Change own password', () => { row.demo_hash = demo_hash; });
      }
    });
    return { user: this.publicUser(this.find('users', user.user_id)) };
  },

  async signup(form) {
    const full_name = String(form.full_name).trim();
    const role = form.role || 'Customer';
    const company = role === 'Customer' ? String(form.company_name).trim() : '-';
    const email = String(form.email).trim().toLowerCase();
    if (!full_name || !company || !email || !form.password) throw new Error('Name, company, email and password are required');
    if (form.password.length < 8) throw new Error('Password must be at least 8 characters');
    const demo_hash = await this.hash(form.password);
    const checkEmail = t => {
      t.add('CHECK', 'agency_user', 'Is the email already used?', 'SELECT user_id FROM agency_user WHERE email = %s');
      if (MOCK.users.some(u => u.email === email)) throw new Error('An account with this email already exists');
    };
    if (role !== 'Customer') {
      this.transaction(`${role} sign-up`, t => {
        checkEmail(t);
        t.run('INSERT', 'agency_user',
          "INSERT INTO agency_user (full_name, email, password_hash, role, status) VALUES (%s, %s, %s, %s, 'Pending')",
          `New ${role} account, waiting for approval`,
          () => this.insertRow('users', { full_name, email, role, client_id: null, status: 'Pending', demo_hash }));
      });
      return { pending: true };
    }
    const { value } = this.transaction('Customer sign-up', t => {
      t.add('CHECK', 'client', 'Is the company already registered?', 'SELECT client_id FROM client WHERE company_name = %s');
      if (MOCK.clients.some(c => c.company_name.toLowerCase() === company.toLowerCase())) {
        throw new Error('This company is already registered. Ask the agency to add your account.');
      }
      checkEmail(t);
      const client = t.run('INSERT', 'client', 'INSERT INTO client (company_name, contact_person, email) VALUES (%s, %s, %s)', 'New company',
        () => this.insertRow('clients', { company_name: company, contact_person: full_name, email, phone: null, industry: null, status: 'Active' }));
      const user = t.run('INSERT', 'agency_user',
        "INSERT INTO agency_user (full_name, email, password_hash, role, client_id) VALUES (%s, %s, %s, 'Customer', %s)",
        'New customer account for that company',
        () => this.insertRow('users', { full_name, email, role: 'Customer', client_id: client.client_id, status: 'Active', demo_hash }));
      t.userId = user.user_id;
      return user;
    });
    return { user: this.publicUser(value) };
  },

  // ------------------------------------------------------ customer dashboard

  customerDashboard() {
    const id = Session.get().client_id;
    const company = this.find('clients', id);
    if (!company) throw new Error('This account is not linked to a company');
    const campaigns = this.campaignPerformance().filter(c => c.client_id == id)
      .map(c => ({ ...this.find('campaigns', c.campaign_id), ...c })).reverse();
    const invoices = MOCK.invoices.filter(i => i.client_id == id).map(i => {
      const amount_paid = this.paid(i.invoice_id);
      return { ...i, amount_paid, balance: i.total_amount - amount_paid };
    }).reverse();
    return {
      company, campaigns, invoices,
      summary: {
        total_campaigns: campaigns.length, total_spend: this.sum(campaigns, 'total_spend'),
        total_leads: this.sum(campaigns, 'total_leads'), total_revenue: this.sum(campaigns, 'total_revenue'),
        outstanding: this.sum(invoices, 'balance'),
      },
      payments: MOCK.payments.filter(p => invoices.some(i => i.invoice_id == p.invoice_id)).reverse(),
      deliverables: MOCK.deliverables
        .map(d => ({ ...d, campaign_name: campaigns.find(c => c.campaign_id == d.campaign_id)?.campaign_name }))
        .filter(d => d.campaign_name),
      leads: MOCK.leads
        .map(l => ({ ...l, campaign_name: campaigns.find(c => c.campaign_id == l.campaign_id)?.campaign_name }))
        .filter(l => l.campaign_name).reverse(),
    };
  },

  // Same rules as backend/routes/customer.py: only records of the customer's own company.
  lockOwn(t, table, id) {
    const resource = { campaign: 'campaigns', lead: 'leads', deliverable: 'deliverables' }[table];
    return t.run('LOCK', table, `SELECT status FROM ${table} … WHERE ${table}_id = %s AND client_id = %s FOR UPDATE`,
      `Lock the ${table}, only if it belongs to this customer`, () => {
        const row = this.find(resource, id);
        const campaign = table === 'campaign' ? row : row && this.find('campaigns', row.campaign_id);
        if (campaign?.client_id != Session.get().client_id) throw new Error(`${table[0].toUpperCase()}${table.slice(1)} not found`);
        return row;
      });
  },

  customerAdd(kind, form) {
    const [label, parent] = {
      campaigns: ['campaign'], leads: ['lead', 'campaign'], ad_spend: ['ad spend', 'campaign'],
      sales: ['sale', 'lead'], deliverables: ['task', 'campaign'],
    }[kind];
    const user = Session.get();
    const defaults = {
      campaigns: { client_id: user.client_id, status: 'Active' }, leads: { status: 'New' },
      ad_spend: { impressions: 0, clicks: 0 }, sales: {}, deliverables: { user_id: user.user_id, status: 'Pending' },
    }[kind];
    const filled = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
    const record = { ...defaults, ...filled };
    const [table] = MOCK_TABLES[kind];
    const columns = Object.keys(record);
    return this.transaction(`Customer adds ${label}`, t => {
      const owner = parent && this.lockOwn(t, parent, form[`${parent}_id`]);
      const row = t.run('INSERT', table, `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '%s').join(', ')})`,
        `New ${label}`, () => this.insertRow(kind, record));
      if (kind === 'sales') this.convertLead(t, owner);
      return row;
    }).value;
  },

  customerEdit(kind, id, form, before) {
    const table = { campaigns: 'campaign', leads: 'lead' }[kind];
    this.transaction(`Customer edits ${table}`, t => {
      const row = this.lockOwn(t, table, id);
      const old = { ...row };
      this.checkUnchanged(row, before);
      if (kind === 'leads' && form.status && form.status !== old.status && [form.status, old.status].includes('Converted')) {
        throw new Error('A lead becomes Converted only when a sale is recorded, and then stays Converted');
      }
      t.run('UPDATE', table, `UPDATE ${table} SET ${Object.keys(form).map(c => `${c} = %s`).join(', ')} WHERE ${table}_id = %s`,
        `Change ${table} #${id}`, () => {
          const next = { ...row, ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v])) };
          this.validate(kind, next);
          Object.assign(row, next);
        });
      if (kind === 'leads' && row.status !== old.status) {
        this.logLeadStatus(id, old.status, row.status);
        t.add('TRIGGER', 'lead_status_log', `trg_lead_status_log: ${old.status} → ${row.status} written to the history`);
      }
    });
    return { ok: true };
  },

  customerCompany({ contact_person, email, phone, industry }) {
    this.transaction('Customer edits company', t => t.run('UPDATE', 'client',
      'UPDATE client SET contact_person = %s, email = %s, phone = %s, industry = %s WHERE client_id = %s', 'Change own contact details',
      () => Object.assign(this.find('clients', Session.get().client_id), { contact_person, email, phone, industry })));
    return { ok: true };
  },

  checkUnchanged(row, before) {
    if (before && Object.keys(before).some(k => k in row && row[k] !== before[k])) {
      throw new Error('Another user changed this record while you were editing. Close the form to see the new values, then edit again');
    }
  },

  customerFinishTask(id) {
    this.transaction('Customer finishes task', t => {
      const task = this.lockOwn(t, 'deliverable', id);
      t.run('UPDATE', 'deliverable', "UPDATE deliverable SET status = 'Done' WHERE deliverable_id = %s", 'Task is done',
        () => { task.status = 'Done'; });
    });
    return { ok: true };
  },

  // What trg_sale_converts_lead and trg_lead_status_log do after a sale.
  convertLead(t, lead, trigger = 'trg_sale_converts_lead') {
    if (lead.status === 'Converted') return;
    t.add('TRIGGER', 'lead', `${trigger}: lead status ${lead.status} → Converted`);
    t.add('TRIGGER', 'lead_status_log', 'trg_lead_status_log: status change written to the history');
    this.logLeadStatus(lead.lead_id, lead.status, 'Converted');
    lead.status = 'Converted';
  },

  // A lead whose sale was deleted or moved to another lead goes back to Contacted.
  reopenLead(t, leadId, trigger) {
    const lead = this.find('leads', leadId);
    if (lead.status !== 'Converted') return;
    t.add('TRIGGER', 'lead', `${trigger}: lead #${leadId} → Contacted`);
    this.logLeadStatus(leadId, 'Converted', 'Contacted');
    lead.status = 'Contacted';
  },

  customerPay({ invoice_id, amount, payment_method }) {
    return this.transaction('Customer pays invoice', t => {
      this.lockInvoice(t, invoice_id, Session.get().client_id);
      const row = this.insertPayment(t, { invoice_id: Number(invoice_id), payment_date: this.today(), amount, payment_method });
      return { payment_id: row.payment_id, invoice_status: this.find('invoices', invoice_id).status };
    }).value;
  },

  // ----------------------------------------------------- transaction monitor

  transactionList() {
    const all = MOCK.transactions;
    return {
      summary: {
        total: all.length,
        committed: all.filter(t => t.status === 'COMMITTED').length,
        rolled_back: all.filter(t => t.status === 'ROLLED BACK').length,
        avg_ms: all.length ? this.sum(all, 'duration_ms') / all.length : 0,
      },
      items: all.slice(-40).reverse(),
    };
  },

  runDemo(kind) {
    this.reload();
    const names = {
      commit: 'Demo: COMMIT', rollback: 'Demo: ROLLBACK', savepoint: 'Demo: SAVEPOINT', error: 'Demo: error → automatic ROLLBACK',
    };
    const counts = () => ({ invoices: MOCK.invoices.length, payments: MOCK.payments.length });
    const before = counts();
    const today = this.today();
    let invoice;
    const pay = (t, amount) => this.insertPayment(t, { invoice_id: invoice.invoice_id, payment_date: today, amount, payment_method: 'Cash' });
    try {
      this.transaction(names[kind], t => {
        const client = t.run('CHECK', 'client', 'SELECT MIN(client_id) AS id FROM client', 'Pick a client', () => MOCK.clients[0]);
        if (!client) throw new Error('Add a client first');
        invoice = t.run('INSERT', 'invoice',
          'INSERT INTO invoice (client_id, issue_date, due_date, total_amount) VALUES (%s, %s, %s, %s)', 'New demo invoice of Rs 1000',
          () => this.insertRow('invoices', { client_id: client.client_id, issue_date: today, due_date: '2999-12-31', total_amount: 1000 }));
        if (kind === 'commit') pay(t, 400);
        if (kind === 'rollback') { pay(t, 1000); t.cancelReason = 'Cancelled on purpose'; }
        if (kind === 'savepoint') { pay(t, 400); t.savepoint('after_first_payment'); pay(t, 300); t.rollbackToSavepoint(); }
        if (kind === 'error') pay(t, 5000);
      });
    } catch (err) {
      if (kind !== 'error' || !invoice) throw err;
    }
    const txn_id = MOCK.transactions.at(-1).txn_id;
    const after = counts();
    if (kind === 'commit' || kind === 'savepoint') {
      this.transaction('Demo clean-up', t => t.run('DELETE', 'invoice', 'DELETE FROM invoice WHERE invoice_id = %s',
        `Remove demo ${this.invoiceNo(invoice.invoice_id)}; its payments go with it (CASCADE)`,
        () => this.deleteRow('invoices', invoice.invoice_id)));
    }
    return { txn_id, before, after };
  },

  devOverview() {
    const tables = Object.entries(MOCK_TABLES).map(([resource, [table_name]]) => ({ table_name, row_count: MOCK[resource].length }));
    tables.push(
      { table_name: 'lead_status_log', row_count: MOCK.lead_status_log.length },
      { table_name: 'site_setting', row_count: Object.values(MOCK.settings ?? {}).reduce((n, area) => n + Object.keys(area).length, 0) },
      { table_name: 'transaction_log', row_count: MOCK.transactions.length },
      { table_name: 'transaction_step', row_count: MOCK.transactions.reduce((s, t) => s + t.steps.length, 0) });
    return {
      server: { version: 'Simulated', db_name: 'adledger_db', isolation: 'REPEATABLE-READ', ping_ms: null },
      tables: tables.sort((a, b) => a.table_name.localeCompare(b.table_name)), objects: MOCK_DB_OBJECTS, routes: MOCK_ROUTES,
    };
  },

  // ----------------------------------------------------------------- reports

  // Mirrors the vw_campaign_performance view.
  campaignPerformance() {
    return MOCK.campaigns.map(c => {
      const client = this.find('clients', c.client_id);
      const spend = this.sum(MOCK.ad_spend.filter(s => s.campaign_id == c.campaign_id), 'amount');
      const leads = MOCK.leads.filter(l => l.campaign_id == c.campaign_id);
      const sales = MOCK.sales.filter(s => leads.some(l => l.lead_id == s.lead_id));
      const revenue = this.sum(sales, 'sale_amount');
      const customers = new Set(sales.map(s => s.lead_id)).size;
      return {
        campaign_id: c.campaign_id, client_id: c.client_id, campaign_name: c.campaign_name,
        company_name: client ? client.company_name : '-', platform: c.platform, status: c.status, budget: c.budget,
        total_spend: spend, total_leads: leads.length, total_customers: customers, total_revenue: revenue,
        cost_per_lead: leads.length ? spend / leads.length : 0,
        cost_per_customer: customers ? spend / customers : 0,
        conversion_rate: leads.length ? (customers / leads.length) * 100 : 0,
        roas: spend ? revenue / spend : 0,
      };
    });
  },

  outstandingInvoices() {
    return MOCK.invoices.map(i => {
      const amount_paid = this.paid(i.invoice_id);
      const days = Math.round((new Date(this.today()) - new Date(i.due_date)) / 86400000);
      return {
        ...i, company_name: this.find('clients', i.client_id)?.company_name || '-',
        amount_paid, balance: i.total_amount - amount_paid, days_past_due: Math.max(days, 0),
      };
    }).filter(i => i.balance > 0);
  },

  report(name) {
    const perf = this.campaignPerformance();
    const open = this.outstandingInvoices();
    if (name === 'campaign-performance') return perf;
    if (name === 'outstanding-invoices') return open;
    if (name === 'client-summary') {
      return MOCK.clients.map(c => {
        const mine = perf.filter(p => p.client_id == c.client_id);
        return {
          client_id: c.client_id, company_name: c.company_name, status: c.status, total_campaigns: mine.length,
          total_spend: this.sum(mine, 'total_spend'), total_leads: this.sum(mine, 'total_leads'),
          total_revenue: this.sum(mine, 'total_revenue'),
          outstanding: this.sum(open.filter(i => i.client_id == c.client_id), 'balance'),
        };
      });
    }
    const count = (rows, key) => rows.reduce((all, r) => ({ ...all, [r[key]]: (all[r[key]] || 0) + 1 }), {});
    const leads = count(MOCK.leads, 'status');
    const summary = {
      active_clients: MOCK.clients.filter(c => c.status === 'Active').length,
      active_campaigns: MOCK.campaigns.filter(c => c.status === 'Active').length,
      total_spend: this.sum(perf, 'total_spend'),
      total_leads: this.sum(perf, 'total_leads'),
      total_customers: this.sum(perf, 'total_customers'),
      total_revenue: this.sum(perf, 'total_revenue'),
      outstanding: this.sum(open, 'balance'),
      pending_deliverables: MOCK.deliverables.filter(d => d.status !== 'Done').length,
      top_campaigns: [...perf].sort((a, b) => b.total_revenue - a.total_revenue).slice(0, 5),
      leads_by_status: ['New', 'Contacted', 'Converted', 'Lost'].map(status => ({ status, count: leads[status] || 0 })),
      overdue_invoices: open.filter(i => i.days_past_due > 0).sort((a, b) => b.days_past_due - a.days_past_due).slice(0, 5),
    };
    if (Session.get()?.role === 'Admin') {
      summary.accounts_by_role = Object.entries(count(MOCK.users, 'role')).map(([role, n]) => ({ role, count: n }));
      summary.pending_accounts = MOCK.users.filter(u => u.status === 'Pending');
      summary.recent_transactions = MOCK.transactions.slice(-6).reverse();
    }
    return summary;
  },
};
