// backend/src/services/postingEngine.js
const { runInTransaction } = require('../db');
const Account = require('../models/Account');
const Journal = require('../models/Journal');
const JournalEntry = require('../models/JournalEntry');
const JournalEntryLine = require('../models/JournalEntryLine');

async function getAccountMap(session) {
  const query = Account.find({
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
  });
  if (session) query.session(session);
  const accounts = await query;
  const map = {};
  for (const acc of accounts) {
    map[acc.name] = acc;
  }
  return map;
}

async function getJournalByType(type, session) {
  const query = Journal.findOne({ type });
  if (session) query.session(session);
  return query;
}

async function createEntryWithLines({ journal, documentId, entryDate, reference, lines }, session) {
  const opts = session ? { session } : {};
  const [entry] = await JournalEntry.create(
    [
      {
        journal_id: journal._id,
        journal_name: journal.name,
        document_id: documentId || null,
        entry_date: entryDate,
        reference,
        status: 'posted'
      }
    ],
    opts
  );

  await JournalEntryLine.insertMany(
    lines.map((l) => ({
      journal_entry_id: entry._id,
      account_id: l.account_id,
      account_name: l.account_name,
      contact_id: l.contact_id || null,
      debit: l.debit || 0,
      credit: l.credit || 0
    })),
    opts
  );

  return entry;
}

async function postDocumentEntry(document, existingSession = null) {
  const isInvoice = document.doc_type === 'CUSTOMER_INVOICE';
  const isBill = document.doc_type === 'VENDOR_BILL';
  if (!isInvoice && !isBill) return null;

  const total = parseFloat(document.total) || 0;
  const entryDate = document.doc_date || new Date().toISOString().split('T')[0];

  const execute = async (session) => {
    const [accounts, journal] = await Promise.all([
      getAccountMap(session),
      getJournalByType(isInvoice ? 'sales' : 'purchase', session)
    ]);

    if (!journal) {
      throw new Error(`Default ${isInvoice ? 'sales' : 'purchase'} journal not found`);
    }

    const lines = isInvoice
      ? [
          {
            account_id: accounts['Debtors A/c']._id,
            account_name: 'Debtors A/c',
            contact_id: document.contact_id,
            debit: total,
            credit: 0
          },
          {
            account_id: accounts['Sale Income A/c']._id,
            account_name: 'Sale Income A/c',
            contact_id: null,
            debit: 0,
            credit: total
          }
        ]
      : [
          {
            account_id: accounts['Purchase Expense A/c']._id,
            account_name: 'Purchase Expense A/c',
            contact_id: null,
            debit: total,
            credit: 0
          },
          {
            account_id: accounts['Creditors A/c']._id,
            account_name: 'Creditors A/c',
            contact_id: document.contact_id,
            debit: 0,
            credit: total
          }
        ];

    const entry = await createEntryWithLines(
      {
        journal,
        documentId: document._id || document.id,
        entryDate,
        reference: document.number,
        lines
      },
      session
    );

    return { id: entry._id.toString(), _id: entry._id };
  };

  return existingSession ? execute(existingSession) : runInTransaction(execute);
}

async function postPaymentEntry(payment, document, existingSession = null) {
  const isBank = payment.method === 'bank';
  const paymentAccountName = isBank ? 'Bank A/c' : 'Cash A/c';
  const journalType = isBank ? 'bank' : 'cash';
  const amount = parseFloat(payment.amount) || 0;
  const payDate = payment.pay_date || new Date().toISOString().split('T')[0];
  const docId = payment.document_id;

  const execute = async (session) => {
    const [accounts, journal] = await Promise.all([
      getAccountMap(session),
      getJournalByType(journalType, session)
    ]);

    if (!journal) {
      throw new Error(`Default ${journalType} journal not found`);
    }

    const ref = `Payment for ${document ? document.number : 'Doc #' + docId}`;
    const contactId = document ? document.contact_id : null;

    const lines =
      payment.direction === 'send'
        ? [
            {
              account_id: accounts['Creditors A/c']._id,
              account_name: 'Creditors A/c',
              contact_id: contactId,
              debit: amount,
              credit: 0
            },
            {
              account_id: accounts[paymentAccountName]._id,
              account_name: paymentAccountName,
              contact_id: null,
              debit: 0,
              credit: amount
            }
          ]
        : [
            {
              account_id: accounts[paymentAccountName]._id,
              account_name: paymentAccountName,
              contact_id: null,
              debit: amount,
              credit: 0
            },
            {
              account_id: accounts['Debtors A/c']._id,
              account_name: 'Debtors A/c',
              contact_id: contactId,
              debit: 0,
              credit: amount
            }
          ];

    const entry = await createEntryWithLines(
      {
        journal,
        documentId: docId,
        entryDate: payDate,
        reference: ref,
        lines
      },
      session
    );

    return { id: entry._id.toString(), _id: entry._id };
  };

  return existingSession ? execute(existingSession) : runInTransaction(execute);
}

module.exports = {
  postDocumentEntry,
  postPaymentEntry
};
