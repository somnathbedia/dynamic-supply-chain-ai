const { MongoClient } = require('mongodb');
require('dotenv').config();

const MONGO_URL = process.env.MONGO_URL;

if (!MONGO_URL) {
  console.error('Error: MONGO_URL not found in .env file!');
  process.exit(1);
}

const defaultVendors = [
  { name: 'Mumbai Textiles & Co.', city: 'Mumbai', lat: 19.0760, lng: 72.8777 },
  { name: 'Chennai Electronics', city: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { name: 'Delhi Auto & Logistics', city: 'New Delhi', lat: 28.6139, lng: 77.2090 },
];

async function seedVendors() {
  const client = new MongoClient(MONGO_URL);
  try {
    await client.connect();
    const db = client.db('supply_chain_db');
    const vendorsCollection = db.collection('vendors');

    for (const v of defaultVendors) {
      const exists = await vendorsCollection.findOne({ name: v.name });
      if (!exists) {
        await vendorsCollection.insertOne(v);
        console.log(`Inserted vendor: ${v.name}`);
      } else {
        console.log(`Vendor already exists: ${v.name}`);
      }
    }
    console.log('Vendor seeding complete!');
  } catch (err) {
    console.error('Seeding Error:', err.message);
  } finally {
    await client.close();
  }
}

seedVendors();
