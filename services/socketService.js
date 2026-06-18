const { db } = require('../database');

let io;

function init(server, dbInstance) {
  const database = dbInstance || db;
  const { Server } = require('socket.io');
  io = new Server(server, {
    cors: { origin: '*' }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on('authenticate', ({ token }) => {
      if (!token) return;
      database.get(
        "SELECT s.*, u.username, u.role, u.is_active FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?",
        [token],
        (err, session) => {
          if (err || !session || session.is_active === 0 || new Date(session.expires_at) < new Date()) {
            return;
          }
          socket.join(`user_${session.user_id}`);
          socket.join(`role_${session.role}`);
          console.log(`User ${session.user_id} (${session.role}) authenticated on socket ${socket.id}`);
        }
      );
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
}

function emitToUser(userId, event, data) {
  if (!io) return;
  io.to(`user_${userId}`).emit(event, data);
}

function emitToRole(role, event, data) {
  if (!io) return;
  io.to(`role_${role}`).emit(event, data);
}

function emitAll(event, data) {
  if (!io) return;
  io.emit(event, data);
}

module.exports = { init, emitToUser, emitToRole, emitAll };
