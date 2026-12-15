// backend/src/models/Budget.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const budgetSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    start_date: { type: String, required: true },
    end_date: { type: String, required: true },
    analytic_account_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AnalyticAccount',
      required: true
    },
    analytic_account_name: { type: String, default: '' },
    type: { type: String, default: 'expense' },
    responsible: { type: String, default: '' },
    committed_amount: { type: Number, default: 0 },
    status: { type: String, default: 'draft' },
    revision_of_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Budget', default: null }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Budget', budgetSchema);
