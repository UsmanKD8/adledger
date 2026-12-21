// The project tour: walks one click through frontend, backend and database.
// It explains with the sample data of 04_seed.sql and is not a live connection;
// the code shown is shortened from the files named above it.

// at: which part works. tables: [cells or status, mark] for the row it touches.
const PAID = ['3', '4', '10000'];
const SOLD = ['6', '10', '15000'];
const HISTORY = ['10', 'New', 'Converted'];
const STORIES = {
  pay: {
    name: 'A customer pays an invoice',
    screen: ['Pay INV-0004', [['Amount', '10000'], ['Method', 'Card']], 'Pay'],
    steps: [
      { at: 'front', title: 'The customer presses Pay', text: 'The page reads the form and hands it to one shared file, api.js.', file: 'frontend/assets/js/pages/customer-dashboard.js', code: "await API.customerPay({\n  invoice_id: 4, amount: 10000,\n  payment_method: 'Card' });" },
      { at: 'front', title: 'The browser sends a request', text: 'The data travels to the server as JSON. The sign-in cookie goes with it.', file: 'frontend/assets/js/api.js', find: 'res = await fetch(CONFIG.API_BASE', code: "fetch('/api/customer/payments', {\n  method: 'POST',\n  body: JSON.stringify(payment) })" },
      { at: 'back', done: 2, title: 'Flask checks who is asking', text: 'Only a signed-in customer may continue. The company comes from the account in the database, never from the browser.', file: 'backend/routes/customer.py', code: '@bp.post("/payments")\n@roles_required("Customer")\ndef pay():' },
      { at: 'back', done: 3, title: 'A transaction starts', text: 'From here, all changes are saved together or not at all.', file: 'backend/utils/transaction.py', code: 'START TRANSACTION' },
      { at: 'db', done: 3, title: 'MySQL locks the invoice', text: 'If a second person pays the same invoice now, they wait until this payment is finished.', file: 'backend/utils/billing.py', code: 'SELECT invoice_id, status FROM invoice\nWHERE invoice_id = 4 AND client_id = 1\nFOR UPDATE', tables: { invoice: ['Overdue', 'lock'] } },
      { at: 'db', done: 4, title: 'The payment is added', text: 'First a trigger checks the balance: 10,000 is less than 30,000, so the row is accepted.', file: 'backend/utils/billing.py', code: 'INSERT INTO payment\n  (invoice_id, payment_date, amount, payment_method)\nVALUES (%s, %s, %s, %s)', tables: { invoice: ['Overdue', 'lock'], payment: [PAID, 'new'] } },
      { at: 'db', done: 4, title: 'A trigger updates the invoice', text: 'This change is not written in Python. The database makes it after every payment, so the status always matches the payments.', file: 'database/02_triggers.sql', code: 'CREATE TRIGGER trg_payment_after_insert\nAFTER INSERT ON payment FOR EACH ROW\nBEGIN\n  CALL sp_refresh_invoice_status(NEW.invoice_id);\nEND', tables: { invoice: ['Partial', 'change'], payment: [PAID, ''] } },
      { at: 'back', done: 5, title: 'COMMIT makes it permanent', text: 'The lock is released, and every step is written to the transaction log.', file: 'backend/utils/transaction.py', code: 'self.db.commit()\nself._write_log("COMMITTED", None)', tables: { invoice: ['Partial', ''], payment: [PAID, ''] } },
      { at: 'front', done: 6, title: 'The page shows the result', text: 'The server answers 201 Created. The page loads the new balance: Rs 20,000.', file: 'frontend/assets/js/pages/customer-dashboard.js', code: 'const d = await API.customerDashboard();', tables: { invoice: ['Partial', ''], payment: [PAID, ''] }, message: ['Payment saved. Rs 20,000 left', 'good'] },
    ],
  },
  over: {
    name: 'A payment that is too big',
    screen: ['Pay INV-0004', [['Amount', '50000'], ['Method', 'Card']], 'Pay'],
    steps: [
      { at: 'front', title: 'Someone sends Rs 50,000', text: 'The invoice is only Rs 30,000. Suppose they got around the check in the browser.', file: 'frontend/assets/js/api.js', find: 'res = await fetch(CONFIG.API_BASE', code: "fetch('/api/customer/payments', {\n  method: 'POST',\n  body: JSON.stringify(payment) })" },
      { at: 'back', done: 3, title: 'Flask starts a transaction', text: 'The customer is signed in and the invoice is theirs, so the request goes on.', file: 'backend/utils/billing.py', code: 'with Transaction(name) as t:\n    invoice = lock_invoice(t, invoice_id, client_id)' },
      { at: 'db', done: 3, title: 'MySQL locks the invoice', text: 'Its balance cannot change while this payment is checked.', file: 'backend/utils/billing.py', code: 'SELECT invoice_id, status FROM invoice\nWHERE invoice_id = 4 AND client_id = 1\nFOR UPDATE', tables: { invoice: ['Overdue', 'lock'] } },
      { at: 'db', done: 4, title: 'A trigger refuses the payment', text: 'The rule lives in the database, so it holds for every program that uses the table.', file: 'database/02_triggers.sql', code: "IF v_paid + NEW.amount > v_total THEN\n  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT =\n    'Payment exceeds the remaining invoice balance';\nEND IF;", tables: { invoice: ['Overdue', 'lock'], payment: [['3', '4', '50000'], 'undone'] } },
      { at: 'back', done: 5, title: 'ROLLBACK undoes everything', text: 'The data is exactly as it was before. The failed attempt is still written to the log.', file: 'backend/utils/transaction.py', code: 'self.db.rollback()\nself._write_log("ROLLED BACK", reason)' },
      { at: 'front', done: 6, title: 'The customer sees why', text: 'The server answers 400 with a plain message. No payment was saved.', file: 'backend/app.py', code: 'if is_user_error(e):\n    return jsonify(error=friendly_message(e)), 400', message: ['Payment exceeds the remaining invoice balance', 'bad'] },
    ],
  },
  sale: {
    name: 'A lead becomes a customer',
    screen: ['New Sale', [['Lead', 'Kamran Butt'], ['Amount', '15000']], 'Save'],
    steps: [
      { at: 'front', title: 'The customer records a sale', text: 'Kamran Butt was a lead of the campaign Retargeting Q3. Now he buys.', file: 'frontend/assets/js/pages/customer-dashboard.js', code: 'await API.customerAdd(kind, form);' },
      { at: 'back', done: 3, title: 'Flask checks and starts', text: 'Only leads from the customer’s own campaigns are accepted.', file: 'backend/routes/customer.py', code: '@roles_required("Customer")\ndef add(kind):\n    ...\n    with Transaction(...) as t:' },
      { at: 'db', done: 3, title: 'MySQL locks the lead', text: 'One lead can have only one sale. The lock and a UNIQUE key both protect that rule.', file: 'backend/routes/customer.py', code: 'SELECT l.* FROM `lead` l\nJOIN campaign c ON c.campaign_id = l.campaign_id\nWHERE l.lead_id = 10 AND c.client_id = 1\nFOR UPDATE', tables: { lead: ['New', 'lock'] } },
      { at: 'db', done: 4, title: 'The sale is added', text: 'The sale points to the lead, and the lead points to the campaign. That chain is how revenue finds its campaign.', file: 'backend/routes/customer.py', find: "INSERT INTO {spec['table']}", code: 'INSERT INTO sale (lead_id, sale_date, sale_amount)\nVALUES (%s, %s, %s)', tables: { lead: ['New', 'lock'], sale: [SOLD, 'new'] } },
      { at: 'db', done: 4, title: 'Two triggers finish the work', text: 'One marks the lead as Converted. The other writes that change to the history table.', file: 'database/02_triggers.sql', code: "UPDATE `lead` SET status = 'Converted'\n WHERE lead_id = NEW.lead_id\n   AND status <> 'Converted';", tables: { lead: ['Converted', 'change'], sale: [SOLD, ''], lead_status_log: [HISTORY, 'new'] } },
      { at: 'back', done: 5, title: 'COMMIT saves all three changes', text: 'Sale, status and history become permanent in the same moment.', file: 'backend/utils/transaction.py', code: 'self.db.commit()', tables: { lead: ['Converted', ''], sale: [SOLD, ''], lead_status_log: [HISTORY, ''] } },
      { at: 'front', done: 6, title: 'The reports change by themselves', text: 'A view calculates revenue from the tables each time, so there is no total to update by hand.', file: 'database/03_views.sql', code: 'CREATE OR REPLACE VIEW vw_campaign_performance AS\nSELECT ...', tables: { lead: ['Converted', ''], sale: [SOLD, ''], lead_status_log: [HISTORY, ''] }, message: ['Sale saved. The lead is now Converted', 'good'] },
    ],
  },
};
const HEADS = {
  invoice: ['invoice_id', 'total_amount', 'status'], lead: ['lead_id', 'lead_name', 'status'],
  payment: ['payment_id', 'invoice_id', 'amount'], sale: ['sale_id', 'lead_id', 'sale_amount'],
  lead_status_log: ['lead_id', 'old_status', 'new_status'],
};
const MARKS = { lock: 'locked', new: 'new row', change: 'changed by trigger', undone: 'refused' };
const WORK = ['Check the sign-in', 'Check the role', 'Start the transaction', 'Run the SQL', 'COMMIT or ROLLBACK', 'Answer in JSON'];

