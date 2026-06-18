const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const { createServer } = require('http');
const { execSync } = require('child_process');
const multer = require('multer');
const { initializeDatabase, db } = require('./database');
const socketService = require('./services/socketService');




const authController = require('./controllers/authController');
const userController = require('./controllers/userController');
const ticketController = require('./controllers/ticketController');
const analyticsController = require('./controllers/analyticsController');
const inventoryController = require('./controllers/inventoryController');
const dbController = require('./controllers/dbController');


const { authenticate, requireRole } = require('./middleware/auth');

const app = express();
const httpServer = createServer(app);
const io = socketService.init(httpServer, db);
const PORT = process.env.PORT || 3000;

const upload = multer({ dest: 'uploads/' });


// Automatic Port Clearing for Development
function clearPort(port) {
  try {
    console.log(`Cleaning up port ${port}...`);
    const output = execSync(`netstat -ano | findstr :${port}`).toString();
    const lines = output.split('\n').filter(line => line.trim() !== '');
    
    lines.forEach(line => {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && pid !== '0') {
        console.log(`Killing process ${pid} on port ${port}...`);
        execSync(`taskkill /F /PID ${pid}`);
      }
    });
  } catch (e) {
    // If no process is found, netstat might exit with error or return empty
    console.log(`Port ${port} is already clear.`);
  }
}

// Attach io to app for use in controllers
app.set('socketio', io);


app.use(express.json());
app.use(cookieParser());

// Basic Security Headers Middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// AUTH API ROUTES
app.post('/api/auth/register', authController.register);
app.post('/api/auth/login', authController.login);
app.post('/api/auth/logout', authenticate, authController.logout);
app.get('/api/auth/me', authController.me);

// DATABASE MANAGEMENT API ROUTES
app.get('/api/admin/db/export', authenticate, requireRole(['admin']), dbController.exportDatabase);
app.post('/api/admin/db/import', authenticate, requireRole(['admin']), upload.single('database'), dbController.importDatabase);

// USER PROVISIONING API ROUTES
app.get('/api/users', authenticate, requireRole(['admin']), userController.getAllUsers);
app.post('/api/users', authenticate, requireRole(['admin']), userController.createUser);
app.put('/api/users/:id', authenticate, requireRole(['admin']), userController.updateUser);

// TICKETS ENGINE API ROUTES
app.put('/api/tickets/:id/status', authenticate, ticketController.updateStatus);
app.get('/api/tickets', authenticate, ticketController.getTickets);
app.post('/api/tickets', authenticate, ticketController.createTicket);
app.get('/api/tickets/:id', authenticate, ticketController.getTicketDetails);
app.put('/api/tickets/:id/assign', authenticate, requireRole(['admin', 'agent']), ticketController.assignTicket);
app.put('/api/tickets/:id/assign-delivery', authenticate, requireRole(['admin', 'manager']), ticketController.assignDelivery);
app.put('/api/tickets/:id/pickup', authenticate, requireRole(['delivery']), ticketController.markPickedUp);
app.put('/api/tickets/:id/confirm-delivery', authenticate, requireRole(['delivery']), ticketController.confirmDelivery);
app.get('/api/tickets/:id/comments', authenticate, ticketController.getTicketComments);
app.post('/api/tickets/:id/comments', authenticate, ticketController.addTicketComment);
app.put('/api/tickets/:id/accept', authenticate, requireRole(['customer']), ticketController.acceptResolution);
app.put('/api/tickets/:id/reject', authenticate, requireRole(['customer']), ticketController.rejectResolution);
app.put('/api/tickets/:id/escalate', authenticate, requireRole(['agent', 'admin']), ticketController.escalateTicket);

// APPROVALS API ROUTES
app.post('/api/tickets/:id/approvals', authenticate, requireRole(['agent', 'admin']), ticketController.requestApproval);
app.get('/api/tickets/:id/approvals', authenticate, ticketController.getTicketApprovals);
app.post('/api/approvals/:id/sign', authenticate, requireRole(['admin']), ticketController.signApproval);


// ANALYTICS CORE API ROUTE
app.get('/api/analytics/summary', authenticate, requireRole(['admin', 'agent', 'manager', 'chef', 'delivery']), analyticsController.getSummary);
app.get('/api/dashboard/customer', authenticate, requireRole(['customer']), analyticsController.getCustomerDashboard);
app.get('/api/dashboard/agent', authenticate, requireRole(['agent', 'chef']), analyticsController.getAgentDashboard);
app.get('/api/dashboard/admin', authenticate, requireRole(['admin', 'manager']), analyticsController.getAdminDashboard);
app.get('/api/dashboard/delivery', authenticate, requireRole(['delivery']), analyticsController.getDeliveryDashboard);

// INVENTORY MANAGEMENT API ROUTES
app.get('/api/inventory', authenticate, requireRole(['admin', 'manager', 'chef']), inventoryController.getInventory);
app.put('/api/inventory/:id', authenticate, requireRole(['admin', 'manager', 'chef']), inventoryController.updateStock);
app.get('/api/inventory/low-stock', authenticate, requireRole(['admin', 'manager', 'chef']), inventoryController.getLowStock);

// MENU AND BRANCHES API ROUTES
const menuController = require('./controllers/menuController');
app.get('/api/menu', authenticate, menuController.getMenu);
app.get('/api/branches', authenticate, menuController.getBranches);

// NOTIFICATIONS BULK API ROUTES
app.get('/api/notifications', authenticate, (req, res) => {
  db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to read notifications." });
    res.json(rows);
  });
});

app.put('/api/notifications/read', authenticate, (req, res) => {
  const { id } = req.body;
  if (id) {
    db.run("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", [id, req.user.id], (err) => {
      if (err) return res.status(500).json({ error: "Failed to update notification state." });
      res.json({ success: true });
    });
  } else {
    db.run("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.id], (err) => {
      if (err) return res.status(500).json({ error: "Failed to update notification states." });
      res.json({ success: true });
    });
  }
});
// Strict API 404 handler to prevent HTML SPA fallback
app.use('/api', (req, res) => {
  res.status(404).json({ error: "API Endpoint Not Found or Method Unsupported" });
});

// Global Error Handling Middleware
app.use((err, req, res, next) => {
  console.error("Global System Exception:", err.stack);
  res.status(500).json({ error: "Critical System Error: Administrator intervention required." });
});

// Fallback path catcher targeting Client SPA Router mappings
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Bootstrap application instance sequentially
initializeDatabase().then(() => {
  clearPort(PORT);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`Enterprise Cloud Kitchen running on http://localhost:${PORT}`);
    console.log(`=======================================================`);
  });
}).catch(err => {
  console.error("Critical System Crash: Failed to configure operational tables.", err);
});
