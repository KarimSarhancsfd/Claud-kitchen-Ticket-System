const { db } = require('../database');
const socketService = require('../services/socketService');

exports.getInventory = (req, res) => {
  db.all("SELECT * FROM inventory ORDER BY item_name ASC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch inventory records." });
    res.json(rows);
  });
};

exports.updateStock = (req, res) => {
  const { id } = req.params;
  const { quantity } = req.body;

  if (quantity === undefined) return res.status(400).json({ error: "Quantity is required." });

  db.run("UPDATE inventory SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [quantity, id], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update stock levels." });
    
    db.get("SELECT * FROM inventory WHERE id = ?", [id], (err, item) => {
      if (item && item.quantity <= item.threshold) {
        // Emit low stock alert to admins/chefs
        socketService.emitToRole('admin', 'low_stock_alert', { item });
        socketService.emitToRole('chef', 'low_stock_alert', { item });
      }
      res.json({ success: true });
    });
  });
};

exports.getLowStock = (req, res) => {
  db.all("SELECT * FROM inventory WHERE quantity <= threshold", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch low stock items." });
    res.json(rows);
  });
};
