const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// ------------------ IN-MEMORY DATA ------------------
const inventoryData = [
  { id: 1, product_name: "Laptop Dell", category: "Electronics", price: 50000 },
  { id: 2, product_name: "iPhone 13", category: "Electronics", price: 70000 },
  { id: 3, product_name: "Office Chair", category: "Furniture", price: 5000 },
  { id: 4, product_name: "Table Wood", category: "Furniture", price: 8000 },
  { id: 5, product_name: "Headphones", category: "Electronics", price: 2000 },
  { id: 6, product_name: "Notebook", category: "Stationery", price: 50 }
];

// ------------------ SEARCH API ------------------
app.get("/search", (req, res) => {
  let { q, category, minPrice, maxPrice } = req.query;

  let results = inventoryData;

  // 🔍 Search (case-insensitive, safe)
  if (q && q.trim() !== "") {
    const query = q.toLowerCase().trim();
    results = results.filter(item =>
      item.product_name.toLowerCase().includes(query)
    );
  }

  // 📂 Category filter
  if (category && category !== "") {
    results = results.filter(item => item.category === category);
  }

  // 💰 Price filters
  if (minPrice && !isNaN(minPrice)) {
    results = results.filter(item => item.price >= Number(minPrice));
  }

  if (maxPrice && !isNaN(maxPrice)) {
    results = results.filter(item => item.price <= Number(maxPrice));
  }

  res.json(results);
});

// ------------------ DATABASE SETUP ------------------
const db = new sqlite3.Database("./db.sqlite");

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      city TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER,
      product_name TEXT,
      quantity INTEGER CHECK(quantity >= 0),
      price REAL CHECK(price > 0),
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    )
  `);
});

// ------------------ CREATE SUPPLIER ------------------
app.post("/supplier", (req, res) => {
  const { name, city } = req.body;

  db.run(
    "INSERT INTO suppliers (name, city) VALUES (?, ?)",
    [name, city],
    function (err) {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

// ------------------ CREATE INVENTORY ------------------
app.post("/inventory", (req, res) => {
  const { supplier_id, product_name, quantity, price } = req.body;

  if (quantity < 0 || price <= 0) {
    return res.status(400).json({ error: "Invalid quantity or price" });
  }

  db.get("SELECT * FROM suppliers WHERE id = ?", [supplier_id], (err, row) => {
    if (!row) return res.status(400).json({ error: "Invalid supplier" });

    db.run(
      `INSERT INTO inventory (supplier_id, product_name, quantity, price)
       VALUES (?, ?, ?, ?)`,
      [supplier_id, product_name, quantity, price],
      function (err) {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ id: this.lastID });
      }
    );
  });
});

// ------------------ GET INVENTORY ------------------
app.get("/inventory", (req, res) => {
  db.all("SELECT * FROM inventory", [], (err, rows) => {
    res.json(rows);
  });
});

// ------------------ AGGREGATION ------------------
app.get("/inventory-by-supplier", (req, res) => {
  db.all(
    `
    SELECT s.id, s.name,
    SUM(i.quantity * i.price) AS total_value
    FROM suppliers s
    JOIN inventory i ON s.id = i.supplier_id
    GROUP BY s.id
    ORDER BY total_value DESC
    `,
    [],
    (err, rows) => {
      res.json(rows);
    }
  );
});

// ------------------ ROOT TEST ------------------
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/public/index.html");
});

// ------------------ START SERVER ------------------
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
