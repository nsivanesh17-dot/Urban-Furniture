// backend/src/seed.js
require('dotenv').config();
const { mongoose, initDatabase } = require('./db');
const Contact = require('./models/Contact');
const Product = require('./models/Product');
const AnalyticAccount = require('./models/AnalyticAccount');
const User = require('./models/User');

async function seed() {
  try {
    await initDatabase();

    // Seed sample contacts if empty
    const contactCount = await Contact.countDocuments();
    if (contactCount === 0) {
      const contacts = await Contact.insertMany([
        {
          name: 'Rahul Sharma',
          type: 'customer',
          email: 'rahul@ex.com',
          mobile: '9876543210',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        },
        {
          name: 'Teakwood Timber Co.',
          type: 'vendor',
          email: 'sales@teakwood.com',
          mobile: '9822011223',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411001'
        },
        {
          name: 'Metro Office Solutions',
          type: 'both',
          email: 'accounts@metrooffice.in',
          mobile: '9811122334',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560001'
        }
      ]);

      // Link Rahul Sharma portal user to his contact record if present
      const rahulContact = contacts.find((c) => c.email === 'rahul@ex.com');
      if (rahulContact) {
        await User.updateOne(
          { email: 'rahul@ex.com' },
          { $set: { contact_id: rahulContact._id } }
        );
      }
      console.log(`✅ Seeded ${contacts.length} contacts.`);
    }

    // Seed sample products if empty
    const productCount = await Product.countDocuments();
    if (productCount === 0) {
      const products = await Product.insertMany([
        { name: 'Ergonomic Mesh Chair', type: 'goods', sales_price: 12500, cost: 7800, category: 'Seating' },
        { name: 'Solid Oak Executive Desk', type: 'goods', sales_price: 34000, cost: 21000, category: 'Desks' },
        { name: 'Modular Workstation 4-Seater', type: 'combo', sales_price: 68000, cost: 45000, category: 'Workstations' },
        { name: 'On-site Assembly Service', type: 'service', sales_price: 2500, cost: 800, category: 'Services' }
      ]);
      console.log(`✅ Seeded ${products.length} products.`);
    }

    // Seed sample analytic accounts if empty
    const analyticCount = await AnalyticAccount.countDocuments();
    if (analyticCount === 0) {
      const analytics = await AnalyticAccount.insertMany([
        { name: 'Manufacturing & Raw Materials', type: 'expense' },
        { name: 'Showroom & Retail Sales', type: 'income' },
        { name: 'Corporate B2B Projects', type: 'income' },
        { name: 'Logistics & Delivery', type: 'expense' }
      ]);
      console.log(`✅ Seeded ${analytics.length} analytic accounts.`);
    }

    console.log('🌱 MongoDB seed completed successfully.');
  } catch (err) {
    console.error('❌ Seed failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
