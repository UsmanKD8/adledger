# AdLedger – Campaign-to-Revenue Intelligence Platform

CSC204 Database Systems project. MySQL + Python Flask + HTML/CSS/JS.

**Live:** https://adledger-frontend.vercel.app (project tour: `/demo.html`) · **Full guide:** [PROJECT_GUIDE.md](PROJECT_GUIDE.md)

```
DB PROJECT FOLDER/
├── database/     MySQL scripts, ER diagram, normalization
├── backend/      Flask REST API (also serves the frontend)
├── frontend/     HTML / CSS / JavaScript UI
└── AdLedger_Work_Distribution.docx
```

## Quick start (this computer)

Everything is already installed and the database is loaded.

Double-click `start-adledger.bat`. It starts MySQL and the backend and opens **http://localhost:5000**.
Sign in with `admin@adledger.test` / `password123`. (`start-mysql.bat` and `start-backend.bat` start the two parts separately.)

Local setup details: MySQL 8.4 is in `C:\Program Files\MySQL\MySQL Server 8.4`, data in
`%USERPROFILE%\AdLedgerMySQL`. `root` has no password and only accepts local connections;
the backend uses its own user `adledger_app` (password in `backend/.env`, not committed).

## 1. Database (MySQL 8)

Run 01, 02, 03, 04 and 07 in order to build the database. 05 and 06 are demos that can be run any time after that.
Triggers are loaded before the sample data so that they check it and set the invoice statuses (the work distribution
file lists the seed as 02 and the triggers as 04).

| File | What it does |
|---|---|
| `01_schema.sql` | Creates `adledger_db`, 14 tables, PK/FK, NOT NULL, UNIQUE, CHECK, DEFAULT |
| `02_triggers.sql` | Invoice auto-status (Paid / Partial / Overdue), overpayment block, lead status log, sale → lead Converted |
| `03_views.sql` | `vw_campaign_performance`, `vw_dashboard_summary`, `vw_invoice_balance`, `vw_outstanding_invoices`, `vw_client_summary`, `vw_leads_by_status`, `vw_transaction_monitor` |
| `04_seed.sql` | Sample data (same as the frontend demo data) |
| `05_queries.sql` | 10 report queries: JOINs, subqueries, GROUP BY / HAVING, CTE, window functions |
| `06_transactions.sql` | COMMIT, ROLLBACK, SAVEPOINT and automatic rollback on error |
| `07_indexes.sql` | Indexes on date and status columns; EXPLAIN results in `explain_results.md` |
| `08_update_existing.sql` | Only for a database made earlier: adds the settings table and team roles, keeps all records |
| `erd.png` / `erd.svg` | ER diagram, Crow's Foot notation |
| `erd-chen.png` / `erd-chen.svg` | ER diagram, Chen notation |
| `diagrams/` | Data flow diagrams, levels 0, 1 and 2 (`make_dfd.py` draws them) |
| `normalization.md` | 1NF → 2NF → 3NF |

From a terminal (or open each file in MySQL Workbench and run it):

```bash
cd database
mysql -u root -p < 01_schema.sql
mysql -u root -p < 02_triggers.sql
mysql -u root -p < 03_views.sql
mysql -u root -p < 04_seed.sql
mysql -u root -p < 07_indexes.sql
```

Seeded test logins (all use password `password123`):
`admin@adledger.test` (Admin), `manager@adledger.test` (Manager), `sales@adledger.test` (Sales),
`strategist@`, `content@`, `ads@`, `community@`, `analyst@` (all `adledger.test`: the five team roles),
`dev@adledger.test` (Developer), and one customer per company: `customer@adledger.test` (Bloom Cosmetics),
`gym@adledger.test` (UrbanFit Gym), `store@adledger.test` (TechNest Store).

## 2. Backend (Flask)

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env      # then put your MySQL user/password in .env
python app.py
```

API runs at `http://localhost:5000/api`, and the full app opens at **http://localhost:5000**.

| Endpoint | Methods |
|---|---|
| `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` | POST, POST, GET and PUT |
| `/api/<resource>` | GET, POST |
| `/api/<resource>/<id>` | GET, PUT, DELETE |
| `/api/auth/signup` | POST |
| `/api/customer/dashboard`, `/api/customer/payments` | GET, POST (Customer) |
| `/api/customer/<kind>`, `/api/customer/<kind>/<id>`, `/api/customer/deliverables/<id>/done`, `/api/customer/company` | POST, PUT, POST, PUT (Customer) |
| `/api/transactions`, `/api/transactions/demo/<kind>`, `/api/dev/overview` | GET, POST, GET (Developer, Admin) |
| `/api/reports/dashboard`, `/campaign-performance`, `/outstanding-invoices`, `/client-summary` | GET |

`<resource>` = `users, clients, campaigns, ad_spend, leads, followups, sales, invoices, payments, deliverables`.

Rules: every route needs login; staff routes are closed to Customer and Developer accounts; only Admin can manage users;
only Admin/Manager can delete. Every change runs as a transaction (`backend/utils/transaction.py`) and its steps are logged
for the Transaction Monitor page.

## 3. Frontend

`frontend/assets/js/config.js`:

- `USE_MOCK: true` – runs on built-in sample data, no backend needed (open `frontend/index.html`).
- `USE_MOCK: false` – uses the Flask API. Open **http://localhost:5000** (always `localhost`, not `127.0.0.1`, so the login cookie works).

The app shows its own source code from `frontend/assets/code.json`. Run `python frontend/make_code.py` after changing code.

## 4. Deployment (free plans)

| Part | Where |
|---|---|
| Frontend | Vercel project `adledger-frontend`, root folder `frontend` – https://adledger-frontend.vercel.app |
| Backend | Vercel project `adledger-api`, root folder `backend` |
| Database | Filess.io, free MySQL plan (setup steps in [PROJECT_GUIDE.md](PROJECT_GUIDE.md), section 2) |

Both Vercel projects redeploy on every push to `main`. The frontend forwards `/api/*` to the backend (`frontend/vercel.json`).
The backend reads one variable, `DATABASE_URL` (`mysql://user:password@host:port/database`). `database/load_remote.py` loads the tables.
Without a working database the site runs in demo mode.
