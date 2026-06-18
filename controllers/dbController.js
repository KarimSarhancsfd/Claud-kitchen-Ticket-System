const path = require('path');
const fs = require('fs');

exports.exportDatabase = (req, res) => {
  const dbPath = path.join(__dirname, '../cloud-kitchen.db');
  if (!fs.existsSync(dbPath)) {
    return res.status(404).json({ error: "Database file not found." });
  }
  res.download(dbPath, 'cloud-kitchen-backup.db');
};

exports.importDatabase = (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "No database file uploaded." });

  const dbPath = path.join(__dirname, '../cloud-kitchen.db');
  try {
    fs.copyFileSync(file.path, dbPath);
    res.json({ success: true, message: "Database successfully restored. Please restart the server to apply changes." });
  } catch (err) {
    res.status(500).json({ error: "Failed to import database: " + err.message });
  }
};
