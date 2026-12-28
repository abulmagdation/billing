const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const app = require('./server');
const { User } = require('./auth');
const { prepareInvoice } = require('./invoices');
const { invoiceSections, displayDate } = require('../shared/invoice.mjs');

const item = (sectionId, name, date) => ({ sectionId, name, date, quantity: 3, price: 0.1, total: 999 });
const invoice = {
  patientId: '1234567890abcdef12345678',
  date: '2026-09-30',
  total: 0,
  paid: 0.3,
  remaining: 0,
  sections: [
    { id: 'a', title: ' Home  Care ' },
    { id: 'b', title: 'Equipment' },
    { id: 'c', title: 'home care' },
  ],
  services: [
    item('a', 'Later', '2026-09-23'),
    item('b', 'Equipment', '2026-09-01'),
    item('c', 'Visit', '2026-09-02'),
    item('a', 'Visit', '2026-09-02'),
  ],
};

test('merge matching titles, stable dates, preserve rows, compute exact amounts', () => {
  const result = prepareInvoice(invoice);
  assert.deepEqual(result.sections, [
    { id: 'a', title: 'Home Care' },
    { id: 'b', title: 'Equipment' },
  ]);
  assert.deepEqual(
    result.services.map((s) => s.name),
    ['Visit', 'Visit', 'Later', 'Equipment'],
  );
  assert.deepEqual(
    result.services.map((s) => s.sectionId),
    ['a', 'a', 'a', 'b'],
  );
  assert.equal(result.remaining, 0.9);
  assert.equal(result.total, 1.2);
  assert.equal(result.services[0].total, 0.3);
  assert.equal(invoice.services[0].total, 999);
});

test('legacy unassigned rows and invalid days stay visible once, invalid dates last', () => {
  const services = [
    item('x', 'Missing', null),
    item('legacy', 'Known', '2026-09-22'),
    item('y', 'Valid', '2026-09-05'),
    item('z', 'Invalid', '2026-02-30'),
  ];
  const result = invoiceSections({ sections: [{ id: 'legacy', title: 'Items' }], services }, 'Other');
  assert.equal(result.length, 2);
  assert.notEqual(result[0].id, result[1].id);
  assert.deepEqual(
    result[1].services.map((s) => s.name),
    ['Valid', 'Missing', 'Invalid'],
  );
  assert.equal(displayDate('2026-02-30', 'ar'), '—');
  assert.equal(displayDate('2026-09-05', 'ar', true), '05/09/2026');
  assert.equal(invoiceSections({ services })[0].services.length, 4);
  assert.equal(prepareInvoice({ ...invoice, sections: undefined }).services[0].name, 'Equipment');
});

test('reject invalid dates, sections, quantities, prices and overpayments', () => {
  for (const changes of [
    { date: '2026-02-30' },
    { paid: 2 },
    { paid: -1 },
    { paid: 0.003 },
    { services: [] },
    { sections: [...invoice.sections, { id: 'a', title: 'x' }] },
    { services: [null] },
    ...[
      { date: 'bad' },
      { sectionId: 'unknown' },
      { quantity: 1.2 },
      { price: -1 },
      { price: 0.125 },
      { name: ' ' },
    ].map((extra) => ({ services: [{ ...invoice.services[0], ...extra }, ...invoice.services.slice(1)] })),
  ])
    assert.throws(() => prepareInvoice({ ...invoice, ...changes }), TypeError);
});

test('HTTP session, legacy login, invoice create/update and logout without a live database', async (t) => {
  const user = new User({ username: 'tester', password: 'sample-password' });
  t.mock.method(user, 'save', async () => user);
  t.mock.method(User, 'findOne', async (query) => (query.username === user.username ? user : null));
  t.mock.method(User, 'findById', async (id) => (id === user.id ? user : null));
  t.mock.method(User, 'updateOne', async (query) => {
    assert.equal(query.token, user.token);
    user.token = undefined;
  });
  t.mock.method(mongoose.model('Patient'), 'exists', async () => true);
  const Invoice = mongoose.model('Invoice');
  t.mock.method(Invoice, 'create', async (payload) => new Invoice(payload));
  t.mock.method(Invoice, 'findOneAndUpdate', async (filter, update) => ({ ...filter, ...update.$set }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const request = async (path, body, token, method = body ? 'POST' : 'GET') => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      method,
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  for (const path of ['patients', 'invoices', 'reports']) assert.equal((await request(path)).status, 401);
  const credentials = { username: 'tester', password: 'sample-password' };
  assert.equal((await request('auth/login', { ...credentials, username: 'new' })).status, 401);
  assert.equal((await request('auth/login', { ...credentials, password: 'incorrect' })).status, 401);
  const first = await request('auth/login', credentials);
  assert.equal(first.status, 200);
  assert.equal(user.password, undefined);
  assert.ok(user.passwordHash);
  const {
    data: { token, userId },
  } = await request('auth/login', credentials);
  assert.notEqual(token, user.token);
  assert.equal((await request('auth/verify-token', first.data)).status, 401);
  assert.equal((await request('auth/verify-token', { token, userId }, token)).data.valid, true);
  assert.equal((await request('invoices', { ...invoice, paid: -1 }, token)).status, 400);
  const saved = await request('invoices', invoice, token);
  assert.equal(saved.status, 200);
  assert.equal(saved.data.services.length, 4);
  assert.equal(saved.data.sections.length, 2);
  const updated = await request('invoices/' + saved.data._id, { ...invoice, paid: 1 }, token, 'PUT');
  assert.equal(updated.data.remaining, 0.2);
  assert.equal(updated.data._id, saved.data._id);
  assert.equal((await request('auth/logout', { userId }, token)).status, 200);
  assert.equal((await request('invoices', invoice, token)).status, 401);
});