const el = id => document.getElementById(id);
let story = 'pay';
let step = 0;
let timer = null;
let turn = 0; // which side of the code prism faces the reader; keeps counting so it never spins back the long way
const SIDES = ['front', 'back', 'db'];
const SIDE_NAMES = { front: 'Frontend', back: 'Backend', db: 'Database' };

function miniTable(name, cells, mark) {
  const body = cells
    ? `<tr class="${mark ? `row-${mark}` : ''}">${cells.map(c => `<td>${UI.esc(c)}</td>`).join('')}</tr>`
    : `<tr><td colspan="3" class="none">no new row yet</td></tr>`;
  return `<div class="mini"><b>${name}</b>${mark ? `<span class="mark">${MARKS[mark]}</span>` : ''}
    <table><thead><tr>${HEADS[name].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function databaseHtml(tables = {}) {
  if (story === 'sale') {
    const [status, mark] = tables.lead || ['New', ''];
    return miniTable('lead', ['10', 'Kamran Butt', status], mark)
      + ['sale', 'lead_status_log'].map(n => miniTable(n, ...(tables[n] || []))).join('');
  }
  const [status, mark] = tables.invoice || ['Overdue', ''];
  return miniTable('invoice', ['4', '30000', status], mark) + miniTable('payment', ...(tables.payment || []));
}

// The code sits on a three-sided prism, one side for each part of the project.
// It turns to the part that is working, then the lines of code fall into place.
function turnCode(s) {
  const away = (((SIDES.indexOf(s.at) - turn) % 3) + 3) % 3;
  turn += away === 2 ? -1 : away;
  el('ring').style.transform = `translateZ(calc(var(--depth) * -1)) rotateY(${turn * -120}deg)`;
  document.querySelectorAll('.face').forEach(face => {
    const active = face.dataset.face === s.at;
    face.inert = !active;
    if (!active) return;
    face.querySelector('small').innerHTML = `<b>${SIDE_NAMES[s.at]}</b> <button type="button" class="path" data-code="${s.file}" data-snippet="${UI.esc(s.find || s.code)}" title="Open the whole file">${s.file}</button>`;
    face.querySelector('pre').innerHTML = s.code.split('\n').map((line, i) =>
      `<span class="code-line" style="animation-delay:${(away ? 350 : 0) + i * 70}ms">${UI.esc(line) || ' '}</span>`).join('');
  });
}

function draw() {
  const { screen: [title, fields, button], steps } = STORIES[story];
  const s = steps[step];
  document.querySelectorAll('.part').forEach(p => p.classList.toggle('on', p.dataset.part === s.at));
  el('front').innerHTML = `<div class="mini-form"><b>${title}</b>
    ${fields.map(([k, v]) => `<div><span>${k}</span><em>${v}</em></div>`).join('')}<span class="btn btn-primary btn-sm">${button}</span></div>
    ${s.message ? `<p class="reply ${s.message[1]}">${s.message[0]}</p>` : ''}`;
  const done = s.done || 0;
  el('back').innerHTML = `<ol>${WORK.map((w, i) => `<li class="${i < done ? 'did' : ''}">${i < done ? icon('tick') : '<i></i>'}${w}</li>`).join('')}</ol>`;
  el('db').innerHTML = databaseHtml(s.tables);
  el('stepNo').textContent = `Step ${step + 1} of ${steps.length}`;
  el('stepTitle').textContent = s.title;
  el('stepText').textContent = s.text;
  turnCode(s);
  el('prev').disabled = step === 0;
  el('next').textContent = step === steps.length - 1 ? 'Start again' : 'Next step';
}

function go(n) {
  step = n % STORIES[story].steps.length;
  draw();
}

function stop() {
  clearInterval(timer);
  timer = null;
  el('play').textContent = 'Play';
}

el('stories').innerHTML = Object.entries(STORIES).map(([key, s]) =>
  `<button type="button" data-story="${key}" aria-pressed="${key === story}">${s.name}</button>`).join('');
el('stories').addEventListener('click', e => {
  if (!e.target.dataset.story) return;
  stop();
  story = e.target.dataset.story;
  el('stories').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.target));
  go(0);
});
el('prev').addEventListener('click', () => { stop(); go(step - 1); });
el('next').addEventListener('click', () => { stop(); go(step + 1); });
el('play').addEventListener('click', () => {
  if (timer) { stop(); return; }
  const last = () => step === STORIES[story].steps.length - 1;
  if (last()) go(0);
  el('play').textContent = 'Pause';
  timer = setInterval(() => { go(step + 1); if (last()) stop(); }, 4500);
});

el('diagramTabs').addEventListener('click', e => {
  const file = e.target.dataset.file;
  if (!file) return;
  el('diagramTabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.target));
  el('diagram').src = `assets/diagrams/${file}.svg`;
  el('diagram').alt = e.target.textContent;
  el('diagramLink').href = `assets/diagrams/${file}.svg`;
});

draw();
