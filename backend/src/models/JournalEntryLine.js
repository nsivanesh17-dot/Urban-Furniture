// backend/src/models/JournalEntryLine.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const journalEntryLineSchema = new mongoose.Schema(
  {
    journal_entry_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      required: true,
      index: true
    },
    account_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    account_name: { type: String, default: '' },
    contact_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', default: null },
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('JournalEntryLine', journalEntryLineSchema);
