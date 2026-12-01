const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const { MongoClient, ObjectId } = require("mongodb");
const Groq = require("groq-sdk");
require("dotenv").config();

const PORT = process.env.PORT || 8000;
const MONGO_URL = process.env.MONGO_URL;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const WEATHER_API_KEY = process.env.WEATHER_API_KEY;
const NEWS_API_KEY = process.env.NEWS_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET || "supply_chain_ai_secret_key_2026";

const app = express();

// ==================== CORS CONFIGURATION ====================
app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);

app.use(express.json());

// Agent 1 Client (Operations & Restocking)
const groqClient = new Groq({ apiKey: GROQ_API_KEY });

// Agent 2 Client (Global News & Market Trends - Optional separate key with fallback)
const trendsGroqClient = new Groq({
  apiKey: process.env.GROQ_TRENDS_API_KEY || GROQ_API_KEY,
});

let db,
  inventoryCol,
  fleetCol,
  locationsCol,
  shipmentsCol,
  vendorsCol,
  adminsCol,
  pendingOrdersCol,
  marketLogsCol,
  settingsCol;

async function connectDB() {
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  db = client.db("supply_chain_db");
  inventoryCol = db.collection("inventory");
  fleetCol = db.collection("fleet");
  locationsCol = db.collection("locations");
  shipmentsCol = db.collection("shipments");
  vendorsCol = db.collection("vendors");
  adminsCol = db.collection("admins");
  pendingOrdersCol = db.collection("pending_orders");
  marketLogsCol = db.collection("market_logs");
  settingsCol = db.collection("settings");
  console.log("Connected to MongoDB Atlas (supply_chain_db)");
}

// ==================== DYNAMIC LOGISTICS RATE HELPER ====================
async function getCostPerKm() {
  const config = await settingsCol.findOne({ key: "logistics_config" });
  return config?.cost_per_km ? Number(config.cost_per_km) : 22;
}

// ==================== AUTH HELPERS ====================
function verifyPassword(password, storedHash) {
  try {
    const [salt, pwdHash] = storedHash.split("$");
    const computed = crypto
      .pbkdf2Sync(password, salt, 100000, 32, "sha256")
      .toString("hex");
    return crypto.timingSafeEqual(
      Buffer.from(computed, "hex"),
      Buffer.from(pwdHash, "hex"),
    );
  } catch {
    return false;
  }
}

function b64urlEncode(str) {
  return Buffer.from(str).toString("base64url");
}

function b64urlDecode(str) {
  return Buffer.from(str, "base64url").toString("utf-8");
}

function createJwtToken(username, expiresInSec = 86400) {
  const header = b64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64urlEncode(
    JSON.stringify({
      sub: username,
      role: "admin",
      exp: Math.floor(Date.now() / 1000) + expiresInSec,
    }),
  );
  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(signingInput)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function decodeJwtToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac("sha256", JWT_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest("base64url");
    if (sigB64 !== expectedSig) return null;
    const payload = JSON.parse(b64urlDecode(payloadB64));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000))
      return null;
    return payload;
  } catch {
    return null;
  }
}

function verifyAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ detail: "Admin authentication required." });
  }
  const token = authHeader.split(" ")[1];
  const payload = decodeJwtToken(token);
  if (!payload) {
    return res
      .status(401)
      .json({ detail: "Invalid or expired session. Please log in again." });
  }
  req.admin = payload;
  next();
}

async function fetchLiveWeather(lat, lon) {
  if (!WEATHER_API_KEY) return "25°C, clear sky";
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.weather && data.main) {
      return `${data.main.temp}°C, ${data.weather[0].description}`;
    }
    return "Unknown Weather";
  } catch {
    return "Unknown Weather";
  }
}

// Haversine Road-Distance Fallback (1.3x highway curvature factor)
function calculateFallbackRoadKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const straightKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(straightKm * 1.3 * 10) / 10;
}

