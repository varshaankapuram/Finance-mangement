-- Personal Finance Manager — MySQL schema
-- Create the database with: mysql -u root -p < server/schema.sql
-- Or run: npm run db:setup (uses the credentials in .env)

CREATE DATABASE IF NOT EXISTS finance_manager
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE finance_manager;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  type ENUM('income', 'expense') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  category VARCHAR(64) NOT NULL,
  transaction_date DATE NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_positive_amount CHECK (amount > 0),
  INDEX idx_transaction_user_date (user_id, transaction_date),
  INDEX idx_transaction_user_type (user_id, type),
  INDEX idx_transaction_user_category (user_id, category),
  CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS budgets (
  user_id VARCHAR(36) NOT NULL,
  category VARCHAR(64) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, category),
  CONSTRAINT chk_nonnegative_budget CHECK (amount >= 0),
  CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(64) NOT NULL,
  type ENUM('income', 'expense') NOT NULL,
  color VARCHAR(16) NOT NULL DEFAULT '#64748b',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, name),
  CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS recurring_rules (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  type ENUM('income', 'expense') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  category VARCHAR(64) NOT NULL,
  day TINYINT NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_recurring_day CHECK (day BETWEEN 1 AND 28),
  CONSTRAINT chk_recurring_positive CHECK (amount > 0),
  INDEX idx_recurring_user (user_id),
  CONSTRAINT fk_recurring_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
