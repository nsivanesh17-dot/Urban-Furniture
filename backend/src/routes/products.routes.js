// backend/src/routes/products.routes.js
const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

function formatProduct(doc) {
  const p = doc.toJSON();
  return {
    ...p,
    sales_price: parseFloat(p.sales_price) || 0,
    cost: parseFloat(p.cost) || 0
  };
}

// GET /products
router.get('/', async (req, res) => {
  try {
    const products = await Product.find().sort({ _id: 1 });
    res.json({ data: products.map(formatProduct) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch products' } });
  }
});

// GET /products/:id
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
  }
  try {
    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
    }
    res.json({ data: formatProduct(product) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch product' } });
  }
});

// POST /products
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, type = 'goods', sales_price = 0, cost = 0, category = 'General' } = req.body;
  if (!name) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Product name is required' } });
  }

  try {
    const product = await Product.create({
      name,
      type,
      sales_price: parseFloat(sales_price) || 0,
      cost: parseFloat(cost) || 0,
      category
    });
    res.status(201).json({ data: formatProduct(product) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create product' } });
  }
});

// PUT /products/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
  }

  const { name, type, sales_price, cost, category } = req.body;

  try {
    const cur = await Product.findById(id);
    if (!cur) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
    }

    const updated = await Product.findByIdAndUpdate(
      id,
      {
        name: name !== undefined ? name : cur.name,
        type: type !== undefined ? type : cur.type,
        sales_price: sales_price !== undefined ? parseFloat(sales_price) : cur.sales_price,
        cost: cost !== undefined ? parseFloat(cost) : cur.cost,
        category: category !== undefined ? category : cur.category
      },
      { returnDocument: 'after', runValidators: true }
    );

    res.json({ data: formatProduct(updated) });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update product' } });
  }
});

module.exports = router;
