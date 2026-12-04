-- =====================================================================
-- AdLedger – 05_queries.sql
-- Complex queries for the report. Read-only, safe to run any time.
-- Technique used is named above each query.
-- =====================================================================
USE adledger_db;

-- Q1. Multi-table INNER JOIN (5 tables)
-- Full attribution trail: which client, campaign and platform produced each sale.
SELECT cl.company_name, c.campaign_name, c.platform, l.lead_name, l.source,
       s.sale_date, s.sale_amount,
       DATEDIFF(s.sale_date, l.lead_date) AS days_to_close,
       (SELECT COUNT(*) FROM lead_followup f WHERE f.lead_id = l.lead_id) AS followups
  FROM sale s
  JOIN `lead` l    ON l.lead_id = s.lead_id
  JOIN campaign c  ON c.campaign_id = l.campaign_id
  JOIN client cl   ON cl.client_id = c.client_id
 ORDER BY s.sale_amount DESC;

-- Q2. LEFT JOIN + GROUP BY + HAVING
-- Campaigns that have leads but have not converted any of them.
SELECT c.campaign_id, c.campaign_name, COUNT(l.lead_id) AS leads, COUNT(s.sale_id) AS sales
  FROM campaign c
  JOIN `lead` l      ON l.campaign_id = c.campaign_id
  LEFT JOIN sale s   ON s.lead_id = l.lead_id
 GROUP BY c.campaign_id, c.campaign_name
HAVING COUNT(s.sale_id) = 0;

-- Q3. GROUP BY with several aggregates
-- Click-through rate and cost per click for each platform.
SELECT c.platform,
       COUNT(DISTINCT c.campaign_id)                             AS campaigns,
       SUM(a.amount)                                             AS spend,
       SUM(a.impressions)                                        AS impressions,
       SUM(a.clicks)                                             AS clicks,
       ROUND(SUM(a.clicks) * 100 / NULLIF(SUM(a.impressions), 0), 2) AS ctr_percent,
       ROUND(SUM(a.amount) / NULLIF(SUM(a.clicks), 0), 2)        AS cost_per_click
  FROM campaign c
  JOIN ad_spend a ON a.campaign_id = c.campaign_id
 GROUP BY c.platform
 ORDER BY cost_per_click;

-- Q4. Scalar subquery in WHERE
-- Sales that are larger than the average sale.
SELECT s.sale_id, l.lead_name, s.product_service, s.sale_amount
  FROM sale s
  JOIN `lead` l ON l.lead_id = s.lead_id
 WHERE s.sale_amount > (SELECT AVG(sale_amount) FROM sale)
 ORDER BY s.sale_amount DESC;

-- Q5. Correlated subquery
-- The biggest spending day of every campaign.
SELECT c.campaign_name, a.spend_date, a.amount
  FROM ad_spend a
  JOIN campaign c ON c.campaign_id = a.campaign_id
 WHERE a.amount = (SELECT MAX(a2.amount) FROM ad_spend a2 WHERE a2.campaign_id = a.campaign_id)
 ORDER BY a.amount DESC;

-- Q6. NOT EXISTS
-- Open leads nobody has contacted yet (work list for the sales team).
SELECT l.lead_id, l.lead_name, l.phone, c.campaign_name, l.lead_date
  FROM `lead` l
  JOIN campaign c ON c.campaign_id = l.campaign_id
 WHERE l.status IN ('New', 'Contacted')
   AND NOT EXISTS (SELECT 1 FROM lead_followup f WHERE f.lead_id = l.lead_id)
 ORDER BY l.lead_date;

-- Q7. CTE + UNION ALL
-- Month by month: ad spend, revenue and the difference.
WITH monthly AS (
    SELECT DATE_FORMAT(spend_date, '%Y-%m') AS month, amount AS spend, 0 AS revenue FROM ad_spend
    UNION ALL
    SELECT DATE_FORMAT(sale_date, '%Y-%m'), 0, sale_amount FROM sale
)
SELECT month, SUM(spend) AS spend, SUM(revenue) AS revenue, SUM(revenue) - SUM(spend) AS difference
  FROM monthly
 GROUP BY month
 ORDER BY month;

-- Q8. Window functions
-- Rank campaigns by revenue and show each one's share of the total.
SELECT RANK() OVER (ORDER BY total_revenue DESC) AS revenue_rank,
       campaign_name, total_revenue,
       ROUND(total_revenue * 100 / NULLIF(SUM(total_revenue) OVER (), 0), 1) AS share_percent
  FROM vw_campaign_performance
 ORDER BY revenue_rank;

-- Q9. Derived table + conditional aggregation
-- Workload and results of each staff member (aggregated first, so no fan-out).
SELECT u.full_name, u.role,
       COALESCE(f.followups, 0)     AS followups,
       COALESCE(f.positive, 0)      AS positive_followups,
       COALESCE(d.open_tasks, 0)    AS open_deliverables
  FROM agency_user u
  LEFT JOIN (SELECT user_id, COUNT(*) AS followups, SUM(outcome = 'Positive') AS positive
               FROM lead_followup GROUP BY user_id) f ON f.user_id = u.user_id
  LEFT JOIN (SELECT user_id, SUM(status <> 'Done') AS open_tasks
               FROM deliverable GROUP BY user_id) d ON d.user_id = u.user_id
 ORDER BY followups DESC;

-- Q10. View + GROUP BY + HAVING
-- Clients who owe money, with the age of their oldest unpaid invoice.
SELECT company_name, COUNT(*) AS open_invoices, SUM(balance) AS total_owed,
       MAX(days_past_due) AS oldest_days_past_due
  FROM vw_outstanding_invoices
 GROUP BY client_id, company_name
HAVING SUM(balance) > 0
 ORDER BY total_owed DESC;
