// backend/src/routes/journalEntries.routes.js
const express = require('express');
const mongoose = require('mongoose');
const JournalEntry = require('../models/JournalEntry');
const JournalEntryLine = require('../models/JournalEntryLine');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);
router.use(requireRole('admin'));

function formatEntryLine(lineDoc) {
  const l = lineDoc.toJSON ? lineDoc.toJSON() : lineDoc;
  return {
    ...l,
    debit: parseFloat(l.debit) || 0,
    credit: parseFloat(l.credit) || 0
  };
}

// GET /journal-entries
router.get('/', async (req, res) => {
  const { journal_id, document_id } = req.query;

  try {
    const filter = {};
    if (journal_id) {
      if (!mongoose.Types.ObjectId.isValid(journal_id)) return res.json({ data: [] });
      filter.journal_id = journal_id;
    }
    if (document_id) {
      if (!mongoose.Types.ObjectId.isValid(document_id)) return res.json({ data: [] });
      filter.document_id = document_id;
    }

    const entries = await JournalEntry.find(filter).sort({ _id: -1 });
    const entryIds = entries.map((e) => e._id);

    const allLines =
      entryIds.length > 0
        ? await JournalEntryLine.find({ journal_entry_id: { $in: entryIds } }).sort({ _id: 1 })
        : [];

    const linesByEntry = new Map();
    for (const line of allLines) {
      const key = line.journal_entry_id.toString();
      if (!linesByEntry.has(key)) linesByEntry.set(key, []);
      linesByEntry.get(key).push(formatEntryLine(line));
    }

    const result = entries.map((entry) => ({
      ...entry.toJSON(),
      lines: linesByEntry.get(entry._id.toString()) || []
    }));

    res.json({ data: result });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch journal entries' } });
  }
});

// GET /journal-entries/:id
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Journal entry not found' } });
  }

  try {
    const entry = await JournalEntry.findById(id);
    if (!entry) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Journal entry not found' } });
    }

    const lines = await JournalEntryLine.find({ journal_entry_id: entry._id }).sort({ _id: 1 });

    res.json({
      data: {
        ...entry.toJSON(),
        lines: lines.map(formatEntryLine)
      }
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch journal entry' } });
  }
});

module.exports = router;
