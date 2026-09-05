// backend/src/db.js
const { Pool: PgPool } = require('pg');
const { newDb } = require('pg-mem');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:thiru@localhost:5432/urban_furniture_db';

let internalPool = null;

// Proxy pool so all route imports (const { pool } = require('../db')) call the active pool
const pool = {
  query: (...args) => {
    if (!internalPool) throw new Error('Database pool not initialized yet');
    return internalPool.query(...args);
  },
  connect: (...args) => {
    if (!internalPool) throw new Error('Database pool not initialized yet');
    return internalPool.connect(...args);
  },
  on: (...args) => {
    if (internalPool && internalPool.on) internalPool.on(...args);
  }
};

async function createSchemaAndSeed(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      login_id VARCHAR(100) UNIQUE NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) DEFAULT 'admin',
      contact_id INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(50) DEFAULT 'customer',
      email VARCHAR(255),
      mobile VARCHAR(50),
      city VARCHAR(100),
      state VARCHAR(100),
      pincode VARCHAR(20),
      image_url TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(50) DEFAULT 'goods',
      sales_price NUMERIC(12, 2) DEFAULT 0.00,
      cost NUMERIC(12, 2) DEFAULT 0.00,
      category VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(50) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS journals (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(50) NOT NULL,
      default_account_id INT,
      default_account_name VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS analytic_accounts (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(50) DEFAULT 'expense',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      start_date VARCHAR(50) NOT NULL,
      end_date VARCHAR(50) NOT NULL,
      analytic_account_id INT NOT NULL,
      analytic_account_name VARCHAR(255),
      type VARCHAR(50) DEFAULT 'expense',
      responsible VARCHAR(255),
      committed_amount NUMERIC(12, 2) DEFAULT 0.00,
      status VARCHAR(50) DEFAULT 'draft',
      revision_of_id INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS documents (
      id SERIAL PRIMARY KEY,
      doc_type VARCHAR(50) NOT NULL,
      number VARCHAR(100) UNIQUE NOT NULL,
      contact_id INT NOT NULL,
      contact_name VARCHAR(255),
      source_document_id INT,
      source_document_number VARCHAR(100),
      doc_date VARCHAR(50) NOT NULL,
      due_date VARCHAR(50) NOT NULL,
      reference VARCHAR(255),
      status VARCHAR(50) DEFAULT 'draft',
      total NUMERIC(12, 2) DEFAULT 0.00,
      amount_paid NUMERIC(12, 2) DEFAULT 0.00,
      amount_due NUMERIC(12, 2) DEFAULT 0.00,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS document_lines (
      id SERIAL PRIMARY KEY,
      document_id INT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      product_id INT,
      product_name VARCHAR(255),
      analytic_account_id INT,
      analytic_account_name VARCHAR(255),
      qty NUMERIC(10, 2) DEFAULT 1.00,
      unit_price NUMERIC(12, 2) DEFAULT 0.00,
      line_total NUMERIC(12, 2) DEFAULT 0.00
    );

    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      document_id INT NOT NULL,
      direction VARCHAR(50) DEFAULT 'send',
      amount NUMERIC(12, 2) DEFAULT 0.00,
      pay_date VARCHAR(50) NOT NULL,
      method VARCHAR(50) DEFAULT 'bank',
      note TEXT,
      journal_entry_id INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id SERIAL PRIMARY KEY,
      journal_id INT NOT NULL,
      journal_name VARCHAR(255),
      document_id INT,
      entry_date VARCHAR(50) NOT NULL,
      reference VARCHAR(255),
      status VARCHAR(50) DEFAULT 'posted',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS journal_entry_lines (
      id SERIAL PRIMARY KEY,
      journal_entry_id INT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
      account_id INT NOT NULL,
      account_name VARCHAR(255),
      contact_id INT,
      debit NUMERIC(12, 2) DEFAULT 0.00,
      credit NUMERIC(12, 2) DEFAULT 0.00
    );
  `);

  // Ensure default accounts exist
  const coaCount = await client.query('SELECT COUNT(*) FROM accounts');
  if (parseInt(coaCount.rows[0].count, 10) === 0) {
    await client.query(`
      INSERT INTO accounts (id, name, type) VALUES
      (1, 'Sale Income A/c', 'income'),
      (2, 'Purchase Expense A/c', 'expense'),
      (3, 'Debtors A/c', 'asset'),
      (4, 'Creditors A/c', 'liability'),
      (5, 'Bank A/c', 'asset'),
      (6, 'Cash A/c', 'asset'),
      (7, 'Capital A/c', 'capital');
    `);
  }

  // Ensure default journals exist
  const journalsCount = await client.query('SELECT COUNT(*) FROM journals');
  if (parseInt(journalsCount.rows[0].count, 10) === 0) {
    await client.query(`
      INSERT INTO journals (id, name, type, default_account_id, default_account_name) VALUES
      (1, 'Sales', 'sales', 1, 'Sale Income A/c'),
      (2, 'Purchase', 'purchase', 2, 'Purchase Expense A/c'),
      (3, 'Bank', 'bank', 5, 'Bank A/c'),
      (4, 'Cash', 'cash', 6, 'Cash A/c');
    `);
  }

  // Ensure default users exist for immediate sign-in
  const usersCount = await client.query('SELECT COUNT(*) FROM users');
  if (parseInt(usersCount.rows[0].count, 10) === 0) {
    await client.query(`
      INSERT INTO users (name, login_id, email, password, role) VALUES
      ('Admin User', 'admin', 'admin@urbanfurniture.com', 'admin', 'admin'),
      ('Priya Shah', 'priya123', 'priya@ex.com', 'Str0ng!Pass', 'admin'),
      ('Accountant', 'accountant', 'accountant@urbanfurniture.com', 'accountant', 'admin'),
      ('Rahul Sharma', 'rahul@ex.com', 'rahul@ex.com', 'portal123', 'user');
    `);
  }
}

async function initDatabase() {
  // First attempt: Connect to external PostgreSQL
  try {
    const pgPool = new PgPool({
      connectionString,
      connectionTimeoutMillis: 2000
    });
    const client = await pgPool.connect();
    console.log('🐘 Connecting to external PostgreSQL...');
    await createSchemaAndSeed(client);
    client.release();
    internalPool = pgPool;
    console.log('✅ Connected to external PostgreSQL database.');
    return;
  } catch (err) {
    console.warn(`⚠️ External PostgreSQL unavailable (${err.message}). Using high-performance in-memory PostgreSQL engine.`);
  }

  // Fallback: in-memory pg-mem database
  const db = newDb();
  // Register PostgreSQL functions used by queries
  db.public.registerFunction({
    name: 'setval',
    args: [db.public.getType('text'), db.public.getType('integer')],
    returns: db.public.getType('integer'),
    implementation: (seq, val) => val,
  });

  const { Pool: MemPool } = db.adapters.createPg();
  const memPool = new MemPool();
  const client = await memPool.connect();
  await createSchemaAndSeed(client);
  client.release();
  internalPool = memPool;
  console.log('✅ In-memory PostgreSQL engine ready.');
}

module.exports = {
  pool,
  initDatabase
};
