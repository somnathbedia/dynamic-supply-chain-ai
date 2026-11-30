const crypto = require('crypto');
const readline = require('readline');
const { MongoClient } = require('mongodb');
require('dotenv').config();

const MONGO_URL = process.env.MONGO_URL;

if (!MONGO_URL) {
  console.error('Error: MONGO_URL not found in .env file!');
  process.exit(1);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return `${salt}$${hash}`;
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (q) => new Promise((resolve) => rl.question(q, resolve));

async function createAdmin() {
  console.log('=== Supply Chain AI: Create Admin Account ===');
  const usernameInput = (await ask('Enter Admin Username (default: admin): ')).trim();
  const passwordInput = (await ask('Enter Admin Password (default: admin123): ')).trim();
  rl.close();

  const username = usernameInput || 'admin';
  const password = passwordInput || 'admin123';

  const client = new MongoClient(MONGO_URL);
  try {
    await client.connect();
    const db = client.db('supply_chain_db');
    const adminsCollection = db.collection('admins');

    const hashed = hashPassword(password);
    const existing = await adminsCollection.findOne({ username });

    if (existing) {
      await adminsCollection.updateOne({ username }, { $set: { password_hash: hashed } });
      console.log(`Updated password for existing admin '${username}' successfully!`);
    } else {
      await adminsCollection.insertOne({
        username,
        password_hash: hashed,
        role: 'admin',
      });
      console.log(`Admin '${username}' created successfully!`);
    }
  } catch (err) {
    console.error('Database Error:', err.message);
  } finally {
    await client.close();
  }
}

createAdmin();
