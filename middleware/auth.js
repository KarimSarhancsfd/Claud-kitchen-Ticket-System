const { db } = require('../database');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: "Authentication required. Please log in." });
  }
  const sessionId = authHeader.split(' ')[1];

  db.get(
    "SELECT s.*, u.username, u.role, u.is_active FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?",
    [sessionId],
    (err, session) => {
      if (err || !session) {
        return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
      }

      // Check if session has expired
      if (new Date(session.expires_at) < new Date()) {
        db.run("DELETE FROM sessions WHERE id = ?", [sessionId]);
        return res.status(401).json({ error: "Session expired. Please log in again." });
      }

      // Check if user is still active
      if (session.is_active === 0) {
        return res.status(403).json({ error: "User account deactivated." });
      }

      req.user = { id: session.user_id, username: session.username, role: session.role };
      next();
    }
  );
}

function requireRole(roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Access denied. Insufficient permissions." });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
