// backend/src/routes/documents.routes.js
const express = require('express');
const mongoose = require('mongoose');
const { runInTransaction } = require('../db');
const Document = require('../models/Document');
const DocumentLine = require('../models/DocumentLine');
const Contact = require('../models/Contact');
const Product = require('../models/Product');
const AnalyticAccount = require('../models/AnalyticAccount');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { postDocumentEntry } = require('../services/postingEngine');

const router = express.Router();
router.use(authenticateToken);

async function generateDocNumber(doc_type, session = null) {
  const year = new Date().getFullYear();
  const prefixMap = {
    PO: 'PO',
    VENDOR_BILL: 'Bill',
    SO: 'SO',
    CUSTOMER_INVOICE: 'INV'
  };
  const prefix = prefixMap[doc_type] || 'DOC';
  const query = Document.countDocuments({ doc_type });
  if (session) query.session(session);
  const count = (await query) + 1;
  const numPadded = String(count).padStart(4, '0');
  return `${prefix}/${year}/${numPadded}`;
}

function formatLine(lineDoc) {
  const l = lineDoc.toJSON ? lineDoc.toJSON() : lineDoc;
  return {
    ...l,
    qty: parseFloat(l.qty) || 0,
    unit_price: parseFloat(l.unit_price) || 0,
    line_total: parseFloat(l.line_total) || 0
  };
}

function formatDocument(docObj, lines = []) {
  const d = docObj.toJSON ? docObj.toJSON() : docObj;
  return {
    ...d,
    total: parseFloat(d.total) || 0,
    amount_paid: parseFloat(d.amount_paid) || 0,
    amount_due: parseFloat(d.amount_due) || 0,
    lines: lines.map(formatLine)
  };
}

async function fetchDocumentWithLines(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  const doc = await Document.findById(id);
  if (!doc) return null;
  const lines = await DocumentLine.find({ document_id: doc._id }).sort({ _id: 1 });
  return formatDocument(doc, lines);
}

async function resolveLines(lines, session = null) {
  let total = 0;
  const computedLines = [];

  for (const l of lines) {
    let prod = null;
    if (l.product_id && mongoose.Types.ObjectId.isValid(l.product_id)) {
      const q = Product.findById(l.product_id).select('name sales_price');
      if (session) q.session(session);
      prod = await q;
    }

    let analytic = null;
    if (l.analytic_account_id && mongoose.Types.ObjectId.isValid(l.analytic_account_id)) {
      const q = AnalyticAccount.findById(l.analytic_account_id).select('name');
      if (session) q.session(session);
      analytic = await q;
    }

    const prodName = prod ? prod.name : '';
    const analyticName = analytic ? analytic.name : '';
    const defaultPrice = prod ? parseFloat(prod.sales_price) || 0 : 0;

    const qty = parseFloat(l.qty) || 1;
    const parsedUnitPrice = parseFloat(l.unit_price);
    const unit_price = !isNaN(parsedUnitPrice) ? parsedUnitPrice : defaultPrice;
    const line_total = qty * unit_price;
    total += line_total;

    computedLines.push({
      product_id: prod ? prod._id : null,
      product_name: prodName,
      analytic_account_id: analytic ? analytic._id : null,
      analytic_account_name: analyticName,
      qty,
      unit_price,
      line_total
    });
  }

  return { total, computedLines };
}

