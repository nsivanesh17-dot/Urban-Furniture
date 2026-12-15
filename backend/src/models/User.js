// backend/src/models/User.js
const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./schemaOptions');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    login_id: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['admin', 'user', 'contact'], default: 'admin' },
    contact_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', default: null }
  },
  baseSchemaOptions
);

module.exports = mongoose.model('User', userSchema);
