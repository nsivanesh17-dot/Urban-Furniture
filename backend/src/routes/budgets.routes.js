// backend/src/routes/budgets.routes.js
const express = require('express');
const mongoose = require('mongoose');
const Budget = require('../models/Budget');
const AnalyticAccount = require('../models/AnalyticAccount');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { getBudgetAchievedAmount, getBudgetAchievedDocuments } = require('../services/reportQueries');

const router = express.Router();
router.use(authenticateToken);

async function computeBudgetFields(budgetDoc) {
  const budget = budgetDoc.toJSON ? budgetDoc.toJSON() : budgetDoc;
  const committed = parseFloat(budget.committed_amount) || 0;

  if (budget.status !== 'confirmed') {
    return {
      ...budget,
      committed_amount: committed,
      achieved_amount: 0,
      achieved_percent: 0,
      amount_to_achieve: committed
    };
  }

  const achieved = await getBudgetAchievedAmount(budget);
  const pct = committed > 0 ? parseFloat(((achieved / committed) * 100).toFixed(1)) : 0;
  const remaining = Math.max(0, committed - achieved);

  return {
    ...budget,
    committed_amount: committed,
    achieved_amount: achieved,
    achieved_percent: pct,
    amount_to_achieve: remaining
  };
}

// GET /budgets
router.get('/', async (req, res) => {
  try {
    const budgets = await Budget.find().sort({ _id: 1 });
    const budgetsWithComputed = await Promise.all(budgets.map(computeBudgetFields));
    res.json({ data: budgetsWithComputed });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch budgets' } });
  }
});

// GET /budgets/:id
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
  }
  try {
    const budget = await Budget.findById(id);
    if (!budget) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
    }
    const computed = await computeBudgetFields(budget);
    res.json({ data: computed });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch budget' } });
  }
});

// GET /budgets/:id/achieved-documents
router.get('/:id/achieved-documents', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
  }
  try {
    const budget = await Budget.findById(id);
    if (!budget) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
    }
    const docs = await getBudgetAchievedDocuments(budget);
    res.json({ data: docs });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch achieved documents' } });
  }
});

// POST /budgets
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, start_date, end_date, analytic_account_id, type = 'expense', responsible, committed_amount } = req.body;
  if (!name || !start_date || !end_date || !analytic_account_id) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Missing required budget fields' } });
  }
  if (!mongoose.Types.ObjectId.isValid(analytic_account_id)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid analytic account ID' } });
  }

  try {
    const analytic = await AnalyticAccount.findById(analytic_account_id);
    const analyticName = analytic ? analytic.name : '';

    const budget = await Budget.create({
      name,
      start_date,
      end_date,
      analytic_account_id,
      analytic_account_name: analyticName,
      type,
      responsible: responsible || req.user.name,
      committed_amount: parseFloat(committed_amount) || 0,
      status: 'draft',
      revision_of_id: null
    });

    const computed = await computeBudgetFields(budget);
    res.status(201).json({ data: computed });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create budget' } });
  }
});

// PUT /budgets/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
  }

  const { name, start_date, end_date, analytic_account_id, type, responsible, committed_amount } = req.body;

  try {
    const cur = await Budget.findById(id);
    if (!cur) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
    }

    let analyticName = cur.analytic_account_name;
    let nextAnalyticId = cur.analytic_account_id;

    if (analytic_account_id !== undefined && mongoose.Types.ObjectId.isValid(analytic_account_id)) {
      nextAnalyticId = analytic_account_id;
      const aDoc = await AnalyticAccount.findById(analytic_account_id);
      if (aDoc) analyticName = aDoc.name;
    }

    const updated = await Budget.findByIdAndUpdate(
      id,
      {
        name: name || cur.name,
        start_date: start_date || cur.start_date,
        end_date: end_date || cur.end_date,
        analytic_account_id: nextAnalyticId,
        analytic_account_name: analyticName,
        type: type || cur.type,
        responsible: responsible || cur.responsible,
        committed_amount: committed_amount !== undefined ? parseFloat(committed_amount) : cur.committed_amount
      },
      { returnDocument: 'after', runValidators: true }
    );

    const computed = await computeBudgetFields(updated);
    res.json({ data: computed });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update budget' } });
  }
});

// POST /budgets/:id/confirm
router.post('/:id/confirm', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
  }

  try {
    const updated = await Budget.findByIdAndUpdate(
      id,
      { status: 'confirmed' },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
    }
    const computed = await computeBudgetFields(updated);
    res.json({ data: computed });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to confirm budget' } });
  }
});

// POST /budgets/:id/revise
router.post('/:id/revise', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
  }

  try {
    const b = await Budget.findById(id);
    if (!b) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Budget not found' } });
    }

    const revised = await Budget.create({
      name: `${b.name} (Rev)`,
      start_date: b.start_date,
      end_date: b.end_date,
      analytic_account_id: b.analytic_account_id,
      analytic_account_name: b.analytic_account_name,
      type: b.type,
      responsible: b.responsible,
      committed_amount: b.committed_amount,
      status: 'draft',
      revision_of_id: b._id
    });

    const computed = await computeBudgetFields(revised);
    res.status(201).json({ data: computed });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to revise budget' } });
  }
});

module.exports = router;
