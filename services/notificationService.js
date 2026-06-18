const { db } = require('../database');
const socketService = require('./socketService');


/**
 * Dispatches a notification to specific roles or users
 */
function notifyUser(userId, message, ticketId = null, actorId = null) {
  if (!userId) return;
  db.run("INSERT INTO notifications (user_id, message, ticket_id, actor_id) VALUES (?, ?, ?, ?)", [userId, message, ticketId, actorId], function(err) {
    if (err) console.error("Failed to send notification:", err);
    else {
      socketService.emitToUser(userId, 'notification', {
        id: this.lastID,
        user_id: userId,
        message,
        ticket_id: ticketId,
        actor_id: actorId,
        is_read: 0,
        created_at: new Date().toISOString()
      });
    }
  });
}

function notifyDelivery(message, ticketId = null, actorId = null) {
  db.all("SELECT id FROM users WHERE role = 'delivery'", [], (err, deliverers) => {
    if (err || !deliverers) return;
    deliverers.forEach(d => notifyUser(d.id, message, ticketId, actorId));
  });
}

function notifyAdmins(message, ticketId = null, actorId = null) {
  db.all("SELECT id FROM users WHERE role = 'admin'", [], (err, admins) => {
    if (err || !admins) return;
    admins.forEach(admin => notifyUser(admin.id, message, ticketId, actorId));
  });
}

function notifyAgents(message, ticketId = null, actorId = null) {
  db.all("SELECT id FROM users WHERE role = 'agent'", [], (err, agents) => {
    if (err || !agents) return;
    agents.forEach(agent => notifyUser(agent.id, message, ticketId, actorId));
  });
}

/**
 * Handles the 8 enterprise trigger scenarios
 */
exports.trigger = (scenario, ticket, metadata = {}) => {
  const { id: ticketId, customer_id, agent_id } = ticket;
  const actorId = metadata.actor_id || null;
  let message = '';

  switch (scenario) {
    case 'NEW_TICKET': // Scenario 1
      message = `New ticket #${ticketId} created by customer.`;
      notifyAdmins(message, ticketId, actorId);
      notifyAgents(message, ticketId, actorId);
      notifyDelivery(`Incoming Order #${ticketId}`, ticketId, actorId);
      if (agent_id) notifyUser(agent_id, message, ticketId, actorId);
      break;

    case 'ORDER_ACCEPTED':
      message = `Order #${ticketId} accepted.`;
      notifyAdmins(message, ticketId, actorId);
      notifyDelivery(`Order #${ticketId} accepted.`, ticketId, actorId);
      break;

    case 'ORDER_PREPARING':
      if (ticket.delivery_id) {
        notifyUser(ticket.delivery_id, `Assigned Order #${ticketId} is now preparing.`, ticketId, actorId);
      }
      break;

    case 'ORDER_READY':
      notifyDelivery(`Order #${ticketId} is ready for pickup!`, ticketId, actorId);
      if (ticket.delivery_id) {
        notifyUser(ticket.delivery_id, `Your assigned Order #${ticketId} is ready!`, ticketId, actorId);
      }
      break;

    case 'TICKET_ASSIGNED': // Scenario 2
      message = `Ticket #${ticketId} has been assigned.`;
      notifyUser(agent_id, `You have been assigned to ticket #${ticketId}.`, ticketId, actorId);
      notifyUser(customer_id, `Your ticket #${ticketId} has been assigned to an agent.`, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      if (metadata.old_agent_id) {
        notifyUser(metadata.old_agent_id, `Ticket #${ticketId} has been reassigned from you to another agent.`, ticketId, actorId);
      }
      break;

    case 'AGENT_REPLY': // Scenario 3
      message = `Agent replied to ticket #${ticketId}.`;
      notifyUser(customer_id, message, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'CUSTOMER_REPLY': // Scenario 4
      message = `Customer replied to ticket #${ticketId}.`;
      if (agent_id) notifyUser(agent_id, message, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'TICKET_RESOLVED': // Scenario 5
      message = `Ticket #${ticketId} has been marked as resolved by agent.`;
      notifyUser(customer_id, `Your ticket #${ticketId} has been resolved. Please review and accept the solution.`, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'SOLUTION_ACCEPTED': // Scenario 6
      message = `Customer accepted solution for ticket #${ticketId}. Ticket is now closed.`;
      if (agent_id) notifyUser(agent_id, message, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'SOLUTION_REJECTED': // Scenario 7
      message = `Customer rejected solution for ticket #${ticketId}. Ticket reopened.`;
      if (agent_id) notifyUser(agent_id, message, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'TICKET_REOPENED': // Scenario 8
      message = `Ticket #${ticketId} was reopened.`;
      if (agent_id) notifyUser(agent_id, message, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'TICKET_ESCALATED':
      message = `Ticket #${ticketId} has been ESCALATED.`;
      notifyAdmins(message, ticketId, actorId);
      if (agent_id) notifyUser(agent_id, message, ticketId, actorId);
      break;

    case 'DELIVERY_ASSIGNED':
      message = `Delivery assigned for ticket #${ticketId}.`;
      notifyUser(ticket.delivery_id, `You have been assigned to deliver order #${ticketId}.`, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'ORDER_PICKED_UP':
      message = `Order #${ticketId} has been picked up for delivery.`;
      notifyUser(ticket.customer_id, `Your order #${ticketId} has been picked up.`, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'ORDER_IN_TRANSIT':
      notifyUser(ticket.customer_id, `Your order #${ticketId} is out for delivery!`, ticketId, actorId);
      break;

    case 'ORDER_DELIVERED':
      message = `Order #${ticketId} has been delivered.`;
      notifyUser(ticket.customer_id, `Your order #${ticketId} has been delivered! Enjoy your meal!`, ticketId, actorId);
      notifyAdmins(message, ticketId, actorId);
      break;

    case 'STATUS_CHANGED':
      message = `Ticket #${ticketId} status changed to '${metadata.status}'.`;
      notifyAdmins(message, ticketId, actorId);
      if (customer_id !== actorId) notifyUser(customer_id, message, ticketId, actorId);
      if (agent_id && agent_id !== actorId) notifyUser(agent_id, message, ticketId, actorId);
      
      if (metadata.status === 'accepted') exports.trigger('ORDER_ACCEPTED', ticket, metadata);
      if (metadata.status === 'preparing') exports.trigger('ORDER_PREPARING', ticket, metadata);
      if (metadata.status === 'ready') exports.trigger('ORDER_READY', ticket, metadata);
      break;

    default:
      console.warn("Unknown notification scenario:", scenario);
  }
};
