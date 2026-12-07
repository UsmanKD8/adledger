# AdLedger: Project Guide

Campaign-to-Revenue Intelligence Platform · CSC204 Database Systems

| | |
|---|---|
| Live website | https://adledger-frontend.vercel.app |
| Code (GitHub) | https://github.com/UsmanKD8/adledger |
| Download code as ZIP | https://github.com/UsmanKD8/adledger/archive/refs/heads/main.zip |
| Team | Muhammad Usman Farooqi (frontend) · Ashar Arshad (backend) · Rayyan Asif (database) |

## 1. Logins

**Sign in:** https://adledger-frontend.vercel.app · **Create an account:** https://adledger-frontend.vercel.app/signup.html

Anyone can create an account on the sign-up page. New accounts always get the **Sales** role; an Admin can change the
role on the Agency Users page.

These sample accounts all use the password `password123` (from `database/04_seed.sql`):

| Email | Role | Can do |
|---|---|---|
| `admin@adledger.test` | Admin | everything, including managing users |
| `manager@adledger.test` | Manager | add, edit and delete everything except users |
| `sales@adledger.test` | Sales | add and edit, but cannot delete |

## 2. Live website status (7 Dec 2026)

- The website opens and every page works.
- The online database (Aiven) is switched on, but the backend on Vercel still has the wrong database password.
  Until that is fixed, the site runs in **demo mode**: a yellow "Demo mode · sample data" label is shown at the top,
  and the data is sample data saved only in that visitor's browser.
- When the right password is saved, the site uses the real database automatically. No code change is needed.

**To switch the live site to the real database (about 5 minutes):**

1. Aiven → service `adledger-db` → Overview → **Password** → click the copy icon (not the ↻ icon, which resets it).
2. Vercel → project `adledger-api` → Settings → Environment Variables → `DB_PASSWORD` → ⋯ → Edit → paste → Save
   (do this for every `DB_PASSWORD` row).
3. Vercel → `adledger-api` → Deployments → newest → ⋯ → **Redeploy**.
4. Load the tables once. The setup route is switched off by default. In Vercel add an environment variable
   `SETUP_TOKEN` with any long random text, redeploy, then run
   `curl -X POST -H "X-Setup-Token: <the same text>" https://adledger-api.vercel.app/api/setup`
   It answers `"ok": true` and lists the scripts it ran.
5. Delete `SETUP_TOKEN` in Vercel again and redeploy, so the route is switched off.
6. Sign in as `admin@adledger.test` and give the three sample accounts new passwords (Agency Users → Edit),
   because `password123` is written in the public code.

> **Important:** Aiven will retire its free MySQL plan on **21 December 2026**. After that date the online database
> stops working, and the live site goes back to demo mode. If the project is needed after that date, move the
> database to another free MySQL host and change `DB_HOST`, `DB_PORT`, `DB_USER` and `DB_PASSWORD` in Vercel.

Free plans are used everywhere. Nothing is paid.

## 3. What is in the code

```
adledger/
├── frontend/     HTML, CSS and JavaScript user interface (12 pages)
├── backend/      Python Flask REST API
├── database/     MySQL scripts, ER diagram, normalization, outputs
└── PROJECT_GUIDE.md   this file
```

### Frontend (Usman)

- `index.html` is the sign-in page and `signup.html` the create-account page; `pages/` holds the 12 screens: Dashboard, Attribution Reports, Clients, Campaigns, Ad Spend,
  Deliverables, Leads, Follow-ups, Sales, Invoices, Payments and Agency Users.
- `assets/js/api.js` is the only file that talks to the backend. `assets/js/ui.js` builds every list/add/edit/delete page
  from a small config in `assets/js/pages/*.js`.
- Dashboard: 8 KPI cards, ad spend vs revenue chart, leads by status and top campaigns.
  Reports: campaign performance, client summary, outstanding invoices, each with **Export CSV**.
- Buttons are shown according to the user's role. Every page shows a loading state, and a clear error with **Try again** if something fails.
- Demo mode: if the server or database cannot be reached at login, the app runs on sample data (`assets/js/mock-data.js`)
  that follows the same rules as the database (for example overpayment is refused and invoice status updates itself).
  Logout leaves demo mode.

### Database (Rayyan)

Run in this order: `01_schema.sql`, `02_triggers.sql`, `03_views.sql`, `04_seed.sql`, `07_indexes.sql`.
`05_queries.sql` and `06_transactions.sql` are demos that can be run any time after that.

