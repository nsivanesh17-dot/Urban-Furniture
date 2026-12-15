// backend/src/routes/journals.routes.js
const express = require('express');
const mongoose = require('mongoose');
const Journal = require('../models/Journal');
const Account = require('../models/Account');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

function formatJournal(j) {
  return {
    id: j._id.toString(),
    name: j.name,
    type: j.type,
    default_account_id: j.default_account_id ? j.default_account_id.toString() : null,
    default_account_name: j.default_account_name || null
  };
}

// GET /journals
router.get('/', async (req, res) => {
  try {
    const journals = await Journal.find().sort({ _id: 1 });
    res.json({ data: journals.map(formatJournal) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch journals' } });
  }
});

// POST /journals
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, type, default_account_id } = req.body;
  if (!name || !type) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Name and type are required' } });
  }

  try {
    let defaultAccName = null;
    let accId = null;

    if (default_account_id && mongoose.Types.ObjectId.isValid(default_account_id)) {
      const acc = await Account.findById(default_account_id);
      if (acc) {
        accId = acc._id;
        defaultAccName = acc.name;
      }
    }

    const journal = await Journal.create({
      name,
      type,
      default_account_id: accId,
      default_account_name: defaultAccName
    });

    res.status(201).json({ data: formatJournal(journal) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create journal' } });
  }
});

// PUT /journals/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Journal not found' } });
  }

  const { name, type, default_account_id } = req.body;

  try {
    const cur = await Journal.findById(id);
    if (!cur) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Journal not found' } });
    }

    let defaultAccName = cur.default_account_name;
    let accId = cur.default_account_id;

    if (default_account_id !== undefined) {
      if (default_account_id && mongoose.Types.ObjectId.isValid(default_account_id)) {
        const acc = await Account.findById(default_account_id);
        accId = acc ? acc._id : null;
        defaultAccName = acc ? acc.name : null;
      } else {
        accId = null;
        defaultAccName = null;
      }
    }

    const updated = await Journal.findByIdAndUpdate(
      id,
      {
        name: name || cur.name,
        type: type || cur.type,
        default_account_id: accId,
        default_account_name: defaultAccName
      },
      { returnDocument: 'after', runValidators: true }
    );

    res.json({ data: formatJournal(updated) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update journal' } });
  }
});

module.exports = router;
