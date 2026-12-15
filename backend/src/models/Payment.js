// backend/src/models/Payment.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const paymentSchema = new mongoose.Schema(
  {
    document_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true
    },
    direction: { type: String, default: 'send' },
    amount: { type: Number, default: 0 },
    pay_date: { type: String, required: true },
    method: { type: String, default: 'bank' },
    note: { type: String, default: '' },
    journal_entry_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null
    }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Payment', paymentSchema);