// ==================== AGENT 1: REUSABLE AI ENGINE (ZERO-COST PRE-CHECK) ====================
async function runAiEvaluation() {
  try {
    const allTrucks = (await fleetCol.find().toArray()).map((t) => t.truck_id);
    const busyTrucksData = await shipmentsCol
      .find({ delivery_status: "In Transit" })
      .toArray();
    const pendingOrdersData = await pendingOrdersCol.find().toArray();

    const busyTrucks = [
      ...busyTrucksData.map((s) => s.truck_id),
      ...pendingOrdersData.map((p) => p.truck_id),
    ];
    const idleTrucks = allTrucks.filter((t) => !busyTrucks.includes(t));

    if (idleTrucks.length === 0) {
      return {
        decision: "Order paused. No idle trucks available.",
        pending_created: false,
      };
    }

    const inTransitOrPendingItems = [
      ...busyTrucksData
        .filter((s) => s.assigned_items?.includes("x "))
        .map((s) => s.assigned_items.split("x ")[1]),
      ...pendingOrdersData.map((p) => p.item),
    ];

    const inventoryItems = await inventoryCol.find().toArray();
    if (inventoryItems.length === 0) {
      return {
        decision: "No products in inventory yet.",
        pending_created: false,
      };
    }

    // ZERO-COST PRE-CHECK: Agar koi eligible low-stock item nahi hai, toh LLM call mat karo
    const eligibleLowStock = inventoryItems.filter((item) => {
      const isLow = (item.stock ?? 0) < (item.min_threshold ?? 50);
      const alreadyHandled = inTransitOrPendingItems.includes(item.name);
      return isLow && !alreadyHandled;
    });

    if (eligibleLowStock.length === 0) {
      return {
        decision:
          "✅ All stock levels are healthy (or already queued/in-transit). 0 LLM calls used.",
        pending_created: false,
      };
    }

    const warehouseLoc = await locationsCol.findOne({ type: "warehouse" });
    const warehouseName = warehouseLoc?.name || "Main Warehouse";
    const wWeather = warehouseLoc
      ? await fetchLiveWeather(warehouseLoc.lat, warehouseLoc.lng)
      : "Unknown";

    const allVendors = await vendorsCol.find().toArray();
    const vendorWeathers = await Promise.all(
      allVendors.map(
        async (v) =>
          `${v.name} (${v.city}): ${await fetchLiveWeather(v.lat, v.lng)}`,
      ),
    );
    const weatherInfo = `Warehouse (${warehouseName}): ${wWeather} | Vendors: ${vendorWeathers.join(", ")}`;

    const stockInfo = inventoryItems
      .map(
        (item) =>
          `${item.name}: ${item.stock} (Min: ${item.min_threshold ?? 50}, Max: ${item.max_capacity ?? 200}, Vendor: ${item.vendor || "Unknown"})`,
      )
      .join(", ");

    const prompt = `
You are an AI Supply Chain Manager.
Current Stock: ${stockInfo}.
Live Weather: ${weatherInfo}
Items Already In Transit or Pending Approval: ${inTransitOrPendingItems.length ? [...new Set(inTransitOrPendingItems)].join(", ") : "None"}.

CRITICAL RULES:
1. NEVER order a product if its Current Stock is EQUAL TO or ABOVE its 'Min' threshold. (Output item: null)
2. ONLY order a product if its Current Stock is strictly BELOW its 'Min' threshold.
3. If a product is already In Transit or Pending Approval, DO NOT order it again.
4. If ordering, 'qty' MUST be ('Max' - 'Current Stock').

Output valid JSON only:
{
  "log_message": "Explain why you proposed this order based on weather/stock and mention the Vendor name.",
  "order": {"item": "ProductName or null", "qty": 0},
  "truck_id": "${idleTrucks[0]}"
}
`;

    const completion = await groqClient.chat.completions.create({
      model: "openai/gpt-oss-20b",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "Respond ONLY with a valid raw JSON object. No markdown or extra text.",
        },
        { role: "user", content: prompt },
      ],
    });

    const rawText = completion.choices[0].message.content || "{}";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const aiData = JSON.parse(jsonMatch ? jsonMatch[0] : "{}");

    if (aiData.order && aiData.order.item) {
      const itemName = aiData.order.item;
      let qty = parseInt(aiData.order.qty, 10) || 0;

      if (inTransitOrPendingItems.includes(itemName)) {
        return {
          decision: `🛡️ System Blocked: '${itemName}' is already In Transit or Pending Approval.`,
          pending_created: false,
        };
      }

      const itemDoc = await inventoryCol.findOne({ name: itemName });
      if (!itemDoc)
        return {
          decision: `🛡️ System Blocked: Unknown product '${itemName}'.`,
          pending_created: false,
        };

      const currentStock = itemDoc.stock ?? 0;
      const maxCap = itemDoc.max_capacity ?? 200;
      const minThresh = itemDoc.min_threshold ?? 50;

      if (currentStock >= minThresh) {
        return {
          decision: `🛡️ System Blocked: '${itemName}' stock (${currentStock}) is above Min (${minThresh}).`,
          pending_created: false,
        };
      }

      if (currentStock + qty > maxCap || qty <= 0) {
        qty = maxCap - currentStock;
        if (qty <= 0)
          return {
            decision: `🛡️ System Blocked: '${itemName}' is already full.`,
            pending_created: false,
          };
      }

      let vendorName = itemDoc.vendor || "Unknown";
      let vendorDoc = await vendorsCol.findOne({ name: vendorName });
      if (!vendorDoc) {
        vendorDoc = await vendorsCol.findOne();
        if (vendorDoc) {
          vendorName = vendorDoc.name;
          await inventoryCol.updateOne(
            { name: itemName },
            { $set: { vendor: vendorName } },
          );
        }
      }

      const globalCostPerKm = await getCostPerKm();
      const activeCostPerKm =
        Number(vendorDoc?.cost_per_km) > 0
          ? Number(vendorDoc.cost_per_km)
          : globalCostPerKm;

      let distanceStr = "Estimated";
      let tripCost = 0;

      if (warehouseLoc && vendorDoc) {
        let km = 0;
        try {
          const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${vendorDoc.lng},${vendorDoc.lat};${warehouseLoc.lng},${warehouseLoc.lat}?overview=false`;
          const osrmRes = await fetch(osrmUrl, {
            headers: { "User-Agent": "SupplyChainAI-App/1.0" },
            signal: AbortSignal.timeout(5000),
          });
          const routeData = await osrmRes.json();
          if (routeData.routes && routeData.routes.length > 0) {
            km = routeData.routes[0].distance / 1000;
          }
        } catch (err) {
          console.warn(
            "OSRM unavailable on cloud IP, using Haversine fallback:",
            err.message,
          );
        }

        if (!km || km <= 0) {
          km = calculateFallbackRoadKm(
            Number(vendorDoc.lat),
            Number(vendorDoc.lng),
            Number(warehouseLoc.lat),
            Number(warehouseLoc.lng),
          );
        }

        distanceStr = `${km.toFixed(1)} km`;
        tripCost = Math.round(km * activeCostPerKm);
      }

      // Procurement (Goods) Cost + Transport Cost = Total Cost
      const unitCost = Number(itemDoc.unit_cost) || 0;
      const goodsCost = qty * unitCost;
      const totalCost = goodsCost + tripCost;

      const assignedTruck = aiData.truck_id || idleTrucks[0];
      const pendingOrder = {
        item: itemName,
        qty,
        unit_cost: unitCost,
        goods_cost: goodsCost,
        truck_id: assignedTruck,
        vendor: vendorName,
        distance: distanceStr,
        trip_cost: tripCost,
        total_cost: totalCost,
        reason: aiData.log_message || "Low stock detected by AI.",
        created_at: new Date(),
      };

      await pendingOrdersCol.insertOne(pendingOrder);

      return {
        decision: `⏳ Queued for Admin Approval: ${qty}x ${itemName} from ${vendorName} (${distanceStr}, Total Est. ₹${totalCost.toLocaleString("en-IN")}).`,
        pending_created: true,
        order_details: pendingOrder,
      };
    }

    return {
      decision: `${aiData.log_message || "All stock levels are healthy."} (No orders queued.)`,
      pending_created: false,
    };
  } catch (err) {
    console.error("AI Error:", err.message);
    return {
      decision: "AI processing error. Check backend logs.",
      pending_created: false,
    };
  }
}

// ==================== AUTH & PUBLIC ENDPOINTS ====================
app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password, turnstileToken } = req.body;

    // 1. Cloudflare Turnstile Bot Verification (Active when TURNSTILE_SECRET_KEY is set)
    if (process.env.TURNSTILE_SECRET_KEY) {
      if (!turnstileToken) {
        return res.status(400).json({ detail: "Bot verification required." });
      }

      const verifyRes = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            secret: process.env.TURNSTILE_SECRET_KEY,
            response: turnstileToken,
          }),
        },
      );

      const verifyData = await verifyRes.json();
      if (!verifyData.success) {
        return res
          .status(403)
          .json({ detail: "Bot verification failed. Please try again." });
      }
    }

    // 2. Admin Credentials Check
    const admin = await adminsCol.findOne({ username });
    if (!admin || !verifyPassword(password, admin.password_hash || "")) {
      return res.status(401).json({ detail: "Invalid username or password." });
    }

    const token = createJwtToken(admin.username);
    res.json({ token, username: admin.username, message: "Login successful!" });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

app.get("/", (req, res) =>
  res.json({ message: "Supply Chain AI Dual-Agent Backend is running!" }),
);

app.get("/api/locations", async (req, res) => {
  const locs = await locationsCol.find().toArray();
  res.json(locs.map((l) => ({ ...l, _id: l._id.toString() })));
});

app.get("/api/vendors", async (req, res) => {
  const vendors = await vendorsCol.find().toArray();
  res.json(vendors.map((v) => ({ ...v, _id: v._id.toString() })));
});

// ==================== DYNAMIC LOGISTICS SETTINGS ====================
app.get("/api/settings", verifyAdmin, async (req, res) => {
  const cost_per_km = await getCostPerKm();
  res.json({ cost_per_km });
});

app.put("/api/settings", verifyAdmin, async (req, res) => {
  try {
    const rate = Number(req.body.cost_per_km);
    if (isNaN(rate) || rate <= 0) {
      return res.json({ error: "Please enter a valid positive rate (₹/km)." });
    }
    await settingsCol.updateOne(
      { key: "logistics_config" },
      {
        $set: {
          key: "logistics_config",
          cost_per_km: rate,
          updated_at: new Date(),
        },
      },
      { upsert: true },
    );
    res.json({
      message: `Logistics rate updated to ₹${rate}/km!`,
      cost_per_km: rate,
    });
  } catch (err) {
    res.json({ error: err.message });
  }
});

// ==================== PROTECTED ADMIN CRUD ====================
app.post("/api/vendors", verifyAdmin, async (req, res) => {
  const { name, city, lat, lng, cost_per_km } = req.body;
  const exists = await vendorsCol.findOne({ name });
  if (exists) return res.json({ error: `Vendor '${name}' already exists!` });

  const defaultRate = await getCostPerKm();
  const parsedRate = Number(cost_per_km);
  const vendorRate =
    !isNaN(parsedRate) && parsedRate > 0 ? parsedRate : defaultRate;

  await vendorsCol.insertOne({
    name,
    city,
    lat: Number(lat),
    lng: Number(lng),
    cost_per_km: vendorRate,
  });
  res.json({
    message: `Manufacturer '${name}' (${city}) added at ₹${vendorRate}/km!`,
  });
});

app.put("/api/vendors/:id/rate", verifyAdmin, async (req, res) => {
  try {
    const rate = Number(req.body.cost_per_km);
    if (isNaN(rate) || rate <= 0) {
      return res
        .status(400)
        .json({ error: "Please enter a valid positive rate (₹/km)." });
    }
    await vendorsCol.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { cost_per_km: rate } },
    );
    res.json({
      message: `Vendor rate updated to ₹${rate}/km!`,
      cost_per_km: rate,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/vendors/:id", verifyAdmin, async (req, res) => {
  try {
    await vendorsCol.deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ message: "Manufacturer deleted successfully!" });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.get("/api/inventory", verifyAdmin, async (req, res) => {
  const items = await inventoryCol.find().toArray();
  res.json(
    items.map((item) => ({
      ...item,
      _id: item._id.toString(),
      unit_cost: Number(item.unit_cost) || 0,
      status:
        (item.stock ?? 0) < (item.min_threshold ?? 50) ? "Low Stock" : "Normal",
    })),
  );
});

app.post("/api/inventory", verifyAdmin, async (req, res) => {
  const {
    name,
    stock = 0,
    max_capacity = 200,
    min_threshold = 50,
    vendor = "Unknown",
    unit_cost = 0,
  } = req.body;
  const computedStatus =
    Number(stock) < Number(min_threshold) ? "Low Stock" : "Normal";
  await inventoryCol.insertOne({
    name,
    stock: Number(stock),
    status: computedStatus,
    max_capacity: Number(max_capacity),
    min_threshold: Number(min_threshold),
    vendor,
    unit_cost: Number(unit_cost) || 0,
  });
  res.json({ message: `${name} added successfully!` });
});

app.put("/api/inventory/:item_id/price", verifyAdmin, async (req, res) => {
  try {
    const unitCost = Number(req.body.unit_cost);
    if (isNaN(unitCost) || unitCost < 0) {
      return res
        .status(400)
        .json({ error: "Please enter a valid non-negative unit price." });
    }

    const result = await inventoryCol.updateOne(
      { _id: new ObjectId(req.params.item_id) },
      { $set: { unit_cost: unitCost } },
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: "Product not found!" });
    }

    res.json({
      message: `Unit price updated to ₹${unitCost.toLocaleString("en-IN")}!`,
      unit_cost: unitCost,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/inventory/:item_id", verifyAdmin, async (req, res) => {
  try {
    await inventoryCol.deleteOne({ _id: new ObjectId(req.params.item_id) });
    res.json({ message: "Product deleted successfully!" });
  } catch (err) {
    res.json({ error: err.message });
  }
});

// Event-Driven Trigger on Stock Deduction
app.put("/api/inventory/:item_id/deduct", verifyAdmin, async (req, res) => {
  try {
    const { quantity } = req.body;
    const item = await inventoryCol.findOne({
      _id: new ObjectId(req.params.item_id),
    });
    if (!item) return res.json({ error: "Product not found!" });

    const newStock = item.stock - Number(quantity);
    if (newStock < 0) return res.json({ error: "Not enough stock available!" });

    const minLimit = item.min_threshold ?? 50;
    const newStatus = newStock < minLimit ? "Low Stock" : "Normal";

    await inventoryCol.updateOne(
      { _id: new ObjectId(req.params.item_id) },
      { $set: { stock: newStock, status: newStatus } },
    );

    let aiResult = null;
    if (newStatus === "Low Stock") {
      aiResult = await runAiEvaluation();
    }

    res.json({
      message: `Stock deducted by ${quantity}. New stock: ${newStock}`,
      ai_result: aiResult,
    });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.get("/api/fleet", verifyAdmin, async (req, res) => {
  const trucks = await fleetCol.find().toArray();
  res.json(trucks.map((t) => ({ ...t, _id: t._id.toString() })));
});

app.post("/api/trucks", verifyAdmin, async (req, res) => {
  const { truck_id, capacity = "Large" } = req.body;
  const exists = await fleetCol.findOne({ truck_id });
  if (exists) return res.json({ error: `Truck ${truck_id} already exists!` });
  await fleetCol.insertOne({ truck_id, capacity });
  res.json({ message: `Truck ${truck_id} registered!` });
});

app.delete("/api/trucks/:id", verifyAdmin, async (req, res) => {
  try {
    await fleetCol.deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ message: "Truck removed successfully!" });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.post("/api/locations", verifyAdmin, async (req, res) => {
  const { lat, lng, name = "Unknown Location" } = req.body;
  await locationsCol.updateOne(
    { type: "warehouse" },
    { $set: { type: "warehouse", lat: Number(lat), lng: Number(lng), name } },
    { upsert: true },
  );
  res.json({ message: `Warehouse location updated to ${name}!` });
});

app.get("/api/shipments", verifyAdmin, async (req, res) => {
  const shipments = await shipmentsCol.find().toArray();
  res.json(shipments.map((s) => ({ ...s, _id: s._id.toString() })));
});

// Stock updates ONLY when Admin marks cargo as Delivered
app.put("/api/shipments/deliver/:truck_id", verifyAdmin, async (req, res) => {
  try {
    const { truck_id } = req.params;
    const activeShipments = await shipmentsCol
      .find({
        truck_id,
        delivery_status: "In Transit",
      })
      .toArray();

    if (activeShipments.length === 0) {
      return res.json({
        error: `No active shipment found for Truck ${truck_id}.`,
      });
    }

    for (const s of activeShipments) {
      let itemName = s.item_name;
      let qty = Number(s.qty) || 0;

      if (
        (!itemName || !qty) &&
        s.assigned_items &&
        s.assigned_items.includes("x ")
      ) {
        const [qtyStr, ...nameParts] = s.assigned_items.split("x ");
        qty = parseInt(qtyStr, 10) || 0;
        itemName = nameParts.join("x ");
      }

      if (itemName && qty > 0) {
        const itemDoc = await inventoryCol.findOne({ name: itemName });
        if (itemDoc) {
          const newStock = (itemDoc.stock ?? 0) + qty;
          const newStatus =
            newStock >= (itemDoc.min_threshold ?? 50) ? "Normal" : "Low Stock";
          await inventoryCol.updateOne(
            { _id: itemDoc._id },
            { $set: { stock: newStock, status: newStatus } },
          );
        }
      }
    }

    await shipmentsCol.updateMany(
      { truck_id, delivery_status: "In Transit" },
      { $set: { delivery_status: "Delivered ✅" } },
    );

    res.json({
      message: `Truck ${truck_id} delivered and inventory stock updated!`,
    });
  } catch (err) {
    res.json({ error: err.message });
  }
});

// ==================== PENDING AI ORDERS APPROVAL STACK ====================
app.get("/api/pending-orders", verifyAdmin, async (req, res) => {
  const orders = await pendingOrdersCol
    .find()
    .sort({ created_at: -1 })
    .toArray();
  res.json(orders.map((o) => ({ ...o, _id: o._id.toString() })));
});

app.post("/api/pending-orders/:id/approve", verifyAdmin, async (req, res) => {
  try {
    const pending = await pendingOrdersCol.findOne({
      _id: new ObjectId(req.params.id),
    });
    if (!pending)
      return res.json({
        error: "Pending order not found or already processed.",
      });

    const itemDoc = await inventoryCol.findOne({ name: pending.item });
    if (!itemDoc) {
      await pendingOrdersCol.deleteOne({ _id: pending._id });
      return res.json({ error: `Product '${pending.item}' no longer exists.` });
    }

    await shipmentsCol.insertOne({
      truck_id: pending.truck_id,
      item_name: pending.item,
      qty: pending.qty,
      assigned_items: `${pending.qty}x ${pending.item}`,
      route_status: "normal",
      delivery_status: "In Transit",
      distance: pending.distance,
      unit_cost: pending.unit_cost || 0,
      goods_cost: pending.goods_cost || 0,
      trip_cost: pending.trip_cost || 0,
      total_cost: pending.total_cost || pending.trip_cost || 0,
      source_vendor: pending.vendor,
    });

    await pendingOrdersCol.deleteOne({ _id: pending._id });

    res.json({
      message: `Approved! Truck ${pending.truck_id} dispatched (Stock will update on delivery).`,
      order_details: pending,
    });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.delete("/api/pending-orders/:id/reject", verifyAdmin, async (req, res) => {
  try {
    await pendingOrdersCol.deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ message: "Pending AI order rejected and removed from stack." });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.get("/api/ai-action", verifyAdmin, async (req, res) => {
  const result = await runAiEvaluation();
  res.json(result);
});

// ==================== AGENT 2: GLOBAL NEWS & TRENDS (MANUAL BUTTON TRIGGER ONLY) ====================
async function fetchGlobalSupplyNews() {
  const fallbackHeadlines = [
    {
      title:
        "Global semiconductor & electronics demand rises ahead of festive season",
      source: "Market Wire",
      url: "#",
    },
    {
      title:
        "Shipping route delays push freight and logistics costs up across Asia",
      source: "Global Logistics",
      url: "#",
    },
    {
      title:
        "India manufacturing and retail exports see strong quarterly growth",
      source: "Trade Daily",
      url: "#",
    },
  ];

  if (!NEWS_API_KEY) {
    return fallbackHeadlines;
  }

  try {
    const url = `https://gnews.io/api/v4/top-headlines?category=business&lang=en&country=in&max=5&apikey=${NEWS_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.articles && data.articles.length > 0) {
      return data.articles.map((a) => ({
        title: a.title,
        source: a.source?.name || "Global News",
        url: a.url || "#",
      }));
    }
    return fallbackHeadlines;
  } catch (err) {
    console.error("News Fetch Error:", err.message);
    return fallbackHeadlines;
  }
}

