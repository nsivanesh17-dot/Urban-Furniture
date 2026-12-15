// backend/src/models/DocumentLine.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const documentLineSchema = new mongoose.Schema(
  {
    document_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true
    },
    product_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    product_name: { type: String, default: '' },
    analytic_account_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AnalyticAccount',
      default: null
    },
    analytic_account_name: { type: String, default: '' },
    qty: { type: Number, default: 1 },
    unit_price: { type: Number, default: 0 },
    line_total: { type: Number, default: 0 }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('DocumentLine', documentLineSchema);
