-- =====================================================================
-- AdLedger – 06_transactions.sql
-- Transaction demo: START TRANSACTION ... COMMIT / ROLLBACK / SAVEPOINT.
-- Every part cleans up after itself, so the sample data is unchanged.
-- (The backend does the same thing in record_payment(), utils/billing.py.)
-- =====================================================================
USE adledger_db;

-- ---------------------------------------------------------------------
-- A. COMMIT: bill a client and record the first payment as ONE unit.
--    Either both rows are saved or neither is (Atomicity).
-- ---------------------------------------------------------------------
START TRANSACTION;
    INSERT INTO invoice (client_id, issue_date, due_date, total_amount)
    VALUES (3, CURDATE(), CURDATE() + INTERVAL 15 DAY, 25000);
    SET @demo_invoice = LAST_INSERT_ID();

    INSERT INTO payment (invoice_id, payment_date, amount, payment_method)
    VALUES (@demo_invoice, CURDATE(), 10000, 'Cash');
COMMIT;

-- Expected: status = Partial (set by the trigger), balance = 15000
SELECT 'A: after COMMIT' AS step, total_amount, amount_paid, balance, status
  FROM vw_invoice_balance WHERE invoice_id = @demo_invoice;

-- ---------------------------------------------------------------------
-- B. ROLLBACK: the final payment is entered by mistake and undone.
-- ---------------------------------------------------------------------
START TRANSACTION;
    -- Lock the invoice so nobody else can pay it at the same moment (Isolation).
    SELECT invoice_id, status FROM invoice WHERE invoice_id = @demo_invoice FOR UPDATE;

    INSERT INTO payment (invoice_id, payment_date, amount, payment_method)
    VALUES (@demo_invoice, CURDATE(), 15000, 'Bank Transfer');

    -- Expected: Paid
    SELECT 'B: inside transaction' AS step, status FROM invoice WHERE invoice_id = @demo_invoice;
ROLLBACK;

-- Expected: Partial again. The payment AND the trigger's status change were undone.
SELECT 'B: after ROLLBACK' AS step, amount_paid, status
  FROM vw_invoice_balance WHERE invoice_id = @demo_invoice;

-- ---------------------------------------------------------------------
-- C. SAVEPOINT: undo only part of a transaction.
-- ---------------------------------------------------------------------
START TRANSACTION;
    INSERT INTO payment (invoice_id, payment_date, amount) VALUES (@demo_invoice, CURDATE(), 5000);
    SAVEPOINT first_payment;
    INSERT INTO payment (invoice_id, payment_date, amount) VALUES (@demo_invoice, CURDATE(), 2000);
    ROLLBACK TO SAVEPOINT first_payment;
COMMIT;

-- Expected: amount_paid = 15000 (10000 + 5000, the 2000 was undone)
SELECT 'C: after SAVEPOINT' AS step, amount_paid, balance, status
  FROM vw_invoice_balance WHERE invoice_id = @demo_invoice;

-- ---------------------------------------------------------------------
-- D. Automatic ROLLBACK on error (Consistency): a procedure that adds an
--    invoice and its payment; if any rule is broken nothing is saved.
-- ---------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_demo_invoice_with_payment;
DELIMITER $$
CREATE PROCEDURE sp_demo_invoice_with_payment(IN p_client INT, IN p_total DECIMAL(12,2), IN p_paid DECIMAL(12,2))
BEGIN
    DECLARE v_error TEXT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 v_error = MESSAGE_TEXT;
        ROLLBACK;
        SELECT 'D: rolled back' AS step, v_error AS reason;
    END;

    START TRANSACTION;
        INSERT INTO invoice (client_id, issue_date, due_date, total_amount)
        VALUES (p_client, CURDATE(), CURDATE() + INTERVAL 15 DAY, p_total);
        INSERT INTO payment (invoice_id, payment_date, amount)
        VALUES (LAST_INSERT_ID(), CURDATE(), p_paid);
    COMMIT;
    SELECT 'D: committed' AS step, NULL AS reason;
END$$
DELIMITER ;

SET @before = (SELECT COUNT(*) FROM invoice);
-- 9000 is more than the 5000 invoice, so the trigger raises an error.
CALL sp_demo_invoice_with_payment(3, 5000, 9000);
-- Expected: 0 new invoices
SELECT 'D: invoices added' AS step, COUNT(*) - @before AS new_invoices FROM invoice;

-- ---------------------------------------------------------------------
-- Clean up the demo rows (payments go with the invoice: ON DELETE CASCADE)
-- ---------------------------------------------------------------------
DROP PROCEDURE sp_demo_invoice_with_payment;
DELETE FROM invoice WHERE invoice_id = @demo_invoice;
