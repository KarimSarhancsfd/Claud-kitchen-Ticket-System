const { db } = require('../database');
const auditService = require('../services/auditService');
const notificationService = require('../services/notificationService');
const socketService = require('../services/socketService');

async function decrementInventory(ticketId) {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // 1. Get all items in the order
      db.all("SELECT menu_item_id, quantity FROM order_items WHERE ticket_id = ?", [ticketId], (err, items) => {
        if (err) return reject(err);
        
        items.forEach(item => {
          // 2. Find all ingredients for this menu item
          db.all("SELECT inventory_id, quantity_required FROM recipe_items WHERE menu_item_id = ?", [item.menu_item_id], (err, ingredients) => {
            if (err) return;
            
            ingredients.forEach(ing => {
              // 3. Subtract from inventory
              const totalRequired = ing.quantity_required * item.quantity;
              db.run("UPDATE inventory SET quantity = quantity - ? WHERE id = ?", [totalRequired, ing.inventory_id], function(err) {
                if (err) console.error(`Stock update error for item ${ing.inventory_id}:`, err);
              });
            });
          });
        });
        resolve();
      });
    });
  });
}

function emitTicketUpdate(ticket) {
  // Notify the customer, agent, and delivery person
  if (ticket.customer_id) socketService.emitToUser(ticket.customer_id, 'ticket_update', { type: 'single', ticket });
  if (ticket.agent_id) socketService.emitToUser(ticket.agent_id, 'ticket_update', { type: 'single', ticket });
  if (ticket.delivery_id) socketService.emitToUser(ticket.delivery_id, 'ticket_update', { type: 'single', ticket });
  
  // Also notify all staff roles (admin, manager, agent, chef, delivery) to refresh lists
  socketService.emitToRole('admin', 'ticket_update', { type: 'refresh' });
  socketService.emitToRole('manager', 'ticket_update', { type: 'refresh' });
  socketService.emitToRole('agent', 'ticket_update', { type: 'refresh' });
  socketService.emitToRole('chef', 'ticket_update', { type: 'refresh' });
  socketService.emitToRole('delivery', 'ticket_update', { type: 'refresh' });
}

// State Machine Validator
function validateTransition(role, currentStatus, newStatus) {
  role = (role || '').trim().toLowerCase();
  currentStatus = (currentStatus || '').trim().toLowerCase();
  newStatus = (newStatus || '').trim().toLowerCase();
  
  console.log(`VALIDATE: Role=${role}, From=${currentStatus}, To=${newStatus}`);
  if (currentStatus === newStatus) return true;
  if (role === 'admin' || role === 'manager') return true;

  const allowedAgentTransitions = {
    'new': ['assigned', 'in_progress', 'preparing'],
    'open': ['assigned', 'in_progress', 'preparing'],
    'assigned': ['in_progress', 'waiting_for_customer', 'resolved', 'escalated', 'preparing'],
    'in_progress': ['waiting_for_customer', 'pending_review', 'resolved', 'escalated'],
    'waiting_for_customer': ['in_progress', 'resolved', 'escalated'],
    'pending_review': ['in_progress', 'resolved', 'escalated'],
    'reopened': ['in_progress', 'resolved', 'escalated'],
    'escalated': ['in_progress', 'resolved', 'closed'],
    'resolved': ['closed', 'reopened'],
    'closed': ['reopened'],
    'pending': ['accepted', 'cancelled', 'preparing'],
    'accepted': ['preparing', 'delayed', 'cancelled', 'pending'],
    'preparing': ['ready', 'delayed', 'completed', 'pending'],
    'ready': ['out_for_delivery', 'delivered', 'completed'],
    'delayed': ['preparing', 'ready', 'cancelled'],
    'out_for_delivery': ['delivered', 'completed'],
    'delivered': ['completed'],
    'completed': ['refund_requested'],
    'refund_requested': ['refund_approved', 'refund_rejected']
  };

  const allowedCustomerTransitions = {
    'resolved': ['closed', 'reopened'],
    'pending': ['cancelled'],
    'completed': ['refund_requested']
  };

  const allowedDeliveryTransitions = {
    'ready': ['out_for_delivery'],
    'out_for_delivery': ['delivered'],
    'delivered': ['completed']
  };

  if (role === 'agent' || role === 'chef') {
    return (allowedAgentTransitions[currentStatus] || []).includes(newStatus);
  } else if (role === 'customer') {
    return (allowedCustomerTransitions[currentStatus] || []).includes(newStatus);
  } else if (role === 'delivery') {
    return (allowedDeliveryTransitions[currentStatus] || []).includes(newStatus);
  }

  return false;
}

