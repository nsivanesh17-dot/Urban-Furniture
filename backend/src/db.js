// backend/src/db.js
const mongoose = require('mongoose');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/urban_furniture_db';

let transactionWarned = false;

mongoose.connection.on('error', (err) => {
  console.error('❌ MongoDB connection error:', err.message);
});

mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ MongoDB disconnected.');
});

/**
 * Ensures default Chart of Accounts, Journals, and Users exist on first startup.
 */
async function ensureDefaultData() {
  const Account = require('./models/Account');
  const Journal = require('./models/Journal');
  const User = require('./models/User');

  const accountCount = await Account.countDocuments();
  let accountMap = {};
  if (accountCount === 0) {
    const createdAccounts = await Account.insertMany([
      { name: 'Sale Income A/c', type: 'income' },
      { name: 'Purchase Expense A/c', type: 'expense' },
      { name: 'Debtors A/c', type: 'asset' },
      { name: 'Creditors A/c', type: 'liability' },
      { name: 'Bank A/c', type: 'asset' },
      { name: 'Cash A/c', type: 'asset' },
      { name: 'Capital A/c', type: 'capital' }
    ]);
    for (const acc of createdAccounts) {
      accountMap[acc.name] = acc;
    }
  } else {
    const existingAccounts = await Account.find();
    for (const acc of existingAccounts) {
      accountMap[acc.name] = acc;
    }
  }

  const journalCount = await Journal.countDocuments();
  if (journalCount === 0) {
    const salesAcc = accountMap['Sale Income A/c'];
    const purchaseAcc = accountMap['Purchase Expense A/c'];
    const bankAcc = accountMap['Bank A/c'];
    const cashAcc = accountMap['Cash A/c'];

    await Journal.insertMany([
      {
        name: 'Sales',
        type: 'sales',
        default_account_id: salesAcc ? salesAcc._id : null,
        default_account_name: salesAcc ? salesAcc.name : 'Sale Income A/c'
      },
      {
        name: 'Purchase',
        type: 'purchase',
        default_account_id: purchaseAcc ? purchaseAcc._id : null,
        default_account_name: purchaseAcc ? purchaseAcc.name : 'Purchase Expense A/c'
      },
      {
        name: 'Bank',
        type: 'bank',
        default_account_id: bankAcc ? bankAcc._id : null,
        default_account_name: bankAcc ? bankAcc.name : 'Bank A/c'
      },
      {
        name: 'Cash',
        type: 'cash',
        default_account_id: cashAcc ? cashAcc._id : null,
        default_account_name: cashAcc ? cashAcc.name : 'Cash A/c'
      }
    ]);
  }

  const userCount = await User.countDocuments();
  if (userCount === 0) {
    await User.insertMany([
      { name: 'Admin User', login_id: 'admin', email: 'admin@urbanfurniture.com', password: 'admin', role: 'admin' },
      { name: 'Priya Shah', login_id: 'priya123', email: 'priya@ex.com', password: 'Str0ng!Pass', role: 'admin' },
      { name: 'Accountant', login_id: 'accountant', email: 'accountant@urbanfurniture.com', password: 'accountant', role: 'admin' },
      { name: 'Rahul Sharma', login_id: 'rahul@ex.com', email: 'rahul@ex.com', password: 'portal123', role: 'user' }
    ]);
  }
}

/**
 * Connects to MongoDB using Mongoose and seeds required default records.
 */
async function initDatabase() {
  try {
    console.log('🍃 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI, {
      dbName: 'urban_furniture_db',
      serverSelectionTimeoutMS: 5000
    });
    console.log('✅ Connected to MongoDB (urban_furniture_db).');
    await ensureDefaultData();
  } catch (err) {
    console.error('❌ Failed to connect to MongoDB:', err.message);
    throw err;
  }
}

/**
 * Runs a callback inside a MongoDB transaction when supported (replica set / Atlas).
 * Falls back to non-transactional execution on standalone MongoDB instances.
 */
async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const isStandaloneError =
      err.code === 20 ||
      (err.message && err.message.includes('Transaction numbers are only allowed on a replica set member'));
    if (isStandaloneError) {
      if (!transactionWarned) {
        console.warn('⚠️ MongoDB standalone instance detected; executing multi-write operation without replica-set transaction.');
        transactionWarned = true;
      }
      return await work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  mongoose,
  initDatabase,
  ensureDefaultData,
  runInTransaction
};
