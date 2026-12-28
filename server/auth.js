const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const mongoose = require('mongoose');
const derive = promisify(scrypt);

const User = mongoose.model(
  'User',
  new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: String, // Legacy records, removed after a successful login.
    passwordHash: String,
    token: String,
    expiresAt: Date,
    deviceKey: String,
  }),
);

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const key = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  return salt + '.' + key.toString('hex');
}

async function matches(user, password) {
  if (!user.passwordHash) return user.password === password;
  const computed = await hashPassword(password, user.passwordHash.split('.')[0]);
  return (
    user.passwordHash.length === computed.length &&
    timingSafeEqual(Buffer.from(user.passwordHash), Buffer.from(computed))
  );
}

const digest = (token, deviceKey) =>
  createHash('sha256')
    .update(token + ':' + (deviceKey || ''))
    .digest('hex');
const unauthorized = (res) => res.status(401).json({ valid: false, error: 'يرجى تسجيل الدخول مجددًا' });

function mountAuth(app, users = User) {
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password)
      return unauthorized(res);
    const user = await users.findOne({ username });
    if (!user || !(await matches(user, password))) return unauthorized(res);
    if (!user.passwordHash) {
      user.passwordHash = await hashPassword(password);
      user.password = undefined;
    }
    const token = user._id + '.' + randomBytes(32).toString('hex');
    user.token = digest(token, user.deviceKey);
    user.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();
    res.json({ userId: user._id, token });
  });

  async function requireSession(req, res, next) {
    const token =
      req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1] ||
      (req.path === '/api/auth/verify-token' && req.body?.token);
    if (typeof token !== 'string' || !/^[a-f\d]{24}\.[a-f\d]{64}$/.test(token)) return unauthorized(res);
    const user = await users.findById(token.split('.')[0]);
    if (!user || !(user.expiresAt > new Date()) || user.token !== digest(token, user.deviceKey))
      return unauthorized(res);
    req.user = user;
    next();
  }

  app.post('/api/auth/verify-token', requireSession, (req, res) => {
    const header = req.get('authorization');
    if (req.body?.userId !== String(req.user._id) || (header && req.body.token !== header.slice(7)))
      return unauthorized(res);
    res.json({ valid: true, userId: req.user._id, username: req.user.username });
  });

  app.post('/api/auth/logout', requireSession, async (req, res) => {
    await users.updateOne(
      { _id: req.user._id, token: req.user.token },
      { $unset: { token: 1, expiresAt: 1 } },
    );
    res.json({ message: 'تم تسجيل الخروج بنجاح' });
  });

  app.use(['/api/patients', '/api/invoices', '/api/reports'], requireSession);
}

module.exports = { mountAuth, User, hashPassword };
