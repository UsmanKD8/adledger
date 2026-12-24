# AdLedger: Project Guide

Campaign-to-Revenue Intelligence Platform · CSC204 Database Systems

| | |
|---|---|
| Live website | https://adledger-frontend.vercel.app |
| Code (GitHub) | https://github.com/UsmanKD8/adledger |
| Download code as ZIP | https://github.com/UsmanKD8/adledger/archive/refs/heads/main.zip |
| Team | Muhammad Usman Farooqi (frontend) · Ashar Arshad (backend) · Rayyan Asif (database) |

## 1. Logins

**Sign in:** https://adledger-frontend.vercel.app/signin.html · **Create an account:** https://adledger-frontend.vercel.app/signup.html

The sign-up page has the same three choices as the sign-in page:

- **Customer:** creates the account and a new, empty company. It can be used at once.
- **Admin** and **Dev:** the account waits as *Pending* until an Admin presses **Approve** on the User Accounts page.
  Otherwise anyone on the internet could make themselves an Admin.

Everyone can change their own name and password under *My account*.

These sample accounts all use the password `password123` (from `database/04_seed.sql`):

| Email | Role | Can do |
|---|---|---|
| `admin@adledger.test` | Admin | everything, including managing users; lead contacts are hidden |
| `manager@adledger.test` | Manager | add, edit and delete everything except users |
| `sales@adledger.test` | Sales | add and edit, but cannot delete |
| `strategist@adledger.test` | Strategist | plan campaigns and give tasks |
| `content@adledger.test` | Content Creator | posts, copy and videos (deliverables) |
| `ads@adledger.test` | Ads Specialist | ad spend, impressions and clicks |
| `community@adledger.test` | Community Manager | reply to leads, record follow-ups |
| `analyst@adledger.test` | Analyst | read figures and reports, change nothing |
| `dev@adledger.test` | Developer | Developer Dashboard, Transaction Monitor, ERD & DFD |
| `customer@adledger.test` | Customer | only Bloom Cosmetics: campaigns, ad spend, leads, sales, tasks and invoices |
| `gym@adledger.test` | Customer | only UrbanFit Gym |
| `store@adledger.test` | Customer | only TechNest Store |

A company never sees another company's records; the server filters every request by the account's company.
The Admin sees the totals and records of all companies, but not the email and phone of a company's leads.
Those are private to the company; Manager and Sales still see them because they call the leads.

## 2. Live website status (21 Dec 2026)

- The website opens and every page works.
- The backend on Vercel cannot reach the online database (Aiven), so the site runs in **demo mode**: the label
  "Demo mode: saved in this browser only" is shown at the top. Accounts and records made there stay in that one browser,
  so different people cannot see each other's work online until the database is connected.
  The Transaction Monitor then shows "simulated in this browser".
- To show real MySQL transactions, run the project on your own computer (section 5).
- When a working database link is saved, the site uses the real database automatically. No code change is needed.

Aiven ends its free MySQL plan on 21 December 2026, so the project moves to **Filess.io**: real MySQL, 2 free databases of
10 MB, 5 connections at a time, no card needed. Any other MySQL host that allows triggers works the same way.

**To connect the new database:**

1. Filess.io → sign up → **Create database** → MySQL → copy the link `mysql://user:password@host:port/database`.
2. Put it in `database/.remote.env` as `DATABASE_URL=<the link>` (this file is never uploaded) and load the tables:
   `backend/venv/Scripts/python.exe database/load_remote.py`
   It first checks that the host allows triggers, and it never touches a database that already has tables.
3. Vercel → project `adledger-api` → Settings → Environment Variables → add `DATABASE_URL` with the same link, and delete
   the old `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` and `DB_SSL_CA`.
4. Vercel → `adledger-api` → Deployments → newest → ⋯ → **Redeploy**.
5. Sign in as `admin@adledger.test` and give the seven sample accounts new passwords (User Accounts → Edit),
   because `password123` is written in the public code.

Free plans are used everywhere. Nothing is paid.

## 3. Dashboards, transactions and diagrams

