// backend/src/routes/payments.routes.js
const express = require('express');
const mongoose = require('mongoose');
const { runInTransaction } = require('../db');
const Payment = require('../models/Payment');
const Document = require('../models/Document');
const { authenticateToken } = require('../middleware/auth');
const { postPaymentEntry } = require('../services/postingEngine');

const router = express.Router();
router.use(authenticateToken);

// GET /payments
router.get('/', async (req, res) => {
  const { document_id } = req.query;
  try {
    const filter = {};
    if (document_id) {
      if (!mongoose.Types.ObjectId.isValid(document_id)) {
        return res.json({ data: [] });
      }
      filter.document_id = document_id;
    }

    const payments = await Payment.find(filter).sort({ _id: -1 });
    res.json({
      data: payments.map((p) => {
        const obj = p.toJSON();
        return {
          ...obj,
          amount: parseFloat(obj.amount) || 0
        };
      })
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch payments' } });
  }
});

// POST /payments
router.post('/', async (req, res) => {
  const { document_id, direction = 'send', amount, pay_date, method = 'bank', note = '' } = req.body;

  if (!document_id || amount === undefined) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Document ID and amount are required' } });
  }
  if (!mongoose.Types.ObjectId.isValid(document_id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Document not found' } });
  }

  const payAmount = parseFloat(amount);
  if (isNaN(payAmount) || payAmount <= 0) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Payment amount must be greater than 0' } });
  }

  try {
    const outcome = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const docQuery = Document.findById(document_id);
      if (session) docQuery.session(session);
      const doc = await docQuery;

      if (!doc) {
        return { status: 404, error: { code: 'NOT_FOUND', message: 'Document not found' } };
      }

      const total = parseFloat(doc.total) || 0;
      const currentPaid = parseFloat(doc.amount_paid) || 0;
      const currentDue = parseFloat(doc.amount_due) || 0;

      if (req.user.role === 'contact') {
        const docContactId = doc.contact_id ? doc.contact_id.toString() : null;
        if (docContactId !== req.user.contact_id || doc.doc_type !== 'CUSTOMER_INVOICE') {
          return { status: 403, error: { code: 'FORBIDDEN', message: 'Not authorized to pay this document' } };
        }
      }

      if (payAmount > currentDue) {
        return { status: 400, error: { code: 'VALIDATION_ERROR', message: 'Amount exceeds amount due' } };
      }

      const newPaid = currentPaid + payAmount;
      let newDue = total - newPaid;
      let newStatus = doc.status;

      if (newDue <= 0.001) {
        newStatus = 'paid';
        newDue = 0;
      } else {
        newStatus = 'partially_paid';
      }

      doc.amount_paid = newPaid;
      doc.amount_due = newDue;
      doc.status = newStatus;
      await doc.save(opts);

      const [newPayment] = await Payment.create(
        [
          {
            document_id: doc._id,
            direction,
            amount: payAmount,
            pay_date: pay_date || new Date().toISOString().split('T')[0],
            method,
            note
          }
        ],
        opts
      );

      const journalEntry = await postPaymentEntry(newPayment, doc, session);
      if (journalEntry) {
        newPayment.journal_entry_id = journalEntry._id;
        await newPayment.save(opts);
      }

      return {
        status: 201,
        body: {
          data: {
            id: newPayment._id.toString(),
            document_id: doc._id.toString(),
            amount: payAmount,
            journal_entry_id: newPayment.journal_entry_id ? newPayment.journal_entry_id.toString() : null
          },
          document_status: newStatus
        }
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Payment error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to record payment' } });
  }
});

module.exports = router;
