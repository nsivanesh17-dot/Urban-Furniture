// backend/src/models/Document.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const documentSchema = new mongoose.Schema(
  {
    doc_type: {
      type: String,
      enum: ['PO', 'VENDOR_BILL', 'SO', 'CUSTOMER_INVOICE'],
      required: true
    },
    number: { type: String, required: true, unique: true },
    contact_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    contact_name: { type: String, default: '' },
    source_document_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', default: null },
    source_document_number: { type: String, default: null },
    doc_date: { type: String, required: true },
    due_date: { type: String, required: true },
    reference: { type: String, default: '' },
    status: {
      type: String,
      enum: ['draft', 'confirmed', 'paid', 'partially_paid', 'cancelled'],
      default: 'draft'
    },
    total: { type: Number, default: 0 },
    amount_paid: { type: Number, default: 0 },
    amount_due: { type: Number, default: 0 }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Document', documentSchema);
