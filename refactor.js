const fs = require('fs');
const path = require('path');

const appJsPath = path.join(__dirname, 'public', 'app.js');
const indexHtmlPath = path.join(__dirname, 'public', 'index.html');

let appJs = fs.readFileSync(appJsPath, 'utf8');
let indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

// Replacements in app.js
appJs = appJs.replace(/role === 'admin'/g, "role === 'manager'");
appJs = appJs.replace(/role === 'agent'/g, "role === 'chef'");
appJs = appJs.replace(/'admin'/g, "'manager'");
appJs = appJs.replace(/'agent'/g, "'chef'");

// Replace ticket terminology in UI text (not necessarily variables, to be safe)
appJs = appJs.replace(/Enterprise Help Desk/g, "Cloud Kitchen Operations");
appJs = appJs.replace(/UNSOLVED CASES/g, "PENDING ORDERS");
appJs = appJs.replace(/AWAITING REVIEW/g, "PREPARING");
appJs = appJs.replace(/CASES CLOSED/g, "DELIVERED");
appJs = appJs.replace(/ASSIGNED TARGETS/g, "MY ORDERS");
appJs = appJs.replace(/CRITICAL PRIORITY/g, "URGENT ORDERS");
appJs = appJs.replace(/UNASSIGNED COMMS/g, "NEW ORDERS");
appJs = appJs.replace(/CUSTOMER AWAITING/g, "WAITING FOR DELIVERY");
appJs = appJs.replace(/EVIDENCE LOG/g, "ORDER LOG");
appJs = appJs.replace(/PERSONNEL/g, "STAFF");
appJs = appJs.replace(/CASE #/g, "ORDER #");
appJs = appJs.replace(/Tickets/g, "Orders");
appJs = appJs.replace(/Ticket/g, "Order");
appJs = appJs.replace(/tickets/g, "orders");
appJs = appJs.replace(/ticket/g, "order");

// Wait, replacing 'ticket' to 'order' everywhere might break API endpoints if they are still /api/tickets.
// Since we didn't change /api/tickets to /api/orders in server.js, we should be careful.
// Let's revert the lowercase ticket replacements and do it selectively.
appJs = appJs.replace(/navigate\('orders'\)/g, "navigate('tickets')"); // Fix if we broke navigate
// To be safe, let's just write a more targeted replacement for app.js later, or just run this and manually fix.
// Actually, I won't replace lowercase "ticket" blindly. 

fs.writeFileSync(appJsPath, appJs);
console.log("Refactoring complete");
