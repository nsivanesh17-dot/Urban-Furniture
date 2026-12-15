// backend/src/services/reportQueries.js
const mongoose = require('mongoose');
const Account = require('../models/Account');
const JournalEntryLine = require('../models/JournalEntryLine');
const DocumentLine = require('../models/DocumentLine');

async function getAccountIdMap() {
  const accounts = await Account.find({
    name: {
      $in: [
        'Sale Income A/c',
        'Purchase Expense A/c',
        'Debtors A/c',
        'Creditors A/c',
        'Bank A/c',
        'Cash A/c'
      ]
    }
  }).lean();

  const map = {};
  for (const acc of accounts) {
    map[acc.name] = acc._id;
  }
  return map;
}

async function aggregatePostedLinesByYear(yearMatchExpr) {
  return JournalEntryLine.aggregate([
    {
      $lookup: {
        from: 'journalentries',
        localField: 'journal_entry_id',
        foreignField: '_id',
        as: 'entry'
      }
    },
    { $unwind: '$entry' },
    {
      $addFields: {
        entryYear: {
          $toInt: { $substrCP: ['$entry.entry_date', 0, 4] }
        }
      }
    },
    {
      $match: {
        'entry.status': 'posted',
        entryYear: yearMatchExpr
      }
    },
    {
      $group: {
        _id: '$account_id',
        totalDebit: { $sum: '$debit' },
        totalCredit: { $sum: '$credit' }
      }
    }
  ]);
}

async function getProfitAndLoss(year) {
  const [accMap, rows] = await Promise.all([
    getAccountIdMap(),
    aggregatePostedLinesByYear(year)
  ]);

  const byAcc = new Map(rows.map((r) => [r._id.toString(), r]));
  const salesAccId = accMap['Sale Income A/c']?.toString();
  const purchaseAccId = accMap['Purchase Expense A/c']?.toString();

  const salesRow = salesAccId ? byAcc.get(salesAccId) : null;
  const purchaseRow = purchaseAccId ? byAcc.get(purchaseAccId) : null;

  const sales = salesRow ? (salesRow.totalCredit || 0) - (salesRow.totalDebit || 0) : 0;
  const purchase = purchaseRow ? (purchaseRow.totalDebit || 0) - (purchaseRow.totalCredit || 0) : 0;
  const otherExpense = 0.0;
  const totalIncome = sales;
  const totalExpense = purchase + otherExpense;
  const netIncome = totalIncome - totalExpense;

  return {
    year,
    income: {
      sales,
      total: totalIncome
    },
    expenses: {
      purchase,
      other: otherExpense,
      total: totalExpense
    },
    net_income: netIncome
  };
}

async function getBalanceSheet(year) {
  const [accMap, rows] = await Promise.all([
    getAccountIdMap(),
    aggregatePostedLinesByYear({ $lte: year })
  ]);

  const byAcc = new Map(rows.map((r) => [r._id.toString(), r]));
  const netDebit = (name) => {
    const id = accMap[name]?.toString();
    const row = id ? byAcc.get(id) : null;
    return row ? (row.totalDebit || 0) - (row.totalCredit || 0) : 0;
  };
  const netCredit = (name) => {
    const id = accMap[name]?.toString();
    const row = id ? byAcc.get(id) : null;
    return row ? (row.totalCredit || 0) - (row.totalDebit || 0) : 0;
  };

  const bank = netDebit('Bank A/c');
  const cash = netDebit('Cash A/c');
  const debtors = netDebit('Debtors A/c');
  const creditors = netCredit('Creditors A/c');
  const sales = netCredit('Sale Income A/c');
  const purchase = netDebit('Purchase Expense A/c');

  const totalAssets = Math.max(0, bank) + Math.max(0, cash) + Math.max(0, debtors);
  const totalLiabilities = Math.max(0, creditors);
  const netIncome = sales - purchase;
  const capitalAccount = totalAssets - totalLiabilities - netIncome;
  const totalCapital = capitalAccount + netIncome;
  const balanced = Math.abs(totalAssets - (totalLiabilities + totalCapital)) < 0.01;

  return {
    year,
    assets: {
      bank: Math.max(0, bank),
      cash: Math.max(0, cash),
      debtors: Math.max(0, debtors),
      other: 0.0,
      total: totalAssets
    },
    liabilities: {
      creditors: Math.max(0, creditors),
      other: 0.0,
      total: totalLiabilities
    },
    capital: {
      capital_account: capitalAccount,
      net_income: netIncome,
      total: totalCapital
    },
    balanced
  };
}

async function getBudgetAchievedAmount(budget) {
  if (budget.status !== 'confirmed' || !budget.analytic_account_id) {
    return 0;
  }

  const docType = budget.type === 'expense' ? 'VENDOR_BILL' : 'CUSTOMER_INVOICE';
  const analyticObjectId = new mongoose.Types.ObjectId(budget.analytic_account_id);

  const agg = await DocumentLine.aggregate([
    { $match: { analytic_account_id: analyticObjectId } },
    {
      $lookup: {
        from: 'documents',
        localField: 'document_id',
        foreignField: '_id',
        as: 'doc'
      }
    },
    { $unwind: '$doc' },
    {
      $match: {
        'doc.status': { $in: ['confirmed', 'paid', 'partially_paid'] },
        'doc.doc_type': docType
      }
    },
    {
      $group: {
        _id: null,
        achieved: { $sum: '$line_total' }
      }
    }
  ]);

  return agg.length > 0 ? parseFloat(agg[0].achieved) || 0 : 0;
}

async function getBudgetAchievedDocuments(budget) {
  if (!budget.analytic_account_id) return [];

  const docType = budget.type === 'expense' ? 'VENDOR_BILL' : 'CUSTOMER_INVOICE';
  const analyticObjectId = new mongoose.Types.ObjectId(budget.analytic_account_id);

  const agg = await DocumentLine.aggregate([
    { $match: { analytic_account_id: analyticObjectId } },
    {
      $lookup: {
        from: 'documents',
        localField: 'document_id',
        foreignField: '_id',
        as: 'doc'
      }
    },
    { $unwind: '$doc' },
    {
      $match: {
        'doc.status': { $in: ['confirmed', 'paid', 'partially_paid'] },
        'doc.doc_type': docType
      }
    },
    {
      $group: {
        _id: '$doc._id',
        number: { $first: '$doc.number' },
        doc_type: { $first: '$doc.doc_type' },
        amount: { $sum: '$line_total' }
      }
    }
  ]);

  return agg.map((r) => ({
    document_id: r._id.toString(),
    number: r.number,
    amount: parseFloat(r.amount) || 0,
    doc_type: r.doc_type
  }));
}

module.exports = {
  getProfitAndLoss,
  getBalanceSheet,
  getBudgetAchievedAmount,
  getBudgetAchievedDocuments
};
