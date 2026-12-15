// backend/src/models/Account.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const accountSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['asset', 'liability', 'capital', 'income', 'expense'],
      required: true
    }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Account', accountSchema);
