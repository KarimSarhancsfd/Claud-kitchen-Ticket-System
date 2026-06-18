const { db } = require('../database');

exports.getMenu = (req, res) => {
  const query = `
    SELECT * FROM menu_items 
    WHERE id NOT IN (
      SELECT ri.menu_item_id 
      FROM recipe_items ri 
      JOIN inventory i ON ri.inventory_id = i.id 
      WHERE i.quantity <= 0
    ) 
    ORDER BY category, id
  `;
  db.all(query, [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch menu items." });
    res.json(rows);
  });
};

exports.getBranches = (req, res) => {
  db.all("SELECT * FROM branches ORDER BY name", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch branches." });
    res.json(rows);
  });
};
