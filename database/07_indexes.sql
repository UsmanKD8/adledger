-- =====================================================================
-- AdLedger – 07_indexes.sql
-- Indexes on date columns and report filters.
--
-- InnoDB already created an index for every PRIMARY KEY, UNIQUE and
-- FOREIGN KEY column (e.g. fk_lead_campaign on lead.campaign_id), so
-- those are not repeated here. Check them with:  SHOW INDEX FROM `lead`;
-- Before / after EXPLAIN results are in explain_results.md.
-- =====================================================================
USE adledger_db;

-- Monthly / date range reports
CREATE INDEX idx_spend_date      ON ad_spend (spend_date);
CREATE INDEX idx_lead_date       ON `lead` (lead_date);
CREATE INDEX idx_sale_date       ON sale (sale_date);
CREATE INDEX idx_payment_date    ON payment (payment_date);
CREATE INDEX idx_followup_date   ON lead_followup (followup_date);

-- Filter by status and then by due date: overdue invoices, open tasks
CREATE INDEX idx_invoice_status_due     ON invoice (status, due_date);
CREATE INDEX idx_deliverable_status_due ON deliverable (status, due_date);

-- Lead pipeline counts (vw_leads_by_status) are read from the index alone
CREATE INDEX idx_lead_status ON `lead` (status);

-- Transaction monitor: newest transactions first
CREATE INDEX idx_txn_started ON transaction_log (started_at);
