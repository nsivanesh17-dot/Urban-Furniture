// backend/src/routes/analytics.routes.js
const express = require('express');
const mongoose = require('mongoose');
const AnalyticAccount = require('../models/AnalyticAccount');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

// GET /analytics
router.get('/', async (req, res) => {
  try {
    const accounts = await AnalyticAccount.find().sort({ _id: 1 });
    res.json({
      data: accounts.map((a) => ({
        id: a._id.toString(),
        name: a.name,
        type: a.type
      }))
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch analytic accounts' } });
  }
});

// POST /analytics
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, type = 'expense' } = req.body;
  if (!name) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Name is required' } });
  }

  try {
    const acc = await AnalyticAccount.create({ name, type });
    res.status(201).json({
      data: {
        id: acc._id.toString(),
        name: acc.name,
        type: acc.type
      }
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create analytic account' } });
  }
});

// PUT /analytics/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Analytic account not found' } });
  }

  const { name, type } = req.body;

  try {
    const cur = await AnalyticAccount.findById(id);
    if (!cur) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Analytic account not found' } });
    }

    const updated = await AnalyticAccount.findByIdAndUpdate(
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
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update analytic account' } });
  }
});

module.exports = router;