exports.getTickets = (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const offset = (page - 1) * limit;

  let query = `
    SELECT t.*, c.username as customer_name, a.username as agent_name, d.username as delivery_name 
    FROM tickets t
    JOIN users c ON t.customer_id = c.id
    LEFT JOIN users a ON t.agent_id = a.id
    LEFT JOIN users d ON t.delivery_id = d.id
  `;
  let params = [];

  const filter = req.query.filter || 'active';
  
  let whereClauses = [];
  
  if (req.user.branch_id) {
    whereClauses.push("t.branch_id = ?");
    params.push(req.user.branch_id);
  }
  
  if (req.user.role === 'customer') {
    whereClauses.push("t.customer_id = ?");
    params.push(req.user.id);
  } else if (req.user.role === 'agent' || req.user.role === 'chef') {
    whereClauses.push("(t.agent_id = ? OR t.agent_id IS NULL)");
    params.push(req.user.id);
  } else if (req.user.role === 'delivery') {
    whereClauses.push("(t.delivery_id = ? OR t.delivery_id IS NULL)");
    params.push(req.user.id);
  }

  if (filter === 'active') {
    whereClauses.push("t.status != 'closed'");
  } else if (filter === 'closed') {
    whereClauses.push("t.status = 'closed'");
  }

  if (whereClauses.length > 0) {
    query += " WHERE " + whereClauses.join(" AND ");
  }

  query += " ORDER BY t.updated_at DESC LIMIT ? OFFSET ?";
  params.push(limit, offset);

  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to gather ticket matrix rows." });
    res.json(rows);
  });
};

