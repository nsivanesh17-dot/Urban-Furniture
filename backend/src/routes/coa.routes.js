// backend/src/routes/coa.routes.js
const express = require('express');
const mongoose = require('mongoose');
const Account = require('../models/Account');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

// GET /coa
router.get('/', async (req, res) => {
  try {
    const accounts = await Account.find().sort({ _id: 1 });
    res.json({
      data: accounts.map((a) => ({
        id: a._id.toString(),
        name: a.name,
        type: a.type
      }))
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch accounts' } });
  }
});

// POST /coa
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, type } = req.body;
  if (!name || !type) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Name and type are required' } });
  }

  const validTypes = ['asset', 'liability', 'capital', 'income', 'expense'];
  if (!validTypes.includes(type)) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: `Type must be one of: ${validTypes.join(', ')}` }
    });
  }

  try {
    const acc = await Account.create({ name, type });
    res.status(201).json({
      data: {
        id: acc._id.toString(),
        name: acc.name,
        type: acc.type
      }
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create account' } });
  }
});

// PUT /coa/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found' } });
  }

  const { name, type } = req.body;

  try {
    const cur = await Account.findById(id);
    if (!cur) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Account not found' } });
    }

    const updated = await Account.findByIdAndUpdate(
      id,
      {
        name: name || cur.name,
        type: type || cur.type
      },
      { returnDocument: 'after', runValidators: true }
    );

    res.json({
      data: {
        id: updated._id.toString(),
        name: updated.name,
        type: updated.type
      }
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update account' } });
  }
});

module.exports = router;
