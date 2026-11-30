const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { MongoClient, ObjectId } = require('mongodb');
const Groq = require('groq-sdk');
require('dotenv').config();

const PORT = process.env.PORT || 8000;
const MONGO_URL = process.env.MONGO_URL;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const WEATHER_API_KEY = process.env.WEATHER_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET || 'supply_chain_ai_secret_key_2026';

const app = express();
app.use(cors());
app.use(express.json());

const groqClient = new Groq({ apiKey: GROQ_API_KEY });

// MongoDB collections
let db, inventoryCol, fleetCol, locationsCol, shipmentsCol, vendorsCol, adminsCol;

async function connectDB() {
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  db = client.db('supply_chain_db');
  inventoryCol = db.collection('inventory');
  fleetCol = db.collection('fleet');
  locationsCol = db.collection('locations');
  shipmentsCol = db.collection('shipments');
  vendorsCol = db.collection('vendors');
  adminsCol = db.collection('admins');
  console.log('Connected to MongoDB Atlas (supply_chain_db)');
}

// ==================== AUTH HELPERS (Built-in Node crypto JWT) ====================
function verifyPassword(password, storedHash) {
  try {
    const [salt, pwdHash] = storedHash.split('$');
    const computed = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(pwdHash, 'hex'));
  } catch {
    return false;
  }
}

function b64urlEncode(str) {
  return Buffer.from(str).toString('base64url');
}

function b64urlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf-8');
}

function createJwtToken(username, expiresInSec = 86400) {
  const header = b64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64urlEncode(JSON.stringify({
    sub: username,
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + expiresInSec,
  }));
  const signingInput = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(signingInput).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function decodeJwtToken(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(`${headerB64}.${payloadB64}`).digest('base64url');
    if (sigB64 !== expectedSig) return null;
    const payload = JSON.parse(b64urlDecode(payloadB64));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function verifyAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ detail: 'Admin authentication required.' });
  }
  const token = authHeader.split(' ')[1];
  const payload = decodeJwtToken(token);
  if (!payload) {
    return res.status(401).json({ detail: 'Invalid or expired session. Please log in again.' });
  }
  req.admin = payload;
  next();
}

// ==================== HELPER FUNCTIONS ====================
async function fetchLiveWeather(lat, lon) {
  if (!WEATHER_API_KEY) return '25°C, clear sky';
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.weather && data.main) {
      return `${data.main.temp}°C, ${data.weather[0].description}`;
    }
    return 'Unknown Weather';
  } catch (err) {
    console.error('Weather Fetch Error:', err.message);
    return 'Unknown Weather';
  }
}

// ==================== AUTH ENDPOINTS ====================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const admin = await adminsCol.findOne({ username });
    if (!admin || !verifyPassword(password, admin.password_hash || '')) {
      return res.status(401).json({ detail: 'Invalid username or password.' });
    }
    const token = createJwtToken(admin.username);
    res.json({ token, username: admin.username, message: 'Login successful!' });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get('/api/auth/me', verifyAdmin, (req, res) => {
  res.json({ authenticated: true, username: req.admin.sub });
});

// ==================== PUBLIC ENDPOINTS (Landing Page) ====================
app.get('/', (req, res) => {
  res.json({ message: 'Supply Chain AI Node.js Backend is running!' });
});

app.get('/api/locations', async (req, res) => {
  const locs = await locationsCol.find().toArray();
  res.json(locs.map((l) => ({ ...l, _id: l._id.toString() })));
});

app.get('/api/vendors', async (req, res) => {
  const vendors = await vendorsCol.find().toArray();
  res.json(vendors.map((v) => ({ ...v, _id: v._id.toString() })));
});

// ==================== PROTECTED ADMIN ENDPOINTS ====================
app.post('/api/vendors', verifyAdmin, async (req, res) => {
  const { name, city, lat, lng } = req.body;
  const exists = await vendorsCol.findOne({ name });
  if (exists) return res.json({ error: `Vendor '${name}' already exists!` });

  await vendorsCol.insertOne({ name, city, lat: Number(lat), lng: Number(lng) });
  res.json({ message: `Manufacturer '${name}' (${city}) added successfully!` });
});

app.get('/api/inventory', verifyAdmin, async (req, res) => {
  const items = await inventoryCol.find().toArray();
  const formatted = items.map((item) => {
    const minLimit = item.min_threshold ?? 50;
    return {
      ...item,
      _id: item._id.toString(),
      status: (item.stock ?? 0) < minLimit ? 'Low Stock' : 'Normal',
    };
  });
  res.json(formatted);
});

app.post('/api/inventory', verifyAdmin, async (req, res) => {
  const { name, stock = 0, max_capacity = 200, min_threshold = 50, vendor = 'Unknown' } = req.body;
  const computedStatus = Number(stock) < Number(min_threshold) ? 'Low Stock' : 'Normal';
  await inventoryCol.insertOne({
    name,
    stock: Number(stock),
    status: computedStatus,
    max_capacity: Number(max_capacity),
    min_threshold: Number(min_threshold),
    vendor,
  });
  res.json({ message: `${name} added successfully!` });
});

