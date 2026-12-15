// backend/src/models/AnalyticAccount.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const analyticAccountSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, default: 'expense' }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('AnalyticAccount', analyticAccountSchema);
