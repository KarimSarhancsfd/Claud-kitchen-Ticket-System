const { db } = require('../database');

function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

exports.getSummary = async (req, res) => {
  try {
    const [
      totalResult,
      openResult,
      closedResult,
      resolvedResult,
      slaResult
    ] = await Promise.all([
      runQuery("SELECT COUNT(*) as total FROM tickets"),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status IN ('pending', 'accepted')"),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status = 'completed'"),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status = 'delivered'"),
      runQuery(`
        SELECT 
          COUNT(*) as total_resolved,
          SUM(CASE WHEN (julianday(updated_at) - julianday(created_at)) * 24 <= 48 THEN 1 ELSE 0 END) as inside_sla
        FROM tickets 
        WHERE status IN ('delivered', 'completed')
      `)
    ]);

    let slaCompliance = 100;
    if (slaResult && slaResult.total_resolved > 0) {
      slaCompliance = Math.round((slaResult.inside_sla / slaResult.total_resolved) * 100);
    }

    res.json({
      totalTickets: totalResult ? totalResult.total : 0,
      openTickets: openResult ? openResult.total : 0,
      closedTickets: closedResult ? closedResult.total : 0,
      resolvedTickets: resolvedResult ? resolvedResult.total : 0,
      slaCompliance
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to compile analytic summaries." });
  }
};
exports.getCustomerDashboard = async (req, res) => {
  try {
    const [openRes, pendingRes, resolvedRes, recentActivities] = await Promise.all([
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE customer_id = ? AND status IN ('pending', 'accepted', 'preparing')", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE customer_id = ? AND status IN ('ready', 'delayed', 'out_for_delivery')", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE customer_id = ? AND status IN ('delivered', 'completed')", [req.user.id]),
      new Promise((resolve, reject) => {
        db.all(
          `SELECT a.*, t.title FROM ticket_activities a JOIN tickets t ON a.ticket_id = t.id WHERE t.customer_id = ? ORDER BY a.created_at DESC LIMIT 40`,
          [req.user.id],
          (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
      })
    ]);

    res.json({
      openTickets: openRes ? openRes.total : 0,
      pendingTickets: pendingRes ? pendingRes.total : 0,
      resolvedTickets: resolvedRes ? resolvedRes.total : 0,
      recentActivities: recentActivities || []
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to load customer dashboard." });
  }
};

exports.getAgentDashboard = async (req, res) => {
  try {
    const [assignedRes, highPriorityRes, unassignedRes, customerAwaitingRes, pendingApprovalsRes, recentCustomerIntel] = await Promise.all([
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE agent_id = ? AND status NOT IN ('delivered', 'completed')", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE agent_id = ? AND priority = 'high' AND status NOT IN ('delivered', 'completed')", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE agent_id IS NULL AND status IN ('pending', 'accepted')"),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE agent_id = ? AND status IN ('pending', 'accepted', 'preparing')", [req.user.id]),
      runQuery(`
        SELECT COUNT(*) as total 
        FROM ticket_approvals ta 
        JOIN tickets t ON ta.ticket_id = t.id 
        WHERE ta.requested_by = ? AND ta.status = 'pending'
      `, [req.user.id]),
      new Promise((resolve, reject) => {
        db.all(
          `SELECT a.*, t.title 
           FROM ticket_activities a 
           JOIN tickets t ON a.ticket_id = t.id 
           WHERE (t.agent_id = ? OR t.agent_id IS NULL) AND a.user_id != ?
           ORDER BY a.created_at DESC LIMIT 5`,
          [req.user.id, req.user.id],
          (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
      })
    ]);

    res.json({
      assignedTickets: assignedRes ? assignedRes.total : 0,
      highPriorityTickets: highPriorityRes ? highPriorityRes.total : 0,
      unassignedTickets: unassignedRes ? unassignedRes.total : 0,
      customerAwaiting: customerAwaitingRes ? customerAwaitingRes.total : 0,
      pendingApprovals: pendingApprovalsRes ? pendingApprovalsRes.total : 0,
      recentCustomerIntel: recentCustomerIntel || []
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to load agent dashboard." });
  }
};

exports.getAdminDashboard = async (req, res) => {
  try {
    const [globalStats, escalationRes, agentWorkload, pendingApprovals, recentActivities] = await Promise.all([
      runQuery("SELECT COUNT(*) as total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as closed FROM tickets"),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status = 'delayed'"),
      new Promise((resolve, reject) => {
        db.all(
          `SELECT u.username, COUNT(t.id) as ticket_count FROM users u 
           LEFT JOIN tickets t ON u.id = t.agent_id AND t.status NOT IN ('delivered', 'completed')
           WHERE u.role IN ('agent', 'chef') GROUP BY u.id`,
          [],
          (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
      }),
      new Promise((resolve, reject) => {
        db.all(
          `SELECT ta.*, t.title as ticket_title FROM ticket_approvals ta JOIN tickets t ON ta.ticket_id = t.id WHERE ta.status = 'pending'`,
          [],
          (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
      }),
      new Promise((resolve, reject) => {
        db.all(
          `SELECT a.*, t.title 
           FROM ticket_activities a 
           JOIN tickets t ON a.ticket_id = t.id 
           ORDER BY a.created_at DESC LIMIT 50`,
          [],
          (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
      })
    ]);

    res.json({
      globalTickets: globalStats ? globalStats.total : 0,
      closedTickets: globalStats ? globalStats.closed : 0,
      escalatedTickets: escalationRes ? escalationRes.total : 0,
      agentWorkload: agentWorkload || [],
      pendingApprovals: pendingApprovals || [],
      recentActivities: recentActivities || []
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to load admin dashboard." });
  }
};

exports.getDeliveryDashboard = async (req, res) => {
  try {
    const [incomingRes, preparingRes, pickupRes, activeRes, completedRes, recentDeliveries] = await Promise.all([
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status IN ('pending', 'accepted') AND (delivery_id IS NULL OR delivery_id = ?)", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status = 'preparing' AND (delivery_id IS NULL OR delivery_id = ?)", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE status = 'ready' AND (delivery_id IS NULL OR delivery_id = ?)", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE delivery_id = ? AND status = 'out_for_delivery'", [req.user.id]),
      runQuery("SELECT COUNT(*) as total FROM tickets WHERE delivery_id = ? AND status = 'delivered'", [req.user.id]),
      new Promise((resolve, reject) => {
        db.all(
          `SELECT a.*, t.title, t.customer_id, c.username as customer_name, t.status
           FROM ticket_activities a
           JOIN tickets t ON a.ticket_id = t.id
           JOIN users c ON t.customer_id = c.id
           WHERE t.delivery_id = ?
           ORDER BY a.created_at DESC LIMIT 20`,
          [req.user.id],
          (err, rows) => { if (err) reject(err); else resolve(rows); }
        );
      })
    ]);

    res.json({
      incomingOrders: incomingRes ? incomingRes.total : 0,
      preparingOrders: preparingRes ? preparingRes.total : 0,
      pendingPickups: pickupRes ? pickupRes.total : 0,
      activeDeliveries: activeRes ? activeRes.total : 0,
      completedToday: completedRes ? completedRes.total : 0,
      recentDeliveries: recentDeliveries || []
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to load delivery dashboard." });
  }
};
