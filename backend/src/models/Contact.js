// backend/src/models/Contact.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['customer', 'vendor', 'both'], default: 'customer' },
    email: { type: String, default: '' },
    mobile: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    pincode: { type: String, default: '' },
    image_url: { type: String, default: null }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('Contact', contactSchema);
