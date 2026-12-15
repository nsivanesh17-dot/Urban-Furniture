// backend/src/models/Journal.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const journalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['sales', 'purchase', 'bank', 'cash'],
      required: true
    },
    default_account_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },
    default_account_name: { type: String, default: null }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Journal', journalSchema);