| Dashboard | Who | Shows |
|---|---|---|
| Admin Dashboard | Admin (Manager and Sales see it without the account and transaction parts) | KPIs, spend vs revenue, overdue invoices, accounts by role, latest transactions |
| Developer Dashboard | Developer, Admin | MySQL version and response time, rows per table, triggers, views, API routes, latest rollbacks |
| Customer pages (Overview, Campaigns, Leads, Billing, Tasks) | Customer | only their own company. They add and edit campaigns and leads, record ad spend and sales, add and finish tasks, pay (demo) and print invoices |

**Project tour** (`demo.html`, linked from the home page) explains the project to a teacher without signing in: three actions
step by step through frontend, backend and database, all diagrams, what every table and file does, and a five-step live demo.

The **Source code** buttons and every file name in the tour open the code inside the app, with search and line numbers.
The viewer reads `frontend/assets/code.json`. After changing code, run `python frontend/make_code.py` before publishing,
otherwise the viewer shows the older version.

The sun/moon button at the top of every page switches between light and dark. The choice is remembered. The wind button beside it turns animations on or off; at first it follows the setting of the device.

**Many users at the same time:** lists refresh every 10 seconds, rows are locked while they change, and an edit is refused
if someone else saved the same record in the meantime. Use different browsers or devices for different users, because all
tabs of one browser share one sign-in.

**Transaction Monitor** (Developer and Admin) is a separate full screen that opens in its own tab. It shows what each
database transaction did:

1. Press **COMMIT**, **ROLLBACK**, **SAVEPOINT** or **Error**. A real transaction runs and plays step by step.
2. The numbered boxes are the steps: BEGIN, LOCK, INSERT, TRIGGER, then COMMIT or ROLLBACK. Undone steps are crossed out.
3. "Where it happened" colours the tables: green = changed, blue = only read or locked, red = undone or failed.
4. "Rows before → after" proves that a ROLLBACK leaves the tables as they were.
5. "SQL that ran" lists the statements.

It is not only for the demo buttons: every add, edit, delete, payment and sign-up in the app is a logged transaction.
To show this, pay an invoice as the customer in one browser while the monitor is open in another; it appears within 4 seconds.

How it works: `backend/utils/transaction.py` runs the statements between `START TRANSACTION` and `COMMIT`. On any error it runs
`ROLLBACK`. The log (`transaction_log`, `transaction_step`) is written afterwards in a transaction of its own, otherwise
the ROLLBACK would erase the record of the failure too.

**ERD & DFD** page: ER diagram in Chen and in Crow's Foot notation, and data flow diagrams of level 0, 1 and 2. The image files are in `database/` and `database/diagrams/`.

## 4. What is in the code

```
adledger/
├── frontend/     HTML, CSS and JavaScript user interface
├── backend/      Python Flask REST API
├── database/     MySQL scripts, ER diagram, DFDs, normalization, outputs
└── PROJECT_GUIDE.md   this file
```

### Frontend (Usman)

- `index.html` is the public website, `demo.html` the project tour, `signin.html` and `signup.html` the account pages, which ask one question at a time (`assets/js/auth-steps.js`).
  `pages/` holds the screens: the dashboards, the customer pages, My account, the printable invoice, Transaction Monitor, ERD & DFD, Attribution Reports, Clients, Campaigns, Ad Spend,
  Deliverables, Leads, Follow-ups, Sales, Invoices, Payments and User Accounts.
- `assets/js/api.js` is the only file that talks to the backend. `assets/js/ui.js` builds every list/add/edit/delete page
  from a small config in `assets/js/pages/*.js`.
- Dashboard: 8 KPI cards, ad spend vs revenue chart, leads by status and top campaigns.
  Reports: campaign performance, client summary, outstanding invoices, each with **Export CSV**.
- Buttons are shown according to the user's role. Every page shows a loading state, and a clear error with **Try again** if something fails.
- `assets/js/theme.js` switches between the light and the dark theme; the colours are variables at the top of `style.css`.
- Demo mode: if the server or database cannot be reached at login, the app runs on sample data (`assets/js/mock-data.js`, rules in `mock-api.js`)
  that follows the same rules as the database (for example overpayment is refused and invoice status updates itself).
  Logout leaves demo mode.

### Database (Rayyan)

Run in this order: `01_schema.sql`, `02_triggers.sql`, `03_views.sql`, `04_seed.sql`, `07_indexes.sql`.
`05_queries.sql` and `06_transactions.sql` are demos that can be run any time after that.

