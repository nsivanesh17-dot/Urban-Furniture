// backend/src/routes/reports.routes.js
const express = require('express');
const Budget = require('../models/Budget');
const { authenticateToken, requireRole } = require('../middleware/auth');
const {
  getProfitAndLoss,
  getBalanceSheet,
  getBudgetAchievedAmount
} = require('../services/reportQueries');

const router = express.Router();
router.use(authenticateToken);
router.use(requireRole('admin'));

// GET /reports/profit-loss
router.get('/profit-loss', async (req, res) => {
  const year = parseInt(req.query.year, 10) || new Date().getFullYear();

  try {
    const data = await getProfitAndLoss(year);
    res.json({ data });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to generate Profit & Loss report' } });
  }
});

// GET /reports/balance-sheet
router.get('/balance-sheet', async (req, res) => {
  const year = parseInt(req.query.year, 10) || new Date().getFullYear();

  try {
    const data = await getBalanceSheet(year);
    res.json({ data });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to generate Balance Sheet' } });
  }
});

// GET /reports/budget-report
router.get('/budget-report', async (req, res) => {
  try {
    const budgets = await Budget.find().sort({ _id: 1 });

    const result = await Promise.all(
      budgets.map(async (budget) => {
        const achieved = await getBudgetAchievedAmount(budget);
        const committed = parseFloat(budget.committed_amount) || 0;
        const pct = committed > 0 ? parseFloat(((achieved / committed) * 100).toFixed(1)) : 0;

        return {
          id: budget._id.toString(),
          name: budget.name,
          start_date: budget.start_date,
          end_date: budget.end_date,
          status: budget.status,
          committed_amount: committed,
          achieved_amount: achieved,
          achieved_percent: pct
        };
      })
    );

    res.json({ data: result });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch budget report' } });
  }
});

module.exports = router;
