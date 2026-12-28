const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const mongoose = require('mongoose');
const { User, hashPassword } = require('./auth');
require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

async function createUser() {
  const username = process.argv[2]?.trim();
  if (!username || !process.stdin.isTTY)
    throw new Error('Run npm run create-user -- username in a terminal.');
  const prompt = createInterface({
    input: process.stdin,
    output: new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    }),
    terminal: true,
  });
  let password;
  try {
    console.log('Enter password (hidden)');
    password = await prompt.question('');
    console.log('Repeat password (hidden)');
    if (!password || password !== (await prompt.question('')))
      throw new Error('Invalid or mismatched passwords.');
  } finally {
    prompt.close();
  }
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await User.init();
  await User.create({ username, passwordHash: await hashPassword(password) });
  console.log('Account created.');
}

createUser()
  .catch((error) => {
    console.error(
      error.code === 11000
        ? 'Account already exists.'
        : error.constructor === Error && !mongoose.connection.readyState
          ? error.message
          : 'Could not create account.',
    );
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