| File | Contents |
|---|---|
| `01_schema.sql` | 14 tables with PK, FK, NOT NULL, UNIQUE, CHECK and DEFAULT constraints |
| `02_triggers.sql` | 1 stored procedure and 15 triggers: invoice status (Unpaid / Partial / Paid / Overdue), overpayment block, invoice total check, lead status history, a lead is Converted only while it has a sale, no sale for a Lost lead |
| `03_views.sql` | 7 views and 1 procedure: campaign performance (cost per lead, cost per customer, conversion rate, ROAS), invoice balance, outstanding invoices, client summary, leads by status, dashboard summary, transaction monitor |
| `04_seed.sql` | sample data: 7 users, 4 clients, 5 campaigns, 11 leads, 5 sales, 4 invoices and more |
| `05_queries.sql` | 10 report queries: multi-table JOINs, LEFT JOIN, GROUP BY / HAVING, subqueries, correlated subquery, NOT EXISTS, CTE, window functions |
| `06_transactions.sql` | COMMIT, ROLLBACK, SAVEPOINT, and a procedure that rolls back by itself on an error |
| `07_indexes.sql` | 9 indexes on date and status columns |
| `08_update_existing.sql` | Adds the settings table and team roles to a database made earlier, keeps all records |
| `explain_results.md` | EXPLAIN before and after the indexes, on 20,000-row test tables |
| `erd.png` / `erd.svg` | ER diagram, Crow's Foot notation |
| `erd-chen.png` / `erd-chen.svg` | ER diagram, Chen notation |
| `diagrams/` | data flow diagrams, levels 0, 1 and 2 |
| `normalization.md` | unnormalized data → 1NF → 2NF → 3NF |
| `output/` | real output of the views, triggers, queries and transactions |

The work distribution file numbers the seed 02 and the triggers 04. Here the triggers run first so that they check
the sample data and set the invoice statuses.

### Backend (Ashar)

A working Flask backend is already in `backend/` and is the version deployed on Vercel. It can be used as it is or as a
starting point. Whatever is built must keep this API, because the frontend depends on it:

| Method and path | What it does |
|---|---|
| `POST /api/auth/login` | body `{"email", "password"}` → `{"user": {user_id, full_name, email, role, client_id}}` and a session cookie |
| `POST /api/auth/signup` | body `{"role", "full_name", "company_name", "email", "password"}`. Customer: creates a company and its account, logs it in, 201 with `{"user": …}`. Admin or Developer: 201 with `{"pending": true}` |
| `POST /api/auth/logout`, `GET /api/auth/me` | log out, current user |
| `PUT /api/auth/me` | change own name and password |
| `GET /api/<resource>` | list rows |
| `GET /api/<resource>/<id>` | one row |
| `POST /api/<resource>` | add a row, answers 201 with the new row |
| `PUT /api/<resource>/<id>` | edit a row. With `_before` (the row as it was read), answers 409 if someone changed it since |
| `DELETE /api/<resource>/<id>` | delete (Admin and Manager only) |
| `GET /api/customer/dashboard`, `POST /api/customer/payments` | Customer only, limited to their own company |
| `POST /api/customer/<kind>` | Customer adds `campaigns`, `leads`, `ad_spend`, `sales` or `deliverables` |
| `PUT /api/customer/<kind>/<id>` | Customer edits `campaigns` or `leads` |
| `POST /api/customer/deliverables/<id>/done`, `PUT /api/customer/company` | finish a task, edit company contact details |
| `GET /api/transactions` | Developer, Admin: totals and the newest 40 transactions with their steps |
| `POST /api/transactions/demo/<kind>` | Developer, Admin: runs `commit`, `rollback`, `savepoint` or `error` |
| `GET /api/dev/overview` | Developer, Admin: server, tables, triggers, views, routes |
| `GET /api/reports/dashboard` | `vw_dashboard_summary` + `top_campaigns` + `leads_by_status` + `overdue_invoices` (Admin also gets accounts and transactions) |
| `GET /api/reports/campaign-performance`, `/client-summary`, `/outstanding-invoices` | the views of the same name |

`<resource>` is one of `users, clients, campaigns, ad_spend, leads, followups, sales, invoices, payments, deliverables`.

Rules the frontend expects:

