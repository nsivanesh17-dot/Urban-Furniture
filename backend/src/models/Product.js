// backend/src/models/Product.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['goods', 'service', 'combo'], default: 'goods' },
    sales_price: { type: Number, default: 0 },
    cost: { type: Number, default: 0 },
    category: { type: String, default: 'General' }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Product', productSchema);
