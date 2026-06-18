const bcrypt = require('bcryptjs');
const { db } = require('../database');

exports.getAllUsers = (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const offset = (page - 1) * limit;

  db.all("SELECT id, username, role, is_active, created_at FROM users LIMIT ? OFFSET ?", [limit, offset], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to read database records." });
    res.json(rows);
  });
};

exports.createUser = async (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || !role) {
    return res.status(400).json({ error: "All account parameters are required." });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    db.run(
      "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
      [username, hash, role],
      function (err) {
        if (err) return res.status(400).json({ error: "Username already exists." });
        res.status(201).json({ id: this.lastID, username, role, is_active: 1 });
      }
    );
  } catch (error) {
    res.status(500).json({ error: "Internal encryption error." });
  }
};

exports.updateUser = (req, res) => {
  const { id } = req.params;
  const { is_active, role } = req.body;

  db.run(
    "UPDATE users SET is_active = COALESCE(?, is_active), role = COALESCE(?, role) WHERE id = ?",
    [is_active, role, id],
    function (err) {
      if (err) return res.status(500).json({ error: "Failed to update profile configurations." });
      res.json({ message: "User configurations successfully serialized." });
    }
  );
};
