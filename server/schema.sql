-- Personal Finance Manager — MySQL schema
-- Create the database with: mysql -u root -p < server/schema.sql
-- Or run: npm run db:setup (uses the credentials in .env)

CREATE DATABASE IF NOT EXISTS finance_manager
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE finance_manager;

CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  type ENUM('income', 'expense') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  category VARCHAR(64) NOT NULL,
  transaction_date DATE NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_positive_amount CHECK (amount > 0),
  INDEX idx_transaction_date (transaction_date),
  INDEX idx_transaction_type (type),
  INDEX idx_transaction_category (category)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS budgets (
  category VARCHAR(64) NOT NULL PRIMARY KEY,
  amount DECIMAL(12, 2) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_nonnegative_budget CHECK (amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  name VARCHAR(64) NOT NULL PRIMARY KEY,
  type ENUM('income', 'expense') NOT NULL,
  color VARCHAR(16) NOT NULL DEFAULT '#64748b',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS recurring_rules (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  type ENUM('income', 'expense') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  category VARCHAR(64) NOT NULL,
  day TINYINT NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_recurring_day CHECK (day BETWEEN 1 AND 28),
  CONSTRAINT chk_recurring_positive CHECK (amount > 0)
) ENGINE=InnoDB;
