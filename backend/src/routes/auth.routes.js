// backend/src/routes/auth.routes.js
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.post('/signup', async (req, res) => {
  const { name, login_id, email, password, role } = req.body;

  if (!name || !login_id || !email || !password) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'All fields are required' }
    });
  }

  try {
    const loginRegex = new RegExp(`^${escapeRegExp(login_id)}$`, 'i');
    const emailRegex = new RegExp(`^${escapeRegExp(email)}$`, 'i');

    const existing = await User.findOne({
      $or: [{ login_id: loginRegex }, { email: emailRegex }]
    }).select('_id');

    if (existing) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Login ID or Email already exists' }
      });
    }

    // Role mapping: if Administrator is chosen -> 'admin'; if User is chosen -> 'user'
    const assignedRole = role && role.toLowerCase().includes('admin') ? 'admin' : 'user';

    const newUser = await User.create({
      name,
      login_id,
      email,
      password,
      role: assignedRole,
      contact_id: null
    });

    res.status(201).json({
      data: {
        id: newUser._id.toString(),
        name: newUser.name,
        login_id: newUser.login_id,
        email: newUser.email,
        role: newUser.role
      }
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create user' } });
  }
});

router.post('/login', async (req, res) => {
  const { login_id, password } = req.body;

  if (!login_id || !password) {
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Invalid Login Id or Password' }
    });
  }

  try {
    const identifierRegex = new RegExp(`^${escapeRegExp(login_id)}$`, 'i');
    const user = await User.findOne({
      $or: [{ login_id: identifierRegex }, { email: identifierRegex }],
      password
    });

    if (!user) {
      return res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Invalid Login Id or Password' }
      });
    }

    const userJson = user.toJSON();
    const payload = {
      id: userJson.id,
      name: userJson.name,
      role: userJson.role,
      contact_id: userJson.contact_id
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    res.status(200).json({
      data: {
        token,
        user: payload
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to login' } });
  }
});

module.exports = router;
