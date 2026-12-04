# Index test with EXPLAIN (task D9)

The 11-lead sample data is too small for this test: MySQL simply reads such a small table completely.
So the same schema was filled with generated rows in a separate test database (20,000 ad_spend rows, 20,000 leads,
5,000 sales, 10,000 invoices, 9,000 payments, 15,000 follow-ups, 10,000 deliverables) on MySQL 8.4.9.
`EXPLAIN` was run before and after `07_indexes.sql`.

`type`: **ALL** = whole table is read, **range / ref** = only matching rows are read through an index, **index** = only the index is read.
`rows` is MySQL's estimate of rows examined.

| # | Query | type before | rows before | type after | index used | rows after |
|---|---|---|---|---|---|---|
| 1 | Ad spend of one week | ALL | 19,372 | range | `idx_spend_date` | 700 |
| 2 | Leads of one week | ALL | 19,491 | range | `idx_lead_date` | 203 |
| 3 | Revenue of one month | ALL | 5,000 | range | `idx_sale_date` | 232 |
| 4 | Payments received in one month | ALL | 8,888 | range | `idx_payment_date` | 420 |
| 5 | Follow-ups made on one day | ALL | 14,598 | ref | `idx_followup_date` | 29 |
| 6 | Unpaid invoices past a due date | ALL | 10,107 | range | `idx_invoice_status_due` | 210 |
| 7 | Pending tasks due before a date | ALL | 9,807 | range | `idx_deliverable_status_due` | 240 |
| 8 | Lead pipeline counts | ALL | 19,491 | index | `idx_lead_status` | 19,507 |

## The queries

```sql
-- 1. Ad spend of one week
EXPLAIN SELECT SUM(amount) FROM ad_spend WHERE spend_date BETWEEN '2025-03-01' AND '2025-03-07';
-- 2. Leads of one week
EXPLAIN SELECT lead_name, status FROM `lead` WHERE lead_date BETWEEN '2025-03-01' AND '2025-03-07';
-- 3. Revenue of one month
EXPLAIN SELECT SUM(sale_amount) FROM sale WHERE sale_date BETWEEN '2025-03-01' AND '2025-03-31';
-- 4. Payments received in one month
EXPLAIN SELECT SUM(amount) FROM payment WHERE payment_date BETWEEN '2025-03-01' AND '2025-03-31';
-- 5. Follow-ups made on one day
EXPLAIN SELECT lead_id, notes FROM lead_followup WHERE followup_date = '2025-03-01';
-- 6. Unpaid invoices past a due date
EXPLAIN SELECT invoice_id, total_amount FROM invoice WHERE status = 'Unpaid' AND due_date < '2025-06-01';
-- 7. Pending tasks due before a date
EXPLAIN SELECT title FROM deliverable WHERE status = 'Pending' AND due_date < '2025-06-01';
-- 8. Lead pipeline counts
EXPLAIN SELECT status, COUNT(*) FROM `lead` GROUP BY status;
```
