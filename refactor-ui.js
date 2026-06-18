const fs = require('fs');
const path = require('path');

const appJsPath = path.join(__dirname, 'public', 'app.js');
let appJs = fs.readFileSync(appJsPath, 'utf8');

const replacements = {
  "UNSOLVED CASES": "PENDING ORDERS",
  "AWAITING REVIEW": "PREPARING",
  "CASES CLOSED": "DELIVERED",
  "ASSIGNED TARGETS": "MY ORDERS",
  "CRITICAL PRIORITY": "URGENT ORDERS",
  "UNASSIGNED COMMS": "NEW ORDERS",
  "CUSTOMER AWAITING": "WAITING FOR DELIVERY",
  "GLOBAL INTELLIGENCE": "KITCHEN CAPACITY",
  "ESCALATION RED ZONE": "DELAYED ORDERS",
  "AGENT WORKLOAD METRICS": "CHEF WORKLOAD METRICS",
  "RECENT CUSTOMER INTEL": "RECENT KITCHEN ACTIVITY",
  "COMMAND AUTHORIZATION(S) PENDING SIGNATURE": "ORDERS PENDING APPROVAL",
  "VIEW DOSSIER": "VIEW ORDER",
  "Create Ticket": "New Order",
  "Create New Ticket": "New Order",
  "TICKET MATRIX": "ORDER BOARD",
  "Ticket Details": "Order Details",
  "TICKET #": "ORDER #",
  "CASE #": "ORDER #",
  "EVIDENCE LOG": "ORDERS",
  "PERSONNEL": "STAFF",
  "Authorized Personnel Only": "Staff Only",
  "Access Terminal": "Operations Terminal",
  "No recent customer intel intercepted": "No recent activity recorded",
  "Dossier accepted.": "Registration accepted."
};

for (const [key, val] of Object.entries(replacements)) {
  appJs = appJs.split(key).join(val);
}

fs.writeFileSync(appJsPath, appJs);

const indexHtmlPath = path.join(__dirname, 'public', 'index.html');
let indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
indexHtml = indexHtml.replace('Enterprise Help Desk', 'Cloud Kitchen Operations');
fs.writeFileSync(indexHtmlPath, indexHtml);

console.log("Exact replacements complete");
