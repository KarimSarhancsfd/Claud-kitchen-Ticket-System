const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'cloud-kitchen.db');
const db = new sqlite3.Database(dbPath);
db.run("PRAGMA journal_mode = WAL;");
db.run("PRAGMA busy_timeout = 5000;");

function initializeDatabase() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // 0. Branches Table (Cloud Kitchen)
      db.run(`
        CREATE TABLE IF NOT EXISTS branches (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          location TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 1. Users Table
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('admin', 'agent', 'customer', 'manager', 'chef', 'delivery')),
          is_active INTEGER DEFAULT 1 CHECK (is_active IN (0,1)),
          branch_id INTEGER,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (branch_id) REFERENCES branches(id)
        )
      `);
      db.run("ALTER TABLE users ADD COLUMN branch_id INTEGER REFERENCES branches(id)", () => {});

      // 2. Tickets Table (Orders)
      db.run(`
        CREATE TABLE IF NOT EXISTS tickets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          status TEXT DEFAULT 'pending' CHECK (status IN ('new', 'open', 'assigned', 'in_progress', 'waiting_for_customer', 'pending_review', 'resolved', 'closed', 'reopened', 'escalated', 'pending', 'accepted', 'preparing', 'ready', 'delayed', 'out_for_delivery', 'delivered', 'completed', 'cancelled', 'refund_requested', 'refund_approved', 'refund_rejected')),
          priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
          customer_id INTEGER NOT NULL,
          agent_id INTEGER,
          delivery_id INTEGER,
          branch_id INTEGER,
          subtotal REAL DEFAULT 0,
          tax REAL DEFAULT 0,
          service_fee REAL DEFAULT 0,
          delivery_fee REAL DEFAULT 0,
          total REAL DEFAULT 0,
          scheduled_date TEXT,
          scheduled_time TEXT,
          rating INTEGER,
          rating_feedback TEXT,
          resolution_accepted INTEGER DEFAULT 0 CHECK (resolution_accepted IN (0,1)),
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (customer_id) REFERENCES users(id),
          FOREIGN KEY (agent_id) REFERENCES users(id),
          FOREIGN KEY (delivery_id) REFERENCES users(id),
          FOREIGN KEY (branch_id) REFERENCES branches(id)
        )
      `);
      db.run("ALTER TABLE tickets ADD COLUMN branch_id INTEGER REFERENCES branches(id)", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN delivery_id INTEGER REFERENCES users(id)", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN subtotal REAL DEFAULT 0", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN tax REAL DEFAULT 0", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN service_fee REAL DEFAULT 0", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN delivery_fee REAL DEFAULT 0", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN total REAL DEFAULT 0", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN scheduled_date TEXT", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN scheduled_time TEXT", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN rating INTEGER", () => {});
      db.run("ALTER TABLE tickets ADD COLUMN rating_feedback TEXT", () => {});

      // 2.1 Menu Items
      db.run(`
        CREATE TABLE IF NOT EXISTS menu_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          price REAL NOT NULL,
          category TEXT NOT NULL,
          image_url TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 2.2 Order Items
      db.run(`
        CREATE TABLE IF NOT EXISTS order_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id INTEGER NOT NULL,
          menu_item_id INTEGER NOT NULL,
          quantity INTEGER NOT NULL,
          price REAL NOT NULL,
          FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
          FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
        )
      `);

      // 3. Ticket History Table
      db.run(`
        CREATE TABLE IF NOT EXISTS ticket_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id INTEGER NOT NULL,
          changed_by INTEGER NOT NULL,
          status_from TEXT NOT NULL,
          status_to TEXT NOT NULL,
          changed_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
          FOREIGN KEY (changed_by) REFERENCES users(id)
        )
      `);

      // 4. Notifications Table
      db.run(`
        CREATE TABLE IF NOT EXISTS notifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          message TEXT NOT NULL,
          is_read INTEGER DEFAULT 0 CHECK (is_read IN (0,1)),
          ticket_id INTEGER,
          actor_id INTEGER,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (ticket_id) REFERENCES tickets(id),
          FOREIGN KEY (actor_id) REFERENCES users(id)
        )
      `);
      db.run("ALTER TABLE notifications ADD COLUMN ticket_id INTEGER REFERENCES tickets(id)", () => {});
      db.run("ALTER TABLE notifications ADD COLUMN actor_id INTEGER REFERENCES users(id)", () => {});

      // 5. Sessions Table (for secure, persistent auth)
      db.run(`
        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL,
          expires_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 6. Ticket Comments Table
      db.run(`
        CREATE TABLE IF NOT EXISTS ticket_comments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id)
        )
      `);

      // 7. Ticket Activities Table (Granular timeline events)
      db.run(`
        CREATE TABLE IF NOT EXISTS ticket_activities (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          activity_type TEXT NOT NULL,
          description TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id)
        )
      `);

      // 8. Audit Logs Table (System-wide immutable logging)
      db.run(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          action_type TEXT NOT NULL,
          performed_by INTEGER NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id INTEGER NOT NULL,
          metadata TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (performed_by) REFERENCES users(id)
        )
      `);

      // 9. Notification Reads Table (Tracking read state per broadcast/notification)
      db.run(`
        CREATE TABLE IF NOT EXISTS notification_reads (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          notification_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          read_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      // 10. Ticket Approvals Table
      db.run(`
        CREATE TABLE IF NOT EXISTS ticket_approvals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id INTEGER NOT NULL,
          requested_by INTEGER NOT NULL,
          approved_by INTEGER,
          status TEXT DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
          comments TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          resolved_at TEXT,
          FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
          FOREIGN KEY (requested_by) REFERENCES users(id),
          FOREIGN KEY (approved_by) REFERENCES users(id)
        )
      `);

      // 11. Inventory Table
      db.run(`
        CREATE TABLE IF NOT EXISTS inventory (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          item_name TEXT NOT NULL UNIQUE,
          quantity REAL NOT NULL DEFAULT 0,
          unit TEXT NOT NULL,
          threshold REAL DEFAULT 10,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 12. Recipe Items Table (Link Menu Items to Inventory)
      db.run(`
        CREATE TABLE IF NOT EXISTS recipe_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          menu_item_id INTEGER NOT NULL,
          inventory_id INTEGER NOT NULL,
          quantity_required REAL NOT NULL,
          FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
          FOREIGN KEY (inventory_id) REFERENCES inventory(id) ON DELETE CASCADE
        )
      `);

      // Seed Default Accounts & Data
      db.get("SELECT COUNT(*) as count FROM users", [], async (err, row) => {
        if (err) return reject(err);
        if (row.count === 0) {
          try {
            // Seed Branch
            db.run("INSERT INTO branches (name, location) VALUES (?, ?)", ['Main Kitchen', 'Downtown']);
            
            const adminPass = await bcrypt.hash('1', 10);
            const agentPass = await bcrypt.hash('1', 10);
            const customerPass = await bcrypt.hash('1', 10);

            // Using existing roles mapped to new roles for compatibility, but adding new ones.
            db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES (?, ?, 'admin', 1)", ['admin', adminPass]);
            db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES (?, ?, 'agent', 1)", ['agent', agentPass]);
            db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES (?, ?, 'customer', 1)", ['customer', customerPass]);
            db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES (?, ?, 'manager', 1)", ['manager', adminPass]);
            db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES (?, ?, 'chef', 1)", ['chef', agentPass]);
            db.run("INSERT INTO users (username, password_hash, role, branch_id) VALUES (?, ?, 'delivery', 1)", ['delivery', agentPass]);

            // Seed Menu Items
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

            // Seed Inventory Items
            const ingredients = [
              { name: 'Beef Patty', qty: 100, unit: 'pcs', thresh: 20 },
              { name: 'Burger Bun', qty: 100, unit: 'pcs', thresh: 20 },
              { name: 'Lettuce', qty: 50, unit: 'heads', thresh: 5 },
              { name: 'Tomato', qty: 50, unit: 'pcs', thresh: 5 },
              { name: 'Cheese Slice', qty: 200, unit: 'pcs', thresh: 30 },
              { name: 'Chicken Breast', qty: 100, unit: 'pcs', thresh: 20 },
              { name: 'Potato', qty: 500, unit: 'kg', thresh: 50 },
              { name: 'Onion', qty: 100, unit: 'kg', thresh: 20 },
              { name: 'Milk', qty: 40, unit: 'liters', thresh: 10 },
              { name: 'Vanilla Syrup', qty: 20, unit: 'bottles', thresh: 5 }
            ];

            ingredients.forEach(ing => {
              db.run("INSERT INTO inventory (item_name, quantity, unit, threshold) VALUES (?, ?, ?, ?)", [ing.name, ing.qty, ing.unit, ing.thresh]);
            });

            // Seed Recipes (Mapping Menu Items to Ingredients)
            // Note: This assumes Menu items are created in the same order as defined in 'menu' array
            const recipes = [
              { menu_id: 1, ing: 'Beef Patty', qty: 1 }, { menu_id: 1, ing: 'Burger Bun', qty: 1 }, { menu_id: 1, ing: 'Lettuce', qty: 0.1 }, { menu_id: 1, ing: 'Tomato', qty: 0.2 }, { menu_id: 1, ing: 'Cheese Slice', qty: 1 },
              { menu_id: 2, ing: 'Chicken Breast', qty: 1 }, { menu_id: 2, ing: 'Burger Bun', qty: 1 }, { menu_id: 2, ing: 'Lettuce', qty: 0.1 },
              { menu_id: 3, ing: 'Potato', qty: 0.2 },
              { menu_id: 4, ing: 'Onion', qty: 0.1 },
              { menu_id: 5, ing: 'Milk', qty: 0.5 }, { menu_id: 5, ing: 'Vanilla Syrup', qty: 0.1 },
              { menu_id: 6, ing: 'Beef Patty', qty: 1 }, { menu_id: 6, ing: 'Burger Bun', qty: 1 }, { menu_id: 6, ing: 'Potato', qty: 0.2 }, { menu_id: 6, ing: 'Milk', qty: 0.5 }
            ];

            recipes.forEach(r => {
              db.run(`
                INSERT INTO recipe_items (menu_item_id, inventory_id, quantity_required) 
                VALUES (?, (SELECT id FROM inventory WHERE item_name = ?), ?)`, 
                [r.menu_id, r.ing, r.qty]
              );
            });

            console.log("Database initialized and default Cloud Kitchen seeds applied.");
          } catch (cryptoErr) {
            return reject(cryptoErr);
          }
        }
        resolve();
      });
    });
  });
}

module.exports = { db, initializeDatabase };
