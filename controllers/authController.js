const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { db } = require('../database');

exports.register = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Missing identity credentials" });
  }

  const role = 'customer';

  try {
    const hash = await bcrypt.hash(password, 10);
    db.run(
      "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
      [username, hash, role],
      function (err) {
        if (err) return res.status(400).json({ error: "Username already exists." });
        res.status(201).json({ success: true, message: "Registration successful. Please log in." });
      }
    );
  } catch (error) {
    res.status(500).json({ error: "Internal encryption error." });
  }
};

exports.login = (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Missing identity credentials" });
  }

  db.get("SELECT * FROM users WHERE username = ?", [username], async (err, user) => {
    if (err) return res.status(500).json({ error: "Internal engine error" });
    if (!user || user.is_active === 0) {
      return res.status(401).json({ error: "Invalid username or inactive user profile." });
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) return res.status(401).json({ error: "Invalid user security credentials." });

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    db.run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", [token, user.id, expiresAt], (err) => {
      if (err) return res.status(500).json({ error: "Session creation failed." });

      return res.json({ id: user.id, username: user.username, role: user.role, token });
    });
  });
};

exports.logout = (req, res) => {
  const authHeader = req.headers.authorization;
  const sessionId = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  if (sessionId) {
    db.run("DELETE FROM sessions WHERE id = ?", [sessionId], () => {
      return res.json({ success: true });
    });
  } else {
    return res.json({ success: true });
  }
};

exports.me = (req, res) => {
  const authHeader = req.headers.authorization;
  const sessionId = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  if (!sessionId) {
    return res.json({ authenticated: false });
  }

  db.get(
    "SELECT s.*, u.username, u.role, u.is_active FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?",
    [sessionId],
    (err, session) => {
      if (err || !session || new Date(session.expires_at) < new Date() || session.is_active === 0) {
        return res.json({ authenticated: false });
      }
      return res.json({ id: session.user_id, username: session.username, role: session.role });
    }
  );
};
