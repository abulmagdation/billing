const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });
const { mountWebsite } = require('./hosting');

const app = express();
app.use(express.json());
app.use(cors());

const { randomUUID } = require('node:crypto');
const { mountAuth } = require('./auth');
const { prepareInvoice, validDate } = require('./invoices');

const migrateOldInvoices = async () => {
  try {
    const InvoiceModel = mongoose.model('Invoice');
    const invoices = await InvoiceModel.find();
    console.log(`🔄 جاري فحص وترقية ${invoices.length} فاتورة قديمة...`);
    let updatedCount = 0;

    for (let index = 0; index < invoices.length; index++) {
      const inv = invoices[index];
      let needsSave = false;

      if (!inv.date || isNaN(Date.parse(inv.date))) {
        inv.date = inv._id.getTimestamp ? inv._id.getTimestamp().toISOString() : new Date().toISOString();
        needsSave = true;
      }

      if (!inv.invoiceId) {
        inv.invoiceId = 'INV-' + (1000 + index);
        needsSave = true;
      }

      if (typeof inv.notes !== 'string') {
        inv.notes = '';
        needsSave = true;
      }

      const total = Number(inv.total) || 0;
      const paid = Number(inv.paid) || 0;
      const calcRemaining = Math.max(0, total - paid);
      if (inv.total !== total || inv.paid !== paid || inv.remaining !== calcRemaining) {
        inv.total = total;
        inv.paid = paid;
        inv.remaining = calcRemaining;
        needsSave = true;
      }

      if (Array.isArray(inv.services)) {
        inv.services = inv.services.map((s, idx) => ({
          ...s,
          id: s.id || `srv_${idx}_${Date.now()}`,
          name: s.name || s.serviceName || 'بند / خدمة',
          quantity: Number(s.quantity) || 1,
          price: Number(s.price) || 0,
          total: Number(s.total) || ((Number(s.quantity) || 1) * (Number(s.price) || 0)),
          date: s.date && !isNaN(Date.parse(s.date)) ? s.date : inv.date
        }));
        needsSave = true;
      } else {
        inv.services = [];
        needsSave = true;
      }

      if (needsSave) {
        await inv.save();
        updatedCount++;
      }
    }
    console.log(`✅ اكتمل تحديث ${updatedCount} فاتورة قديمة بنجاح!`);
  } catch (err) {
    console.error('❌ خطأ أثناء ترقية الفواتير القديمة:', err);
  }
};

mongoose.connection.once('open', () => {
  if (process.env.RUN_INVOICE_MIGRATION === 'true') setTimeout(migrateOldInvoices, 2000);
});

// ================= النماذج (Models) =================
const PatientSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ['patient', 'entity'], default: 'patient' },
  createdAt: { type: String, default: () => new Date().toLocaleDateString('ar-EG') }
});
const Patient = mongoose.model('Patient', PatientSchema);

const InvoiceSchema = new mongoose.Schema({
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient' },
  invoiceId: { type: String },
  date: String,
  services: Array,
  sections: { type: [{ id: String, title: String, _id: false }], default: undefined },
  total: Number,
  paid: Number,
  remaining: Number,
  notes: { type: String, default: '' }
});
const Invoice = mongoose.model('Invoice', InvoiceSchema);

const ReportSchema = new mongoose.Schema({
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient' },
  date: { type: String },
  content: { type: String },
  createdAt: { type: String, default: () => new Date().toISOString() }
});
const Report = mongoose.model('Report', ReportSchema);

// ================= المسارات (Routes) =================

mountAuth(app);

function pageOptions(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  return { skip: (page - 1) * limit, limit };
}

function searchName(search) {
  if (typeof search !== 'string' || !search) return null;
  return new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

app.param('id', checkId);
app.param('patientId', checkId);
function checkId(_req, res, next, id) {
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(400).json({ error: 'Invalid ID / معرف غير صحيح' });
  next();
}

// 2. إضافة والبحث عن المرضى
app.post('/api/patients', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const type = req.body?.type || 'patient';
  if (!name || !['patient', 'entity'].includes(type)) return res.status(400).json({ error: 'Invalid patient / بيانات غير صحيحة' });
  const newPatient = new Patient({ name, type });
  await newPatient.save();
  res.json(newPatient);
});

app.get('/api/patients', async (req, res) => {
  const { skip, limit } = pageOptions(req.query);
  const search = searchName(req.query.search);
  const query = search ? { name: search } : {};
  if (['patient', 'entity'].includes(req.query.filter)) query.type = req.query.filter;
  const patients = await Patient.find(query).sort({ _id: -1 }).skip(skip).limit(limit);
  res.json(patients);
});

