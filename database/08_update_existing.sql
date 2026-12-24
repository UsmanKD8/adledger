-- =====================================================================
-- AdLedger – 08_update_existing.sql
-- For a database made before the Website Editor and the five team roles.
-- Keeps every record. Safe to run more than once.
-- (A new database gets all of this from 01_schema.sql and 04_seed.sql.)
-- =====================================================================
USE adledger_db;

ALTER TABLE agency_user MODIFY role
    ENUM('Admin', 'Manager', 'Sales', 'Developer', 'Customer',
         'Strategist', 'Content Creator', 'Ads Specialist', 'Community Manager', 'Analyst') NOT NULL DEFAULT 'Sales';

CREATE TABLE IF NOT EXISTS site_setting (
    area        ENUM('website', 'admin', 'customer', 'dev') NOT NULL,
    name        VARCHAR(40) NOT NULL,             -- main, theme, notice, label:campaigns ...
    value       VARCHAR(300) NOT NULL,
    updated_by  INT,
    updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (area, name),
    CONSTRAINT fk_setting_user FOREIGN KEY (updated_by)
        REFERENCES agency_user (user_id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE = InnoDB;

-- Sample team accounts, password = password123
INSERT INTO agency_user (full_name, email, password_hash, role)
SELECT 'Ayaan Siddiqui', 'strategist@adledger.test', 'pbkdf2:sha256:600000$34ea3908a976716b$879d92f6aa985afb5631d0044defb2bb49b17653155987b2c4ce727b7a5deb36', 'Strategist' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM agency_user WHERE email = 'strategist@adledger.test');
INSERT INTO agency_user (full_name, email, password_hash, role)
SELECT 'Mahnoor Ali', 'content@adledger.test', 'pbkdf2:sha256:600000$34ea3908a976716b$879d92f6aa985afb5631d0044defb2bb49b17653155987b2c4ce727b7a5deb36', 'Content Creator' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM agency_user WHERE email = 'content@adledger.test');
INSERT INTO agency_user (full_name, email, password_hash, role)
SELECT 'Hamza Sheikh', 'ads@adledger.test', 'pbkdf2:sha256:600000$34ea3908a976716b$879d92f6aa985afb5631d0044defb2bb49b17653155987b2c4ce727b7a5deb36', 'Ads Specialist' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM agency_user WHERE email = 'ads@adledger.test');
INSERT INTO agency_user (full_name, email, password_hash, role)
SELECT 'Zoya Ahmed', 'community@adledger.test', 'pbkdf2:sha256:600000$34ea3908a976716b$879d92f6aa985afb5631d0044defb2bb49b17653155987b2c4ce727b7a5deb36', 'Community Manager' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM agency_user WHERE email = 'community@adledger.test');
INSERT INTO agency_user (full_name, email, password_hash, role)
SELECT 'Daniyal Khan', 'analyst@adledger.test', 'pbkdf2:sha256:600000$34ea3908a976716b$879d92f6aa985afb5631d0044defb2bb49b17653155987b2c4ce727b7a5deb36', 'Analyst' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM agency_user WHERE email = 'analyst@adledger.test');