app.get("/api/market-intelligence", verifyAdmin, async (req, res) => {
  try {
    const logs = await marketLogsCol
      .find()
      .sort({ created_at: -1 })
      .limit(10)
      .toArray();
    res.json(logs.map((l) => ({ ...l, _id: l._id.toString() })));
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.post("/api/market-intelligence/scan", verifyAdmin, async (req, res) => {
  try {
    const headlines = await fetchGlobalSupplyNews();
    const inventoryItems = await inventoryCol.find().toArray();
    const currentProducts =
      inventoryItems.map((i) => `${i.name} (Stock: ${i.stock})`).join(", ") ||
      "None";
    const newsText = headlines
      .map((h, i) => `${i + 1}. ${h.title} (${h.source})`)
      .join("\n");

    const prompt = `
You are a Global Supply Chain Market Intelligence AI Agent.
Analyze the following latest global & Indian news headlines along with our current warehouse inventory.

Current Warehouse Inventory: ${currentProducts}
Latest Global News Headlines:
${newsText}

Provide actionable intelligence for the Warehouse Admin in valid JSON ONLY:
{
  "summary": "2-sentence executive summary of current global supply chain trends and disruptions.",
  "risk_level": "Low" | "Medium" | "High",
  "recommended_to_stock": [
    {"product": "Product Name", "reason": "Short reason based on trend/news"}
  ],
  "supply_alerts": [
    "Short warning about potential shipping delay, price spike, or shortage"
  ]
}
`;

    const completion = await trendsGroqClient.chat.completions.create({
      model: "openai/gpt-oss-20b",
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are a Supply Chain Market Intelligence AI. Respond ONLY with a valid raw JSON object. No markdown, no extra text.",
        },
        { role: "user", content: prompt },
      ],
    });

    const rawText = completion.choices[0].message.content || "{}";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);

    let analysis;
    try {
      analysis = JSON.parse(jsonMatch ? jsonMatch[0] : "{}");
    } catch {
      analysis = {
        summary:
          rawText.replace(/[{}"[\]]/g, "").slice(0, 220) ||
          "Market scan completed.",
        risk_level: "Medium",
        recommended_to_stock: [],
        supply_alerts: [
          "Check analyzed headlines below for latest supply updates.",
        ],
      };
    }

    const logEntry = {
      summary: analysis.summary || "Market scan completed.",
      risk_level: analysis.risk_level || "Medium",
      recommended_to_stock: analysis.recommended_to_stock || [],
      supply_alerts: analysis.supply_alerts || [],
      headlines,
      created_at: new Date(),
    };

    const inserted = await marketLogsCol.insertOne(logEntry);
    res.json({ ...logEntry, _id: inserted.insertedId.toString() });
  } catch (err) {
    console.error("Market Intel Error:", err.message);
    res
      .status(500)
      .json({ error: "Failed to run Global Market Intelligence scan." });
  }
});

connectDB()
  .then(() => {
    app.listen(PORT, () =>
      console.log(`Server running on http://127.0.0.1:${PORT}`),
    );
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  });