app.put('/api/patients/:id', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const type = req.body?.type;
  if (!name || !['patient', 'entity'].includes(type)) return res.status(400).json({ error: 'Name and valid type required / الاسم ونوع الملف مطلوبان' });
  const patient = await Patient.findByIdAndUpdate(req.params.id, { $set: { name, type } }, { new: true, runValidators: true });
  if (!patient) return res.status(404).json({ error: 'Patient not found / الملف غير موجود' });
  res.json(patient);
});

// 3. الفواتير (إضافة، جلب، تعديل، حذف)
async function saveInvoice(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.body?.patientId))
    return res.status(400).json({ error: 'Invalid patient / ملف غير صحيح' });
  let payload;
  try {
    payload = prepareInvoice(req.body);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return res.status(400).json({ error: error.message });
  }
  if (!await Patient.exists({ _id: payload.patientId }))
    return res.status(404).json({ error: 'Patient not found / الملف غير موجود' });
  if (req.params.id) {
    const invoice = await Invoice.findOneAndUpdate(
      { _id: req.params.id, patientId: payload.patientId },
      { $set: payload }, { new: true, runValidators: true });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    return res.json(invoice);
  }
  payload.invoiceId = 'INV-' + randomUUID().slice(0, 8).toUpperCase();
  res.json(await Invoice.create(payload));
}

app.post('/api/invoices', saveInvoice);
app.put('/api/invoices/:id', saveInvoice);

app.get('/api/invoices/:patientId', async (req, res) => {
  const invoices = await Invoice.find({ patientId: req.params.patientId }).sort({ _id: -1 });
  res.json(invoices);
});

app.get('/api/invoices', async (req, res) => {
  const { skip, limit } = pageOptions(req.query);
  const search = searchName(req.query.search);
  const query = {};
  if (search) {
    const patientIds = await Patient.find({ name: search }).distinct('_id');
    query.$or = [{ invoiceId: search }, { patientId: { $in: patientIds } }];
  }
  if (req.query.filter === 'paid') query.remaining = { $lte: 0 };
  if (req.query.filter === 'due') query.remaining = { $gt: 0 };
  const invoices = await Invoice.find(query).sort({ _id: -1 }).skip(skip).limit(limit).populate('patientId');
  res.json(invoices);
});

app.delete('/api/invoices/:id', async (req, res) => {
  await Invoice.findByIdAndDelete(req.params.id);
  res.json({ message: 'تم الحذف' });
});

// Maintenance is available only via RUN_INVOICE_MIGRATION on the server.
async function saveReport(req, res) {
  const { patientId, date, content } = req.body || {};
  if (!mongoose.isObjectIdOrHexString(patientId) || !validDate(date) || typeof content !== 'string' || !content.trim())
    return res.status(400).json({ error: 'Invalid report / بيانات التقرير غير صحيحة' });
  if (!await Patient.exists({ _id: patientId })) return res.status(404).json({ error: 'Patient not found' });
  const report = req.params.id
    ? await Report.findOneAndUpdate({ _id: req.params.id, patientId }, { $set: { date, content } }, { new: true })
    : await Report.create({ patientId, date, content });
  if (!report) return res.status(404).json({ error: 'Report not found' });
  res.json(report);
}

app.post('/api/reports', saveReport);
app.put('/api/reports/:id', saveReport);

app.get('/api/reports/:patientId', async (req, res) => {
  const reports = await Report.find({ patientId: req.params.patientId }).sort({ _id: -1 });
  res.json(reports);
});

app.get('/api/reports', async (req, res) => {
  const { skip, limit } = pageOptions(req.query);
  const search = searchName(req.query.search);
  const query = {};
  if (search) {
    const patientIds = await Patient.find({ name: search }).distinct('_id');
    query.$or = [{ content: search }, { patientId: { $in: patientIds } }];
  }
  const reports = await Report.find(query).sort({ _id: -1 }).skip(skip).limit(limit).populate('patientId');
  res.json(reports);
});

app.delete('/api/reports/:id', async (req, res) => {
  await Report.findByIdAndDelete(req.params.id);
  res.json({ message: 'تم الحذف' });
});

app.use('/api', (error, _req, res, _next) => {
  const status = error.status === 413 ? 413 : error.status === 400 || error.name === 'ValidationError' ? 400 : 500;
  res.status(status).json({ error: status === 500 ? 'Server error / خطأ في السيرفر' : 'Invalid request / بيانات غير صحيحة' });
});
mountWebsite(app);

async function start() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required.');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const port = process.env.PORT || 5000;
  const httpServer = app.listen(port, '0.0.0.0', () => console.log('RetalCare listening on port ' + port));
  process.on('SIGTERM', () => {
    httpServer.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  });
}

if (require.main === module) {
  start().catch(() => {
    console.error('Startup failed. Check MONGO_URI and network access.');
    process.exit(1);
  });
}
module.exports = app;
