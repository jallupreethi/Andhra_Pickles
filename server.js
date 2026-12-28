const express = require("express");
const helmet = require("helmet");
const path = require("path");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "picklesdb",
  user: process.env.DB_USER || "picklesuser",
  password: process.env.DB_PASSWORD || "picklespass",
  max: 10,
  connectionTimeoutMillis: 5000
});

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const seedProducts = [
  ["Mango Avakaya", "Pickles", "Classic Andhra mango pickle with a bold traditional spice blend.", 180, 340, 650, "🥭"],
  ["Gongura Pickle", "Pickles", "Tangy gongura leaves prepared in Andhra style.", 190, 360, 690, "🌿"],
  ["Tomato Pickle", "Pickles", "Homestyle tomato pickle with aromatic spices.", 160, 300, 570, "🍅"],
  ["Drumstick Pickle", "Pickles", "Traditional drumstick pickle, full of flavour.", 190, 360, 690, "🥒"],
  ["Chicken Pickle", "Non-Veg Pickles", "Spicy Andhra-style chicken pickle.", 280, 540, 1050, "🍗"],
  ["Prawn Pickle", "Non-Veg Pickles", "Traditional spicy prawn pickle.", 320, 620, 1200, "🍤"],
  ["Kandi Podi", "Karam Podi", "Roasted lentil spice powder for everyday meals.", 120, 220, 420, "🌶️"],
  ["Karivepaku Karam Podi", "Karam Podi", "Curry-leaf spice powder with a homemade taste.", 130, 240, 460, "🍃"],
  ["Nuvvula Karam Podi", "Karam Podi", "Sesame and spice powder, a traditional favourite.", 140, 260, 490, "🥣"],
  ["Idly Karam Podi", "Karam Podi", "A flavourful podi to enjoy with idli and dosa.", 120, 220, 420, "🥄"]
];

async function initializeDatabase() {
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
          id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL, category VARCHAR(80) NOT NULL,
          description TEXT, price_250g NUMERIC(10,2) NOT NULL,
          price_500g NUMERIC(10,2) NOT NULL, price_1kg NUMERIC(10,2) NOT NULL,
          emoji VARCHAR(10), active BOOLEAN DEFAULT TRUE
        );
        CREATE TABLE IF NOT EXISTS orders (
          id BIGSERIAL PRIMARY KEY, customer_name VARCHAR(120) NOT NULL,
          phone VARCHAR(20) NOT NULL, address TEXT NOT NULL,
          notes TEXT, total NUMERIC(10,2) NOT NULL,
          status VARCHAR(30) DEFAULT 'PLACED',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS order_items (
          id BIGSERIAL PRIMARY KEY, order_id BIGINT REFERENCES orders(id) ON DELETE CASCADE,
          product_id INT REFERENCES products(id), product_name VARCHAR(120) NOT NULL,
          weight VARCHAR(10) NOT NULL, quantity INT NOT NULL,
          unit_price NUMERIC(10,2) NOT NULL, line_total NUMERIC(10,2) NOT NULL
        );
      `);
      const count = await pool.query("SELECT COUNT(*)::int AS count FROM products");
      if (count.rows[0].count === 0) {
        for (const p of seedProducts) {
          await pool.query(
            `INSERT INTO products(name,category,description,price_250g,price_500g,price_1kg,emoji)
             VALUES($1,$2,$3,$4,$5,$6,$7)`, p
          );
        }
      }
      console.log("Database ready");
      return;
    } catch (err) {
      console.error(`Database connection attempt ${attempt}/30 failed: ${err.message}`);
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  throw new Error("Could not connect to PostgreSQL after 30 attempts");
}

app.get("/api/health", async (_req, res) => {
  try { await pool.query("SELECT 1"); res.json({ status: "ok", database: "connected" }); }
  catch { res.status(503).json({ status: "error", database: "unavailable" }); }
});

app.get("/api/products", async (_req, res) => {
  try {
    const result = await pool.query("SELECT * FROM products WHERE active = TRUE ORDER BY category, name");
    res.json(result.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Unable to load products" }); }
});

app.post("/api/orders", async (req, res) => {
  const { customerName, phone, address, notes = "", items } = req.body || {};
  if (!customerName?.trim() || !/^[0-9+\-\s]{10,15}$/.test(phone || "") ||
      !address?.trim() || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Enter your name, valid phone number, address and at least one cart item." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let total = 0;
    const verifiedItems = [];
    for (const item of items) {
      const id = Number(item.productId);
      const quantity = Number(item.quantity);
      const weight = item.weight;
      if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 50 ||
          !["250g", "500g", "1kg"].includes(weight)) {
        throw new Error("Invalid cart item");
      }
      const product = await client.query("SELECT * FROM products WHERE id=$1 AND active=TRUE", [id]);
      if (!product.rowCount) throw new Error("A selected product is unavailable");
      const p = product.rows[0];
      const price = Number(weight === "250g" ? p.price_250g : weight === "500g" ? p.price_500g : p.price_1kg);
      const lineTotal = price * quantity;
      total += lineTotal;
      verifiedItems.push({ id, name: p.name, weight, quantity, price, lineTotal });
    }
    const order = await client.query(
      `INSERT INTO orders(customer_name,phone,address,notes,total)
       VALUES($1,$2,$3,$4,$5) RETURNING id,total,created_at`,
      [customerName.trim(), phone.trim(), address.trim(), String(notes).slice(0,1000), total]
    );
    for (const item of verifiedItems) {
      await client.query(
        `INSERT INTO order_items(order_id,product_id,product_name,weight,quantity,unit_price,line_total)
         VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [order.rows[0].id, item.id, item.name, item.weight, item.quantity, item.price, item.lineTotal]
      );
    }
    await client.query("COMMIT");
    res.status(201).json({ message: "Order placed successfully", order: order.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Unable to place order" });
  } finally { client.release(); }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

initializeDatabase()
  .then(() => app.listen(PORT, "0.0.0.0", () => console.log(`Pickles store listening on ${PORT}`)))
  .catch(err => { console.error(err); process.exit(1); });

process.on("SIGTERM", async () => { await pool.end(); process.exit(0); });
