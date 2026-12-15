// backend/src/models/JournalEntry.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const journalEntrySchema = new mongoose.Schema(
  {
    journal_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Journal', required: true },
    journal_name: { type: String, default: '' },
    document_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', default: null },
    entry_date: { type: String, required: true },
    reference: { type: String, default: '' },
    status: { type: String, default: 'posted' }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('JournalEntry', journalEntrySchema);