exports.createTicket = (req, res) => {
  const { title, description, priority, cart, branch_id, subtotal, tax, service_fee, delivery_fee, total, scheduled_date, scheduled_time } = req.body;
  if (!title || !description) {
    return res.status(400).json({ error: "Title and description fields cannot be empty." });
  }

  const selectedPriority = priority || 'medium';
  const selectedBranch = branch_id || req.user.branch_id || 1;

  db.run(
    `INSERT INTO tickets (title, description, priority, customer_id, branch_id, subtotal, tax, service_fee, delivery_fee, total, scheduled_date, scheduled_time, status) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [title, description, selectedPriority, req.user.id, selectedBranch, subtotal || 0, tax || 0, service_fee || 0, delivery_fee || 0, total || 0, scheduled_date || null, scheduled_time || null],
    function (err) {
      if (err) return res.status(500).json({ error: "Failed to initialize ticket row logs." });
      const ticketId = this.lastID;

      // Insert cart items
      if (cart && Array.isArray(cart)) {
        cart.forEach(item => {
          db.run("INSERT INTO order_items (ticket_id, menu_item_id, quantity, price) VALUES (?, ?, ?, ?)",
            [ticketId, item.menu_item_id, item.quantity, item.price]);
        });
      }

      const ticketObj = { id: ticketId, customer_id: req.user.id, agent_id: null };
      
      auditService.logAudit('TICKET_CREATED', req.user.id, 'ticket', ticketId);
      auditService.logTicketActivity(ticketId, req.user.id, 'CREATED', 'Order was created by customer.');
      notificationService.trigger('NEW_TICKET', ticketObj, { actor_id: req.user.id });
      emitTicketUpdate({ id: ticketId, customer_id: req.user.id, agent_id: null, status: 'pending' });

      res.status(201).json({ id: ticketId, title, description, priority: selectedPriority, status: 'pending' });
    }
  );
};

const viewedCache = new Map();

exports.getTicketDetails = (req, res) => {
  const { id } = req.params;
  db.get(
    `SELECT t.*, c.username as customer_name, a.username as agent_name, d.username as delivery_name 
     FROM tickets t 
     JOIN users c ON t.customer_id = c.id 
     LEFT JOIN users a ON t.agent_id = a.id 
     LEFT JOIN users d ON t.delivery_id = d.id 
     WHERE t.id = ?`,
    [id],
    (err, ticket) => {
      if (err || !ticket) return res.status(404).json({ error: "Ticket index missing." });

      if (req.user.role === 'customer' && ticket.customer_id !== req.user.id) {
        return res.status(403).json({ error: "Access violation." });
      }

      if (req.user.role === 'agent' || req.user.role === 'admin' || req.user.role === 'delivery') {
        const cacheKey = `${req.user.id}-${id}`;
        const lastViewed = viewedCache.get(cacheKey);
        const now = Date.now();
        if (!lastViewed || now - lastViewed > 60000) { // 1 minute debounce
          viewedCache.set(cacheKey, now);
          auditService.logTicketActivity(id, req.user.id, 'VIEWED', `Personnel reviewed the dossier.`);
        }
      }

      db.all(
        `SELECT h.*, u.username as actor_name FROM ticket_history h 
         JOIN users u ON h.changed_by = u.id 
         WHERE h.ticket_id = ? ORDER BY h.changed_at DESC`,
        [id],
        (err, history) => {
          if (err) history = [];
          
          db.all(
            `SELECT a.*, u.username as actor_name, u.role as actor_role FROM ticket_activities a
             JOIN users u ON a.user_id = u.id
             WHERE a.ticket_id = ? ORDER BY a.created_at DESC`,
            [id],
            (err, activities) => {
               if (err) activities = [];
               res.json({ ticket, history, activities });
            }
          );
        }
      );
    }
  );
};

exports.updateStatus = (req, res) => {
  const { id } = req.params;
  let { status } = req.body;

  // Backend safeguard: If a cached frontend sends 'completed' instead of 'ready'
  if (req.user.role === 'chef' && status === 'completed') {
    status = 'ready';
  }

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket record missing." });

    if (!validateTransition(req.user.role, ticket.status, status)) {
      console.log(`REJECTED TRANSITION: Role=${req.user.role}, TicketStatus='${ticket.status}', TargetStatus='${status}'`);
      return res.status(400).json({ error: `Invalid transition from '${ticket.status}' to '${status}' for role ${req.user.role}.` });
    }

    const previousStatus = ticket.status;
    db.serialize(() => {
      db.run("UPDATE tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [status, id]);
      
      // AUTO-DECREMENT INVENTORY on "preparing" transition
      if (status === 'preparing' && previousStatus !== 'preparing') {
        decrementInventory(id).catch(err => console.error("Inventory decrement failed:", err));
      }

      db.run("INSERT INTO ticket_history (ticket_id, changed_by, status_from, status_to) VALUES (?, ?, ?, ?)", [
        id, req.user.id, previousStatus, status
      ]);

      auditService.logAudit('STATUS_CHANGED', req.user.id, 'ticket', id, { from: previousStatus, to: status });
      auditService.logTicketActivity(id, req.user.id, 'STATUS_CHANGE', `Status changed to ${status}.`);

      if (status === 'resolved') {
        notificationService.trigger('TICKET_RESOLVED', ticket, { actor_id: req.user.id });
      } else {
        notificationService.trigger('STATUS_CHANGED', ticket, { status, actor_id: req.user.id });
      }
      
      emitTicketUpdate({ ...ticket, status });

      res.json({ success: true, status });
    });
  });
};

exports.assignTicket = (req, res) => {
  const { id } = req.params;
  const { agent_id } = req.body;

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket record missing." });

    db.run("UPDATE tickets SET agent_id = ?, status = 'assigned', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [agent_id, id], function (err) {
      if (err) return res.status(500).json({ error: "Assignment modification error." });

      auditService.logAudit('TICKET_ASSIGNED', req.user.id, 'ticket', id, { agent_id });
      auditService.logTicketActivity(id, req.user.id, 'ASSIGNED', `Ticket assigned to agent ID ${agent_id}.`);
      
      const updatedTicket = { ...ticket, agent_id };
      notificationService.trigger('TICKET_ASSIGNED', updatedTicket, { actor_id: req.user.id, old_agent_id: ticket.agent_id });
      emitTicketUpdate(updatedTicket);

      res.json({ success: true });
    });
  });
};

exports.assignDelivery = (req, res) => {
  const { id } = req.params;
  const { delivery_id } = req.body;

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket record missing." });

    db.get("SELECT role FROM users WHERE id = ?", [delivery_id], (err, user) => {
      if (err || !user) return res.status(404).json({ error: "Delivery user not found." });
      if (user.role !== 'delivery') return res.status(400).json({ error: "User is not a delivery person." });

      db.run("UPDATE tickets SET delivery_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [delivery_id, id], function (err) {
        if (err) return res.status(500).json({ error: "Delivery assignment error." });

        auditService.logAudit('DELIVERY_ASSIGNED', req.user.id, 'ticket', id, { delivery_id });
        auditService.logTicketActivity(id, req.user.id, 'DELIVERY_ASSIGNED', `Delivery person ID ${delivery_id} assigned.`);

        const updatedTicket = { ...ticket, delivery_id };
        notificationService.trigger('DELIVERY_ASSIGNED', updatedTicket, { actor_id: req.user.id });
        emitTicketUpdate(updatedTicket);

        res.json({ success: true });
      });
    });
  });
};

exports.markPickedUp = (req, res) => {
  const { id } = req.params;

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket record missing." });
    if (!validateTransition(req.user.role, ticket.status, 'out_for_delivery')) {
      return res.status(400).json({ error: "Invalid transition. Ticket must be 'ready' to pick up." });
    }

    db.run("UPDATE tickets SET status = 'out_for_delivery', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id], function (err) {
      if (err) return res.status(500).json({ error: "Failed to update delivery status." });

      db.run("INSERT INTO ticket_history (ticket_id, changed_by, status_from, status_to) VALUES (?, ?, ?, ?)", [id, req.user.id, ticket.status, 'out_for_delivery']);
      auditService.logAudit('ORDER_PICKED_UP', req.user.id, 'ticket', id, { from: ticket.status, to: 'out_for_delivery' });
      auditService.logTicketActivity(id, req.user.id, 'PICKED_UP', 'Order picked up for delivery.');
      notificationService.trigger('ORDER_PICKED_UP', ticket, { actor_id: req.user.id });
      emitTicketUpdate({ ...ticket, status: 'out_for_delivery' });

      res.json({ success: true, status: 'out_for_delivery' });
    });
  });
};

exports.confirmDelivery = (req, res) => {
  const { id } = req.params;

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket record missing." });
    if (!validateTransition(req.user.role, ticket.status, 'delivered')) {
      return res.status(400).json({ error: "Invalid transition. Ticket must be 'out_for_delivery' to confirm delivery." });
    }

    db.run("UPDATE tickets SET status = 'delivered', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id], function (err) {
      if (err) return res.status(500).json({ error: "Failed to confirm delivery." });

      db.run("INSERT INTO ticket_history (ticket_id, changed_by, status_from, status_to) VALUES (?, ?, ?, ?)", [id, req.user.id, ticket.status, 'delivered']);
      auditService.logAudit('ORDER_DELIVERED', req.user.id, 'ticket', id, { from: ticket.status, to: 'delivered' });
      auditService.logTicketActivity(id, req.user.id, 'DELIVERED', 'Order delivered successfully.');
      notificationService.trigger('ORDER_DELIVERED', ticket, { actor_id: req.user.id });
      emitTicketUpdate({ ...ticket, status: 'delivered' });

      res.json({ success: true, status: 'delivered' });
    });
  });
};

exports.getTicketComments = (req, res) => {
  const { id } = req.params;
  db.get("SELECT customer_id FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket not found." });
    if (req.user.role === 'customer' && ticket.customer_id !== req.user.id) {
      return res.status(403).json({ error: "Access violation." });
    }
    db.all(
      "SELECT c.*, u.username as author_name, u.role as author_role FROM ticket_comments c JOIN users u ON c.user_id = u.id WHERE c.ticket_id = ? ORDER BY c.created_at ASC",
      [id],
      (err, comments) => {
        if (err) return res.status(500).json({ error: "Failed to retrieve comments." });
        res.json(comments);
      }
    );
  });
};

exports.addTicketComment = (req, res) => {
  const { id } = req.params;
  const { message } = req.body;

  if (!message) return res.status(400).json({ error: "Message cannot be empty." });

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket not found." });
    if (req.user.role === 'customer' && ticket.customer_id !== req.user.id) {
      return res.status(403).json({ error: "Access violation." });
    }

    db.run("INSERT INTO ticket_comments (ticket_id, user_id, message) VALUES (?, ?, ?)", [id, req.user.id, message], function (err) {
      if (err) return res.status(500).json({ error: "Failed to post comment." });
      
      const commentId = this.lastID;
      
      auditService.logAudit('COMMENT_ADDED', req.user.id, 'ticket', id);
      auditService.logTicketActivity(id, req.user.id, 'COMMENT', 'Added a new comment.');

      if (req.user.role === 'customer') {
        notificationService.trigger('CUSTOMER_REPLY', ticket, { actor_id: req.user.id });
      } else {
        notificationService.trigger('AGENT_REPLY', ticket, { actor_id: req.user.id });
      }

      res.status(201).json({ id: commentId, ticket_id: id, user_id: req.user.id, message });
    });
  });
};

// NEW API ENDPOINTS (Accept, Reject, Escalate)

exports.acceptResolution = (req, res) => {
  const { id } = req.params;
  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket not found." });
    
    if (ticket.status !== 'resolved') {
      return res.status(400).json({ error: "Ticket is not in resolved state." });
    }

    db.run("UPDATE tickets SET status = 'closed', resolution_accepted = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id], (err) => {
      if (err) return res.status(500).json({ error: "Failed to accept resolution." });

      auditService.logAudit('RESOLUTION_ACCEPTED', req.user.id, 'ticket', id);
      auditService.logTicketActivity(id, req.user.id, 'ACCEPTED', 'Customer accepted the resolution.');
      notificationService.trigger('SOLUTION_ACCEPTED', ticket, { actor_id: req.user.id });

      res.json({ success: true, message: "Resolution accepted. Ticket closed." });
    });
  });
};

exports.rejectResolution = (req, res) => {
  const { id } = req.params;
  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket not found." });
    
    if (ticket.status !== 'resolved') {
      return res.status(400).json({ error: "Ticket is not in resolved state." });
    }

    db.run("UPDATE tickets SET status = 'reopened', resolution_accepted = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id], (err) => {
      if (err) return res.status(500).json({ error: "Failed to reject resolution." });

      auditService.logAudit('RESOLUTION_REJECTED', req.user.id, 'ticket', id);
      auditService.logTicketActivity(id, req.user.id, 'REJECTED', 'Customer rejected the resolution. Ticket reopened.');
      notificationService.trigger('SOLUTION_REJECTED', ticket, { actor_id: req.user.id });

      res.json({ success: true, message: "Resolution rejected. Ticket reopened." });
    });
  });
};

exports.escalateTicket = (req, res) => {
  const { id } = req.params;
  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket not found." });

    db.run("UPDATE tickets SET status = 'escalated', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [id], (err) => {
      if (err) return res.status(500).json({ error: "Failed to escalate ticket." });

      auditService.logAudit('TICKET_ESCALATED', req.user.id, 'ticket', id);
      auditService.logTicketActivity(id, req.user.id, 'ESCALATED', 'Ticket was escalated.');
      notificationService.trigger('TICKET_ESCALATED', ticket, { actor_id: req.user.id });

      res.json({ success: true, message: "Ticket escalated successfully." });
    });
  });
};

exports.requestApproval = (req, res) => {
  const { id } = req.params;
  const { comments } = req.body;

  db.get("SELECT * FROM tickets WHERE id = ?", [id], (err, ticket) => {
    if (err || !ticket) return res.status(404).json({ error: "Ticket not found." });

    db.run("INSERT INTO ticket_approvals (ticket_id, requested_by, comments) VALUES (?, ?, ?)", [id, req.user.id, comments || null], function(err) {
      if (err) return res.status(500).json({ error: "Failed to request approval." });
      
      const approvalId = this.lastID;
      auditService.logAudit('APPROVAL_REQUESTED', req.user.id, 'ticket', id);
      auditService.logTicketActivity(id, req.user.id, 'APPROVAL_REQUESTED', 'Command Authorization Requested.');
      
      db.run("INSERT INTO notifications (user_id, message, ticket_id, actor_id) SELECT id, ?, ?, ? FROM users WHERE role = 'admin'", [`Command Authorization Requested for Ticket #${id}`, id, req.user.id]);

      res.status(201).json({ success: true, approval_id: approvalId });
    });
  });
};

