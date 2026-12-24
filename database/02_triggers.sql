-- =====================================================================
-- AdLedger – 02_triggers.sql
-- Business rules that the database enforces automatically.
-- Run after 01_schema.sql (and before 04_seed.sql so seed data is checked).
-- =====================================================================
USE adledger_db;

DROP PROCEDURE IF EXISTS sp_refresh_invoice_status;
DROP TRIGGER IF EXISTS trg_payment_before_insert;
DROP TRIGGER IF EXISTS trg_payment_before_update;
DROP TRIGGER IF EXISTS trg_payment_after_insert;
DROP TRIGGER IF EXISTS trg_payment_after_update;
DROP TRIGGER IF EXISTS trg_payment_after_delete;
DROP TRIGGER IF EXISTS trg_invoice_before_insert;
DROP TRIGGER IF EXISTS trg_invoice_before_update;
DROP TRIGGER IF EXISTS trg_lead_status_log;
DROP TRIGGER IF EXISTS trg_sale_converts_lead;
DROP TRIGGER IF EXISTS trg_sale_lead_check;
DROP TRIGGER IF EXISTS trg_sale_before_update;
DROP TRIGGER IF EXISTS trg_sale_after_update;
DROP TRIGGER IF EXISTS trg_sale_after_delete;
DROP TRIGGER IF EXISTS trg_lead_before_insert;
DROP TRIGGER IF EXISTS trg_lead_before_update;

DELIMITER $$

-- ---------------------------------------------------------------------
-- Recalculates an invoice's status from the payments made against it:
--   paid >= total  -> Paid
--   paid >  0      -> Partial
--   past due date  -> Overdue
--   otherwise      -> Unpaid
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_refresh_invoice_status(IN p_invoice_id INT)
BEGIN
    -- trg_invoice_before_update works out the new status.
    UPDATE invoice SET status = status WHERE invoice_id = p_invoice_id;
END$$

-- Reject a payment that would take the invoice above its total.
CREATE TRIGGER trg_payment_before_insert
BEFORE INSERT ON payment
FOR EACH ROW
BEGIN
    DECLARE v_paid  DECIMAL(12, 2);
    DECLARE v_total DECIMAL(12, 2);

    SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM payment WHERE invoice_id = NEW.invoice_id;
    SELECT total_amount INTO v_total FROM invoice WHERE invoice_id = NEW.invoice_id;

    IF v_paid + NEW.amount > v_total THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Payment exceeds the remaining invoice balance';
    END IF;
END$$

-- Same check when an existing payment is edited or moved to another invoice.
CREATE TRIGGER trg_payment_before_update
BEFORE UPDATE ON payment
FOR EACH ROW
BEGIN
    DECLARE v_paid  DECIMAL(12, 2);
    DECLARE v_total DECIMAL(12, 2);

    SELECT COALESCE(SUM(amount), 0) INTO v_paid
      FROM payment WHERE invoice_id = NEW.invoice_id AND payment_id <> OLD.payment_id;
    SELECT total_amount INTO v_total FROM invoice WHERE invoice_id = NEW.invoice_id;

    IF v_paid + NEW.amount > v_total THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Payment exceeds the remaining invoice balance';
    END IF;
END$$

-- Invoice becomes Paid / Partial automatically when payments change.
CREATE TRIGGER trg_payment_after_insert
AFTER INSERT ON payment
FOR EACH ROW
BEGIN
    CALL sp_refresh_invoice_status(NEW.invoice_id);
END$$

CREATE TRIGGER trg_payment_after_update
AFTER UPDATE ON payment
FOR EACH ROW
BEGIN
    CALL sp_refresh_invoice_status(NEW.invoice_id);
    IF OLD.invoice_id <> NEW.invoice_id THEN
        CALL sp_refresh_invoice_status(OLD.invoice_id);
    END IF;
END$$

CREATE TRIGGER trg_payment_after_delete
AFTER DELETE ON payment
FOR EACH ROW
BEGIN
    CALL sp_refresh_invoice_status(OLD.invoice_id);
END$$