app.put('/api/inventory/capacity', verifyAdmin, async (req, res) => {
  const { name, max_capacity, min_threshold } = req.body;
  const item = await inventoryCol.findOne({ name });
  const newStatus = item && (item.stock ?? 0) < Number(min_threshold) ? 'Low Stock' : 'Normal';

  await inventoryCol.updateOne(
    { name },
    { $set: { max_capacity: Number(max_capacity), min_threshold: Number(min_threshold), status: newStatus } }
  );
  res.json({ message: `Limits updated for ${name}!` });
});

app.delete('/api/inventory/:item_id', verifyAdmin, async (req, res) => {
  try {
    await inventoryCol.deleteOne({ _id: new ObjectId(req.params.item_id) });
    res.json({ message: 'Product deleted successfully!' });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.put('/api/inventory/:item_id/deduct', verifyAdmin, async (req, res) => {
  try {
    const { quantity } = req.body;
    const item = await inventoryCol.findOne({ _id: new ObjectId(req.params.item_id) });
    if (!item) return res.json({ error: 'Product not found!' });

    const newStock = item.stock - Number(quantity);
    if (newStock < 0) return res.json({ error: 'Not enough stock available!' });

    const minLimit = item.min_threshold ?? 50;
    const newStatus = newStock < minLimit ? 'Low Stock' : 'Normal';

    await inventoryCol.updateOne(
      { _id: new ObjectId(req.params.item_id) },
      { $set: { stock: newStock, status: newStatus } }
    );
    res.json({ message: `Stock deducted by ${quantity}. New stock: ${newStock}` });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.get('/api/fleet', verifyAdmin, async (req, res) => {
  const trucks = await fleetCol.find().toArray();
  res.json(trucks.map((t) => ({ ...t, _id: t._id.toString() })));
});

app.post('/api/trucks', verifyAdmin, async (req, res) => {
  const { truck_id, capacity = 'Large' } = req.body;
  const exists = await fleetCol.findOne({ truck_id });
  if (exists) return res.json({ error: `Truck ${truck_id} already exists!` });

  await fleetCol.insertOne({ truck_id, capacity });
  res.json({ message: `Truck ${truck_id} registered!` });
});

app.post('/api/locations', verifyAdmin, async (req, res) => {
  const { lat, lng, name = 'Unknown Location' } = req.body;
  await locationsCol.updateOne(
    { type: 'warehouse' },
    { $set: { type: 'warehouse', lat: Number(lat), lng: Number(lng), name } },
    { upsert: true }
  );
  res.json({ message: `Warehouse location updated to ${name}!` });
});

app.get('/api/shipments', verifyAdmin, async (req, res) => {
  const shipments = await shipmentsCol.find().toArray();
  res.json(shipments.map((s) => ({ ...s, _id: s._id.toString() })));
});

app.put('/api/shipments/deliver/:truck_id', verifyAdmin, async (req, res) => {
  const { truck_id } = req.params;
  await shipmentsCol.updateMany(
    { truck_id, delivery_status: 'In Transit' },
    { $set: { delivery_status: 'Delivered ✅' } }
  );
  res.json({ message: `Truck ${truck_id} marked as delivered!` });
});

// ==================== AI DECISION ENGINE (ADMIN ONLY) ====================
app.get('/api/ai-action', verifyAdmin, async (req, res) => {
  try {
    const allTrucks = (await fleetCol.find().toArray()).map((t) => t.truck_id);
    const busyTrucksData = await shipmentsCol.find({ delivery_status: 'In Transit' }).toArray();
    const busyTrucks = busyTrucksData.map((s) => s.truck_id);
    const idleTrucks = allTrucks.filter((t) => !busyTrucks.includes(t));

    if (idleTrucks.length === 0) {
      return res.json({ decision: 'Order paused. No idle trucks available.', system_updated: false });
    }

    const inTransitItems = busyTrucksData
      .filter((s) => s.assigned_items && s.assigned_items.includes('x '))
      .map((s) => s.assigned_items.split('x ')[1]);

    const warehouseLoc = await locationsCol.findOne({ type: 'warehouse' });
    const warehouseName = warehouseLoc?.name || 'Main Warehouse';
    const wWeather = warehouseLoc ? await fetchLiveWeather(warehouseLoc.lat, warehouseLoc.lng) : 'Unknown';

    const allVendors = await vendorsCol.find().toArray();
    const vendorWeathers = await Promise.all(
      allVendors.map(async (v) => `${v.name} (${v.city}): ${await fetchLiveWeather(v.lat, v.lng)}`)
    );
    const weatherInfo = `Warehouse (${warehouseName}): ${wWeather} | Vendors: ${vendorWeathers.join(', ')}`;

    const inventoryItems = await inventoryCol.find().toArray();
    if (inventoryItems.length === 0) {
      return res.json({ decision: 'No products in inventory yet. Add products from Admin Panel.', system_updated: false });
    }

    const stockInfo = inventoryItems
      .map((item) => `${item.name}: ${item.stock} (Min: ${item.min_threshold ?? 50}, Max: ${item.max_capacity ?? 200}, Vendor: ${item.vendor || 'Unknown'})`)
      .join(', ');

    const prompt = `
You are an AI Supply Chain Manager.
Current Stock: ${stockInfo}.
Live Weather: ${weatherInfo}
Items Currently In Transit: ${inTransitItems.length ? [...new Set(inTransitItems)].join(', ') : 'None'}.

CRITICAL RULES:
1. NEVER order a product if its Current Stock is EQUAL TO or ABOVE its 'Min' threshold. (Output item: null)
2. ONLY order a product if its Current Stock is strictly BELOW its 'Min' threshold.
3. Analyze Live Weather to prioritize critical items.
4. If ordering, the 'qty' MUST be exactly ('Max' - 'Current Stock'). Do not overfill.
5. If a product is already 'In Transit', DO NOT order it again.

Output valid JSON only:
{
  "log_message": "Explain why you ordered based on weather/stock and mention the Vendor name.",
  "route_status": "normal",
  "order": {"item": "ProductName or null", "qty": 0},
  "truck_id": "${idleTrucks[0]}"
}
`;

    const completion = await groqClient.chat.completions.create({
      model: 'openai/gpt-oss-20b',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
    });

    const aiData = JSON.parse(completion.choices[0].message.content);

    if (aiData.order && aiData.order.item) {
      const itemName = aiData.order.item;
      let qty = parseInt(aiData.order.qty, 10) || 0;

      // ================= SYSTEM GUARDRAILS =================
      if (inTransitItems.includes(itemName)) {
        return res.json({ decision: `🛡️ System Blocked: AI tried to double-order '${itemName}', but it's already In Transit.`, system_updated: false });
      }

      const itemDoc = await inventoryCol.findOne({ name: itemName });
      if (!itemDoc) {
        return res.json({ decision: `🛡️ System Blocked: AI ordered unknown product '${itemName}'.`, system_updated: false });
      }

      const currentStock = itemDoc.stock ?? 0;
      const maxCap = itemDoc.max_capacity ?? 200;
      const minThresh = itemDoc.min_threshold ?? 50;

      if (currentStock >= minThresh) {
        return res.json({ decision: `🛡️ System Blocked: AI tried to order '${itemName}', but stock (${currentStock}) is above minimum threshold (${minThresh}).`, system_updated: false });
      }

      if (currentStock + qty > maxCap || qty <= 0) {
        qty = maxCap - currentStock;
        if (qty <= 0) {
          return res.json({ decision: `🛡️ System Blocked: Stock for '${itemName}' is already full.`, system_updated: false });
        }
      }
      // =====================================================

      let vendorName = itemDoc.vendor || 'Unknown';
      let vendorDoc = await vendorsCol.findOne({ name: vendorName });

      // Auto-fallback if vendor is missing or Unknown
      if (!vendorDoc) {
        vendorDoc = await vendorsCol.findOne();
        if (vendorDoc) {
          vendorName = vendorDoc.name;
          await inventoryCol.updateOne({ name: itemName }, { $set: { vendor: vendorName } });
        }
      }

      let distanceStr = 'Calculating...';
      if (warehouseLoc && vendorDoc) {
        try {
          const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${vendorDoc.lng},${vendorDoc.lat};${warehouseLoc.lng},${warehouseLoc.lat}?overview=false`;
          const osrmRes = await fetch(osrmUrl);
          const routeData = await osrmRes.json();
          if (routeData.routes && routeData.routes.length > 0) {
            distanceStr = `${(routeData.routes[0].distance / 1000).toFixed(1)} km`;
          }
        } catch (err) {
          console.error('Distance Fetch Error:', err.message);
          distanceStr = 'Route Estimated';
        }
      }

      const newStock = currentStock + qty;
      const newStatus = newStock >= minThresh ? 'Normal' : 'Low Stock';
      await inventoryCol.updateOne({ name: itemName }, { $set: { stock: newStock, status: newStatus } });

      const assignedTruck = aiData.truck_id || idleTrucks[0];
      await shipmentsCol.insertOne({
        truck_id: assignedTruck,
        assigned_items: `${qty}x ${itemName}`,
        route_status: 'normal',
        delivery_status: 'In Transit',
        distance: distanceStr,
        source_vendor: vendorName,
      });

      return res.json({
        decision: aiData.log_message || 'Order placed autonomously.',
        system_updated: true,
        order_details: {
          item: itemName,
          qty,
          truck_id: assignedTruck,
          vendor: vendorName,
          distance: distanceStr,
          reason: aiData.log_message || '',
        },
      });
    } else {
      return res.json({
        decision: `${aiData.log_message || 'All stock levels are healthy.'} (No trucks dispatched.)`,
        system_updated: false,
      });
    }
  } catch (err) {
    console.error('AI Error:', err.message);
    if (String(err.message).includes('429') || String(err.message).toLowerCase().includes('rate_limit')) {
      return res.json({ decision: '⚠️ Groq Rate Limit Reached. Please wait a minute.', system_updated: false });
    }
    res.json({ decision: 'AI processing error. Check backend logs.', system_updated: false });
  }
});

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Server running on http://127.0.0.1:${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