exports.getTicketApprovals = (req, res) => {
  const { id } = req.params;
  
  db.all(
    `SELECT a.*, req.username as requester_name, app.username as approver_name 
     FROM ticket_approvals a 
     JOIN users req ON a.requested_by = req.id 
     LEFT JOIN users app ON a.approved_by = app.id 
     WHERE a.ticket_id = ? ORDER BY a.created_at DESC`, 
    [id], 
    (err, approvals) => {
      if (err) return res.status(500).json({ error: "Failed to fetch approvals." });
      res.json(approvals);
    }
  );
};

exports.signApproval = (req, res) => {
  const { id } = req.params; // this is the approval ID
  const { decision, comments } = req.body; // 'approved' or 'rejected'
  
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: "Invalid decision. Use 'approved' or 'rejected'." });
  }

  db.get("SELECT * FROM ticket_approvals WHERE id = ?", [id], (err, approval) => {
    if (err || !approval) return res.status(404).json({ error: "Approval request not found." });
    if (approval.status !== 'pending') return res.status(400).json({ error: "Approval already processed." });

    db.run(
      "UPDATE ticket_approvals SET status = ?, approved_by = ?, resolved_at = CURRENT_TIMESTAMP, comments = ? WHERE id = ?",
      [decision, req.user.id, comments || null, id],
      function(err) {
        if (err) return res.status(500).json({ error: "Failed to sign approval." });

        const activityDesc = decision === 'approved' ? 'Command Authorization Granted.' : 'Command Authorization Denied.';
        auditService.logAudit(`APPROVAL_${decision.toUpperCase()}`, req.user.id, 'ticket_approval', id);
        auditService.logTicketActivity(approval.ticket_id, req.user.id, `APPROVAL_${decision.toUpperCase()}`, activityDesc);
        
        db.run("INSERT INTO notifications (user_id, message, ticket_id, actor_id) VALUES (?, ?, ?, ?)", [approval.requested_by, `Your command authorization request for Ticket #${approval.ticket_id} was ${decision}.`, approval.ticket_id, req.user.id]);

        res.json({ success: true, status: decision });
      }
    );
  });
};