| File | Contents |
|---|---|
| `01_schema.sql` | 11 tables with PK, FK, NOT NULL, UNIQUE, CHECK and DEFAULT constraints |
| `02_triggers.sql` | 1 stored procedure and 10 triggers: invoice status (Unpaid / Partial / Paid / Overdue), overpayment block, invoice total check, lead status history, sale → lead Converted, no sale for a Lost lead |
| `03_views.sql` | 6 views: campaign performance (cost per lead, cost per customer, conversion rate, ROAS), invoice balance, outstanding invoices, client summary, leads by status, dashboard summary |
| `04_seed.sql` | sample data: 3 users, 4 clients, 5 campaigns, 11 leads, 5 sales, 4 invoices and more |
| `05_queries.sql` | 10 report queries: multi-table JOINs, LEFT JOIN, GROUP BY / HAVING, subqueries, correlated subquery, NOT EXISTS, CTE, window functions |
| `06_transactions.sql` | COMMIT, ROLLBACK, SAVEPOINT, and a procedure that rolls back by itself on an error |
| `07_indexes.sql` | 8 indexes on date and status columns |
| `explain_results.md` | EXPLAIN before and after the indexes, on 20,000-row test tables |
| `erd.png` / `erd.svg` | ER diagram with cardinality |
| `normalization.md` | unnormalized data → 1NF → 2NF → 3NF |
| `output/` | real output of the views, triggers, queries and transactions |

The work distribution file numbers the seed 02 and the triggers 04. Here the triggers run first so that they check
the sample data and set the invoice statuses.

### Backend (Ashar)

A working Flask backend is already in `backend/` and is the version deployed on Vercel. It can be used as it is or as a
starting point. Whatever is built must keep this API, because the frontend depends on it:

| Method and path | What it does |
|---|---|
| `POST /api/auth/login` | body `{"email", "password"}` → `{"user": {user_id, full_name, email, role}}` and a session cookie |
| `POST /api/auth/signup` | body `{"full_name", "email", "password"}` → creates a Sales account, logs it in, answers 201 with `{"user": …}` |
| `POST /api/auth/logout`, `GET /api/auth/me` | log out, current user |
| `GET /api/<resource>` | list rows |
| `GET /api/<resource>/<id>` | one row |
| `POST /api/<resource>` | add a row, answers 201 with the new row |
| `PUT /api/<resource>/<id>` | edit a row |
| `DELETE /api/<resource>/<id>` | delete (Admin and Manager only) |
| `GET /api/reports/dashboard` | `vw_dashboard_summary` + `top_campaigns` + `leads_by_status` |
| `GET /api/reports/campaign-performance`, `/client-summary`, `/outstanding-invoices` | the views of the same name |

`<resource>` is one of `users, clients, campaigns, ad_spend, leads, followups, sales, invoices, payments, deliverables`.

Rules the frontend expects:

- JSON keys are exactly the database column names (for example `campaign_name`, `total_amount`).
- Dates are sent as `YYYY-MM-DD`, money as numbers.
- Errors are `{"error": "message"}` with status 400 (bad data), 401 (not logged in), 403 (not allowed) or 404 (not found).
- Only Admin may change users; only Admin and Manager may delete. A user's password is stored only as a hash.
- `invoice.status` is never written by the API; the triggers set it.
- A payment is saved inside one transaction (`START TRANSACTION`, lock the invoice with `FOR UPDATE`, insert, `COMMIT`, or `ROLLBACK` on error).

## 4. Run it on your own computer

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

## 5. Security

| Protection | Where |
|---|---|
| Passwords are stored only as salted hashes (PBKDF2); demo mode keeps only a SHA-256 hash in the browser | `routes/auth.py`, `routes/crud.py`, `assets/js/api.js` |
| Passwords need at least 8 characters | sign-up, Agency Users |
| Sign-up always gives the Sales role; a role sent by the browser is ignored | `routes/auth.py` |
| At most 10 failed sign-ins per 15 minutes and 5 sign-ups per hour from one address | `utils/rate_limit.py` |
| Login cookie is HttpOnly, SameSite=Lax, and HTTPS-only on Vercel | `config.py` |
| Session key is never a known value (random if neither SECRET_KEY nor DB_PASSWORD is set) | `config.py` |
| Role checks on the server: only Admin manages users, only Admin/Manager delete, nobody deletes their own account | `routes/crud.py` |
| All SQL uses parameters, and only whitelisted tables and columns can be written | `routes/crud.py`, `resources.py` |
| Everything shown on a page is HTML-escaped; a Content-Security-Policy only allows the site's own scripts | `assets/js/ui.js`, `app.py`, `frontend/vercel.json` |
| Pages cannot be shown inside another site (clickjacking) | `X-Frame-Options: DENY` |
| One-time database setup is switched off unless SETUP_TOKEN is set, and then needs that token | `routes/setup.py` |
| Database connection uses TLS | `db.py` (`DB_SSL=true`) |

Still to do for a real (non-demo) deployment:

- Set `SECRET_KEY` in Vercel to a long random value.
- Put Aiven's CA certificate (Aiven → Overview → CA certificate → Show; it is not secret) in the `DB_SSL_CA` variable so
  the backend also checks that it is talking to the real database server.
- Change the sample passwords, as described in section 2.

## 6. Notes

- The sample logins are in the public repository, so anyone with the link can log in. That is fine for a demo; do not put real data in it.
- Both Vercel projects redeploy by themselves on every push to `main`.