// GET /documents
router.get('/', async (req, res) => {
  const { doc_type, contact_id, status } = req.query;

  try {
    const filter = {};
    if (req.user.role === 'contact') {
      if (!req.user.contact_id || !mongoose.Types.ObjectId.isValid(req.user.contact_id)) {
        return res.json({ data: [] });
      }
      filter.contact_id = req.user.contact_id;
      filter.doc_type = 'CUSTOMER_INVOICE';
    } else {
      if (doc_type) filter.doc_type = doc_type;
      if (contact_id) {
        if (!mongoose.Types.ObjectId.isValid(contact_id)) {
          return res.json({ data: [] });
        }
        filter.contact_id = contact_id;
      }
      if (status) filter.status = status;
    }

    const docs = await Document.find(filter).sort({ _id: -1 });
    const docIds = docs.map((d) => d._id);

    const allLines =
      docIds.length > 0
        ? await DocumentLine.find({ document_id: { $in: docIds } }).sort({ _id: 1 })
        : [];

    const linesByDoc = new Map();
    for (const line of allLines) {
      const key = line.document_id.toString();
      if (!linesByDoc.has(key)) linesByDoc.set(key, []);
      linesByDoc.get(key).push(line);
    }

    const result = docs.map((doc) => formatDocument(doc, linesByDoc.get(doc._id.toString()) || []));
    res.json({ data: result });
  } catch (err) {
    console.error('Error fetching documents:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch documents' } });
  }
});

// GET /documents/:id
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Document not found' } });
  }

  try {
    const doc = await fetchDocumentWithLines(id);
    if (!doc) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Document not found' } });
    }

    if (req.user.role === 'contact' && (doc.contact_id !== req.user.contact_id || doc.doc_type !== 'CUSTOMER_INVOICE')) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not authorized to view this document' } });
    }

    res.json({ data: doc });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to fetch document' } });
  }
});

// POST /documents
router.post('/', requireRole('admin'), async (req, res) => {
  const { doc_type, contact_id, doc_date, due_date, reference = '', lines = [] } = req.body;

  if (!doc_type || !contact_id) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Document type and contact are required' } });
  }
  if (!mongoose.Types.ObjectId.isValid(contact_id)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid contact ID' } });
  }

  try {
    const created = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const contactQuery = Contact.findById(contact_id).select('name');
      if (session) contactQuery.session(session);
      const contact = await contactQuery;
      const contactName = contact ? contact.name : '';

      const { total, computedLines } = await resolveLines(lines, session);
      const number = await generateDocNumber(doc_type, session);
      const dateStr = doc_date || new Date().toISOString().split('T')[0];
      const dueDateStr = due_date || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

      const [newDoc] = await Document.create(
        [
          {
            doc_type,
            number,
            contact_id,
            contact_name: contactName,
            doc_date: dateStr,
            due_date: dueDateStr,
            reference,
            status: 'draft',
            total,
            amount_paid: 0,
            amount_due: total
          }
        ],
        opts
      );

      let insertedLines = [];
      if (computedLines.length > 0) {
        insertedLines = await DocumentLine.insertMany(
          computedLines.map((cl) => ({ ...cl, document_id: newDoc._id })),
          opts
        );
      }

      return formatDocument(newDoc, insertedLines);
    });

    res.status(201).json({ data: created });
  } catch (err) {
    console.error('Error creating document:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create document' } });
  }
});

// PUT /documents/:id
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Document not found' } });
  }

  const { contact_id, doc_date, due_date, reference, lines } = req.body;

  try {
    const outcome = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const existingQuery = Document.findById(id);
      if (session) existingQuery.session(session);
      const existing = await existingQuery;

      if (!existing) {
        return { status: 404, error: { code: 'NOT_FOUND', message: 'Document not found' } };
      }
      if (existing.status !== 'draft') {
        return { status: 400, error: { code: 'VALIDATION_ERROR', message: 'Only draft documents can be edited' } };
      }

      let contactName = existing.contact_name;
      let nextContactId = existing.contact_id;
      if (contact_id && mongoose.Types.ObjectId.isValid(contact_id)) {
        nextContactId = contact_id;
        const cQuery = Contact.findById(contact_id).select('name');
        if (session) cQuery.session(session);
        const cDoc = await cQuery;
        if (cDoc) contactName = cDoc.name;
      }

      let total = parseFloat(existing.total) || 0;
      if (lines && Array.isArray(lines)) {
        await DocumentLine.deleteMany({ document_id: existing._id }, opts);
        const resolved = await resolveLines(lines, session);
        total = resolved.total;
        if (resolved.computedLines.length > 0) {
          await DocumentLine.insertMany(
            resolved.computedLines.map((cl) => ({ ...cl, document_id: existing._id })),
            opts
          );
        }
      }

      const amountPaid = parseFloat(existing.amount_paid) || 0;
      await Document.findByIdAndUpdate(
        existing._id,
        {
          contact_id: nextContactId,
          contact_name: contactName,
          doc_date: doc_date || existing.doc_date,
          due_date: due_date || existing.due_date,
          reference: reference !== undefined ? reference : existing.reference,
          total,
          amount_due: total - amountPaid
        },
        opts
      );

      return { status: 200 };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }

    const updated = await fetchDocumentWithLines(id);
    res.json({ data: updated });
  } catch (err) {
    console.error('Error updating document:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to update document' } });
  }
});

