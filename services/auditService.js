const { db } = require('../database');

/**
this is athitication feture
**/

/**
 * Logs an immutable audit event
 */
exports.logAudit = (action_type, performed_by, entity_type, entity_id, metadata = {}) => {
  db.run(
    "INSERT INTO audit_logs (action_type, performed_by, entity_type, entity_id, metadata) VALUES (?, ?, ?, ?, ?)",
    [action_type, performed_by, entity_type, entity_id, JSON.stringify(metadata)],
    (err) => {
      if (err) console.error("Failed to write audit log:", err);
    }
  );
};

/**
 * Logs a granular ticket activity timeline event
 */
exports.logTicketActivity = (ticket_id, user_id, activity_type, description) => {
  db.run(
    "INSERT INTO ticket_activities (ticket_id, user_id, activity_type, description) VALUES (?, ?, ?, ?)",
    [ticket_id, user_id, activity_type, description],
    (err) => {
      if (err) console.error("Failed to write ticket activity log:", err);
    }
  );
};
