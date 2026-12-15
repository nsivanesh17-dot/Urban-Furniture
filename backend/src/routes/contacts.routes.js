// backend/src/routes/contacts.routes.js
const express = require('express');
const mongoose = require('mongoose');
const Contact = require('../models/Contact');
const User = require('../models/User');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /contacts
router.get('/', async (req, res) => {
  const { type } = req.query;
  try {
    const filter = type ? { type: { $in: [type, 'both'] } } : {};
    const contacts = await Contact.find(filter).sort({ _id: 1 });
    res.json({ data: contacts.map((c) => c.toJSON()) });
  } catch (err) {
    console.error('Error fetching contacts:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch contacts' } });
  }
});

// GET /contacts/:id
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Contact not found' } });
  }
  try {
    const contact = await Contact.findById(id);
    if (!contact) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Contact not found' } });
    }
    res.json({ data: contact.toJSON() });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch contact' } });
  }
});

// POST /contacts
router.post('/', requireRole('admin'), async (req, res) => {
  const {
    name,
    type = 'customer',
    email = '',
    mobile = '',
    city = '',
    state = '',
    pincode = '',
    image_url = null
  } = req.body;

  if (!name) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Contact name is required' } });
  }

  try {
    const newContact = await Contact.create({
      name,
      type,
      email,
      mobile,
      city,
      state,
      pincode,
      image_url
    });

    // Auto-create portal user if email provided
    if (email) {
      const emailRegex = new RegExp(`^${escapeRegExp(email)}$`, 'i');
      const existingUser = await User.findOne({ email: emailRegex }).select('_id');
      if (!existingUser) {
        await User.create({
          name,
          login_id: email,
          email,
          password: 'portal123',
          role: 'contact',
          contact_id: newContact._id
        });
      }
    }

    res.status(201).json({ data: newContact.toJSON() });
  } catch (err) {
    console.error('Error creating contact:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create contact' } });
  }
});

// PUT /contacts/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Contact not found' } });
  }

  const { name, type, email, mobile, city, state, pincode, image_url } = req.body;

  try {
    const cur = await Contact.findById(id);
    if (!cur) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Contact not found' } });
    }

    const updated = await Contact.findByIdAndUpdate(
      id,
      {
        name: name !== undefined ? name : cur.name,
        type: type !== undefined ? type : cur.type,
        email: email !== undefined ? email : cur.email,
        mobile: mobile !== undefined ? mobile : cur.mobile,
        city: city !== undefined ? city : cur.city,
        state: state !== undefined ? state : cur.state,
        pincode: pincode !== undefined ? pincode : cur.pincode,
        image_url: image_url !== undefined ? image_url : cur.image_url
      },
      { returnDocument: 'after', runValidators: true }
    );

    res.json({ data: updated.toJSON() });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update contact' } });
  }
});

module.exports = router;