// POST /documents/:id/confirm
router.post('/:id/confirm', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Document not found' } });
  }

  try {
    const outcome = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const docQuery = Document.findById(id);
      if (session) docQuery.session(session);
      const doc = await docQuery;

      if (!doc) {
        return { status: 404, error: { code: 'NOT_FOUND', message: 'Document not found' } };
      }
      if (doc.status !== 'draft') {
        return { status: 400, error: { code: 'VALIDATION_ERROR', message: 'Document is already confirmed or processed' } };
      }

      doc.status = 'confirmed';
      await doc.save(opts);

      let journalEntry = null;
      if (doc.doc_type === 'VENDOR_BILL' || doc.doc_type === 'CUSTOMER_INVOICE') {
        journalEntry = await postDocumentEntry(doc, session);
      }

      return {
        status: 200,
        data: {
          id: doc._id.toString(),
          status: 'confirmed',
          journal_entry_id: journalEntry ? journalEntry.id : null
        }
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    res.json({ data: outcome.data });
  } catch (err) {
    console.error('Error confirming document:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to confirm document' } });
  }
});

// POST /documents/:id/convert
router.post('/:id/convert', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Source document not found' } });
  }

  try {
    const sourceDoc = await fetchDocumentWithLines(id);
    if (!sourceDoc) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Source document not found' } });
    }

    let targetType = null;
    if (sourceDoc.doc_type === 'PO') targetType = 'VENDOR_BILL';
    else if (sourceDoc.doc_type === 'SO') targetType = 'CUSTOMER_INVOICE';

    if (!targetType) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Only PO or SO can be converted' } });
    }

    const newDocId = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const number = await generateDocNumber(targetType, session);
      const dateStr = new Date().toISOString().split('T')[0];
      const dueDateStr = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

      const [newDoc] = await Document.create(
        [
          {
            doc_type: targetType,
            number,
            contact_id: sourceDoc.contact_id,
            contact_name: sourceDoc.contact_name,
            source_document_id: sourceDoc.id,
            source_document_number: sourceDoc.number,
            doc_date: dateStr,
            due_date: dueDateStr,
            reference: sourceDoc.reference,
            status: 'draft',
            total: sourceDoc.total,
            amount_paid: 0,
            amount_due: sourceDoc.total
          }
        ],
        opts
      );

      if (sourceDoc.lines.length > 0) {
        await DocumentLine.insertMany(
          sourceDoc.lines.map((line) => ({
            document_id: newDoc._id,
            product_id: line.product_id || null,
            product_name: line.product_name,
            analytic_account_id: line.analytic_account_id || null,
            analytic_account_name: line.analytic_account_name,
            qty: line.qty,
            unit_price: line.unit_price,
            line_total: line.line_total
          })),
          opts
        );
      }

      return newDoc._id.toString();
    });

    const fullDoc = await fetchDocumentWithLines(newDocId);
    res.status(201).json({ data: fullDoc });
  } catch (err) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to convert document' } });
  }
});

module.exports = router;
