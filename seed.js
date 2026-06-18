const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'cloud-kitchen.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  // Check if branches exist, otherwise create the main one
  db.get("SELECT COUNT(*) as count FROM branches", [], (err, row) => {
    if (!err && row.count === 0) {
      db.run("INSERT INTO branches (id, name, location) VALUES (1, 'Main Kitchen', 'Downtown')");
    }
  });

  db.get("SELECT COUNT(*) as count FROM menu_items", [], (err, row) => {
    if (!err && row.count === 0) {
      const menu = [
        { name: 'Classic Burger', desc: 'Beef patty, lettuce, tomato, cheese', price: 12.99, cat: 'Burgers' },
        { name: 'Spicy Chicken Sandwich', desc: 'Crispy chicken, spicy mayo, pickles', price: 11.99, cat: 'Chicken' },
        { name: 'French Fries', desc: 'Golden crispy fries', price: 4.99, cat: 'Sides' },
        { name: 'Onion Rings', desc: 'Battered and fried onion rings', price: 5.99, cat: 'Sides' },
        { name: 'Vanilla Shake', desc: 'Classic vanilla milkshake', price: 6.99, cat: 'Drinks' },
        { name: 'Meat Chicky Combo', desc: 'Burger, Fries, and Shake', price: 21.99, cat: 'Combos' }
      ];

      menu.forEach(m => {
        db.run("INSERT INTO menu_items (name, description, price, category) VALUES (?, ?, ?, ?)", [m.name, m.desc, m.price, m.cat]);
      });
    }
  });

  db.get("SELECT COUNT(*) as count FROM users WHERE role IN ('manager', 'chef')", [], async (err, row) => {
    if (!err && row.count === 0) {
      const adminPass = await bcrypt.hash('1', 10);
      const agentPass = await bcrypt.hash('1', 10);
      db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES ('manager', ?, 'manager', 1)", [adminPass]);
      db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES ('chef', ?, 'chef', 1)", [agentPass]);
      db.run("UPDATE users SET branch_id = 1");
    }
  });
  
  console.log("Seeding complete. Exit via Ctrl+C if it hangs.");
});
