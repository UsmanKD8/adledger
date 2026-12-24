# Relational schema and normalization (task D2)

## 1. Unnormalized data

An agency usually keeps this information in one spreadsheet, one row per campaign:

| campaign | client, client_email | platform | daily spend | leads (name, phone, status) | sales | invoices and payments |
|---|---|---|---|---|---|---|
| Summer Glow Launch | Bloom Cosmetics, sara@bloom.test | Meta | 5 Jun: 40000; 20 Jun: 55000 | Ayesha Noor 0311-0000001 Converted; Maha Iqbal 0311-0000003 Converted | 45000; 38000 | 50000: paid 50000 |

Problems:

- **Update anomaly:** the client's email is repeated for every campaign, so a change must be made in many rows.
- **Insertion anomaly:** a new client cannot be saved until it has a campaign.
- **Deletion anomaly:** deleting a client's last campaign also deletes the client.
- Several values are stored in one cell, so `SUM` and `COUNT` are not possible.

## 2. First normal form (1NF)

**Rule:** every cell holds one value, there are no repeating groups, and every row has a key.

Each repeating group becomes rows of its own, carrying the key of its parent:

- CAMPAIGN_CLIENT (**campaign_id**, campaign_name, platform, objective, start_date, end_date, budget, campaign_status, client_id, company_name, contact_person, client_email, client_phone, industry, client_status)
- AD_SPEND (**campaign_id, spend_date**, platform, amount, impressions, clicks)
- LEAD_SALE (**lead_id**, campaign_id, lead_name, email, phone, source, lead_date, lead_status, sale_date, sale_amount, product_service)
- FOLLOWUP (**lead_id, user_id, followup_no**, lead_name, user_name, user_email, user_role, followup_date, method, notes, outcome)
- INVOICE_PAYMENT (**invoice_id, payment_no**, client_id, company_name, issue_date, due_date, total_amount, payment_date, amount, payment_method)
- DELIVERABLE (**deliverable_id**, campaign_id, title, due_date, status, user_id, user_name, user_email, user_role)

## 3. Second normal form (2NF)

**Rule:** 1NF, and no non-key column depends on only part of a composite key.

| Partial dependency | Fix |
|---|---|
| AD_SPEND: campaign_id → platform | `platform` is kept only in `campaign` |
| FOLLOWUP: lead_id → lead_name | `lead_name` is kept only in `lead` |
| FOLLOWUP: user_id → user_name, user_email, user_role | moved to `agency_user` |
| INVOICE_PAYMENT: invoice_id → client_id, company_name, issue_date, due_date, total_amount | split into `invoice` and `payment` |

`ad_spend`, `lead_followup` and `payment` also get a single-column key (`spend_id`, `followup_id`, `payment_id`) so the
application can address one row. In `ad_spend` the natural key is still enforced with `UNIQUE (campaign_id, spend_date)`.

## 4. Third normal form (3NF)

**Rule:** 2NF, and no non-key column depends on another non-key column.

| Transitive dependency | Fix |
|---|---|
| campaign_id → client_id → company_name, contact_person, client_email, … | moved to `client`; `campaign` keeps only the FK `client_id` |
| invoice_id → client_id → company_name | `invoice` keeps only the FK `client_id` |
| deliverable_id → user_id → user_name, user_email, user_role | `deliverable` keeps only the FK `user_id` |

The sale columns in LEAD_SALE depend on the lead but are empty for every lead that did not buy. They are moved to `sale`
to avoid NULLs; `sale.lead_id` is UNIQUE because a lead has at most one sale.

## 5. Final schema

**PK** in bold, *FK* in italics.

- client (**client_id**, company_name, contact_person, email, phone, industry, status)
- agency_user (**user_id**, *client_id*, full_name, email, password_hash, role, status, created_at); `client_id` is filled only for customer accounts
- campaign (**campaign_id**, *client_id*, campaign_name, platform, objective, start_date, end_date, budget, status)
- ad_spend (**spend_id**, *campaign_id*, spend_date, amount, impressions, clicks)
- lead (**lead_id**, *campaign_id*, lead_name, email, phone, source, lead_date, status)
- lead_followup (**followup_id**, *lead_id*, *user_id*, followup_date, method, notes, outcome)
- sale (**sale_id**, *lead_id*, sale_date, sale_amount, product_service)
- invoice (**invoice_id**, *client_id*, issue_date, due_date, total_amount, status)
- payment (**payment_id**, *invoice_id*, payment_date, amount, payment_method)
- deliverable (**deliverable_id**, *campaign_id*, *user_id*, title, due_date, status)
- lead_status_log (**log_id**, *lead_id*, old_status, new_status, changed_at), an audit table filled by a trigger
- transaction_log (**txn_id**, *user_id*, txn_name, status, started_at, duration_ms, error_message)
- transaction_step (***txn_id*, step_no**, action, table_name, detail, sql_text, result)
- site_setting (**area, name**, value, *updated_by*, updated_at)

Cardinality is shown in [erd.png](erd.png) (Crow's Foot) and [erd-chen.png](erd-chen.png) (Chen). Every relationship is one-to-many, except lead to sale, which is one to zero-or-one.

## 6. Derived values

Cost per lead, ROAS, conversion rate, amount paid and balance can all be calculated from other rows, so they are **not stored**.
The views in `03_views.sql` calculate them when they are needed.

The `role` of an account is not fully independent of `client_id` either: only a Customer has a client. A CHECK constraint
(`chk_user_customer`) keeps the two in step.

There are two deliberate exceptions, both kept correct by triggers (`02_triggers.sql`) instead of by the application:

- `invoice.status` can be derived from the payments and the due date. It is stored so invoices can be filtered quickly by status.
  The triggers run when an invoice or payment changes, not when a due date passes. So `vw_invoice_balance` and the API show an
  unpaid invoice as `Overdue` from today's date, even while the stored value is still `Unpaid`.
- `lead.status` is `Converted` exactly while the lead has a sale (triggers on `sale` and `lead`), but it also holds stages that cannot be derived (New, Contacted, Lost).