-- The status of an invoice is always derived, never typed in: a new invoice
-- has no payments yet, so it is Unpaid or (if already past due) Overdue.
CREATE TRIGGER trg_invoice_before_insert
BEFORE INSERT ON invoice
FOR EACH ROW
BEGIN
    SET NEW.status = IF(NEW.due_date < CURDATE(), 'Overdue', 'Unpaid');
END$$

-- Editing the total or due date recalculates the status. The total cannot
-- be reduced below what the client has already paid.
CREATE TRIGGER trg_invoice_before_update
BEFORE UPDATE ON invoice
FOR EACH ROW
BEGIN
    DECLARE v_paid DECIMAL(12, 2);
    SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM payment WHERE invoice_id = NEW.invoice_id;

    IF v_paid > NEW.total_amount THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Invoice total cannot be less than the amount already paid';
    END IF;

    SET NEW.status = CASE
                         WHEN v_paid >= NEW.total_amount THEN 'Paid'
                         WHEN v_paid > 0                 THEN 'Partial'
                         WHEN NEW.due_date < CURDATE()   THEN 'Overdue'
                         ELSE 'Unpaid'
                     END;
END$$

-- Every change of a lead's status is written to lead_status_log.
CREATE TRIGGER trg_lead_status_log
AFTER UPDATE ON `lead`
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status THEN
        INSERT INTO lead_status_log (lead_id, old_status, new_status)
        VALUES (NEW.lead_id, OLD.status, NEW.status);
    END IF;
END$$

-- A sale cannot be recorded for a lead that was marked Lost.
CREATE TRIGGER trg_sale_lead_check
BEFORE INSERT ON sale
FOR EACH ROW
BEGIN
    IF (SELECT status FROM `lead` WHERE lead_id = NEW.lead_id) = 'Lost' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Cannot record a sale for a lost lead';
    END IF;
END$$

-- Recording a sale marks its lead as Converted (which is then logged).
CREATE TRIGGER trg_sale_converts_lead
AFTER INSERT ON sale
FOR EACH ROW
BEGIN
    UPDATE `lead` SET status = 'Converted'
     WHERE lead_id = NEW.lead_id AND status <> 'Converted';
END$$

-- Moving a sale to another lead follows the same rules as a new sale, and the
-- lead that lost its sale goes back to Contacted.
CREATE TRIGGER trg_sale_before_update
BEFORE UPDATE ON sale
FOR EACH ROW
BEGIN
    IF NEW.lead_id <> OLD.lead_id
       AND (SELECT status FROM `lead` WHERE lead_id = NEW.lead_id) = 'Lost' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Cannot record a sale for a lost lead';
    END IF;
END$$

CREATE TRIGGER trg_sale_after_update
AFTER UPDATE ON sale
FOR EACH ROW
BEGIN
    IF NEW.lead_id <> OLD.lead_id THEN
        UPDATE `lead` SET status = 'Converted'
         WHERE lead_id = NEW.lead_id AND status <> 'Converted';
        UPDATE `lead` SET status = 'Contacted'
         WHERE lead_id = OLD.lead_id AND status = 'Converted';
    END IF;
END$$

CREATE TRIGGER trg_sale_after_delete
AFTER DELETE ON sale
FOR EACH ROW
BEGIN
    UPDATE `lead` SET status = 'Contacted'
     WHERE lead_id = OLD.lead_id AND status = 'Converted';
END$$

-- Converted always means "has a sale": nobody can type it in or take it away.
CREATE TRIGGER trg_lead_before_insert
BEFORE INSERT ON `lead`
FOR EACH ROW
BEGIN
    IF NEW.status = 'Converted' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'A lead becomes Converted only when a sale is recorded';
    END IF;
END$$

CREATE TRIGGER trg_lead_before_update
BEFORE UPDATE ON `lead`
FOR EACH ROW
BEGIN
    IF NEW.status <> OLD.status THEN
        IF NEW.status = 'Converted' AND NOT EXISTS (SELECT 1 FROM sale WHERE lead_id = NEW.lead_id) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'A lead becomes Converted only when a sale is recorded';
        END IF;
        IF OLD.status = 'Converted' AND EXISTS (SELECT 1 FROM sale WHERE lead_id = OLD.lead_id) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'This lead has a sale, so it stays Converted';
        END IF;
    END IF;
END$$

DELIMITER ;