- JSON keys are exactly the database column names (for example `campaign_name`, `total_amount`).
- Dates are sent as `YYYY-MM-DD`, money as numbers.
- Errors are `{"error": "message"}` with status 400 (bad data), 401 (not logged in), 403 (not allowed), 404 (not found) or 409 (changed by someone else).
- `<resource>` and `reports` routes are for staff (Admin, Manager, Sales). The five team roles use only the tables of their task.
- `GET /api/settings` is public; `PUT /api/settings/<area>` is for the Developer (Website Editor).
- Only Admin may change users; only Admin and Manager may delete. A user's password is stored only as a hash.
- `invoice.status` is never written by the API; the triggers set it, and an unpaid invoice is read as `Overdue` once its due date passes.
- Every change runs inside one transaction and is logged. A payment is saved inside one transaction (`START TRANSACTION`, lock the invoice with `FOR UPDATE`, insert, `COMMIT`, or `ROLLBACK` on error).

## 5. Run it on your own computer

**On the project computer:** double-click `start-adledger.bat`. It starts MySQL and the backend and opens the website with the
real database. The steps below are for any other computer.

1. Install MySQL 8 and Python 3.
2. Load the database: run the scripts in the order given above (MySQL Workbench, or `mysql -u root -p < file.sql`).
3. Backend:
   ```
   cd backend
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   copy .env.example .env
   ```
   Put your MySQL user and password in `.env`, then run `python app.py`.
4. Open **http://localhost:5000** and log in with one of the accounts above.

To look at the frontend alone without MySQL or Python, serve the `frontend` folder (for example `python -m http.server 5500`
inside it) and open http://localhost:5500. The login switches to demo mode by itself.

## 6. Security

| Protection | Where |
|---|---|
| Passwords are stored only as salted hashes (PBKDF2); demo mode keeps only a SHA-256 hash in the browser | `routes/auth.py`, `routes/crud.py`, `assets/js/mock-api.js` |
| Passwords need at least 8 characters | sign-up, User Accounts |
| A new Admin or Developer account cannot sign in until an Admin approves it; a customer cannot join an existing company | `routes/auth.py` |
| A customer sees only their own company; the company comes from the account in the database, never from the browser | `routes/customer.py` |
| The transaction log stores SQL without its values, so no password hash or personal value is in the SQL text | `utils/transaction.py` |
| At most 10 failed sign-ins per account in 15 minutes, and 40 sign-ups per hour from one address | `utils/rate_limit.py` |
| Login cookie is HttpOnly, SameSite=Lax, and HTTPS-only on Vercel | `config.py` |
| Session key is never a known value (random if neither SECRET_KEY nor a database password is set) | `config.py` |
| Role checks on the server: only Admin manages users, only Admin/Manager delete, nobody deletes their own account or changes their own role | `routes/crud.py` |
| All SQL uses parameters, and only whitelisted tables and columns can be written | `routes/crud.py`, `resources.py` |
| Everything shown on a page is HTML-escaped; a Content-Security-Policy only allows the site's own scripts | `assets/js/ui.js`, `app.py`, `frontend/vercel.json` |
| Sessions end after 8 hours, and a password change signs out every other session | `utils/auth.py`, `config.py` |
| Sign-in attempts are limited per account and per address; the API allows 600 requests a minute; requests over 64 KB are refused | `utils/rate_limit.py`, `app.py`, `config.py` |
| A wrong password and an unknown email give the same answer in the same time | `routes/auth.py` |
| Changes started by another website are refused, and private data is never cached | `app.py` |
| Pages cannot be shown inside another site (clickjacking) | `X-Frame-Options: DENY` |
| The tables are loaded from your own computer; the website has no setup route | `database/load_remote.py` |
| The connection to the online database uses TLS unless the link says `?ssl=false` | `config.py`, `db.py` |

Still to do for a real (non-demo) deployment:

- Set `SECRET_KEY` in Vercel to a long random value.
- If the database host gives a CA certificate (it is not secret), put it in the `DB_SSL_CA` variable so
  the backend also checks that it is talking to the real database server.
- Change the sample passwords, as described in section 2.

## 7. Notes

- The sample logins are in the public repository, so anyone with the link can log in. That is fine for a demo; do not put real data in it.
- Both Vercel projects redeploy by themselves on every push to `main`.
