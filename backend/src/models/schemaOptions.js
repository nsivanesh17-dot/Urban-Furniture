// backend/src/models/schemaOptions.js
const mongoose = require('mongoose');

function normalizeObjectIds(ret) {
  if (ret._id !== undefined) {
    ret.id = ret._id.toString();
    delete ret._id;
  }
  delete ret.__v;

  for (const key of Object.keys(ret)) {
    const val = ret[key];
    if (val instanceof mongoose.Types.ObjectId) {
      ret[key] = val.toString();
    } else if (val && typeof val === 'object' && val._bsontype === 'ObjectId') {
      ret[key] = val.toString();
    }
  }
  return ret;
}

const baseSchemaOptions = {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  toJSON: {
    virtuals: true,
    transform: (_doc, ret) => normalizeObjectIds(ret)
  },
  toObject: {
    virtuals: true,
    transform: (_doc, ret) => normalizeObjectIds(ret)
  }
};

module.exports = { baseSchemaOptions, normalizeObjectIds };
