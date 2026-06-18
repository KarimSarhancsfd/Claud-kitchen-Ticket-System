================================================================================
CLOUD KITCHEN OPERATIONS - TESTING GUIDE
================================================================================

🚀 QUICK START
---------------
1. Install dependencies: npm install
2. Start the server: npm start
3. Access the application: http://localhost:3000

🔑 ACCESS CREDENTIALS
----------------------
| Role      | Username  | Password  | Access Level          |
|-----------|-----------|-----------|-----------------------|
| Admin     | admin     | 1         | Full System Control   |
| Manager   | manager   | 1         | User & Staff Mgmt     |
| Agent     | agent     | 1         | Ticket/Order Handling |
| Chef      | chef      | 1         | Kitchen Kanban/Stock  |
| Delivery  | delivery  | 1         | Pickup & Transit      |
| Customer  | customer  | 1         | Ordering & Tracking  |

🧪 TESTING SCENARIOS
--------------------

1. END-TO-END ORDER LIFECYCLE & DELIVERY EARLY VISIBILITY
   - [Customer]: Log in -> Go to MENU -> Add items to slip -> Set Date/Time -> TRANSMIT.
   - [Delivery]: Order instantly appears in Delivery Dashboard -> Delivery team monitors upcoming workload.
   - [Chef]: Log in -> Go to ORDERS -> Drag order from PENDING to PREPARING (Note: Timer starts).
   - [Admin]: (Optional) Log in -> Assign specific Delivery Person to balance workload.
   - [Chef]: Drag order from PREPARING to COMPLETED (Order becomes 'ready').
   - [Delivery]: Order moves to Ready For Pickup -> Delivery picks up order (moves to In Transit).
   - [Customer]: Open Order Tracker -> Track real-time progress and see assigned delivery person.
   - [Delivery]: Drag order to DELIVERED (CONFIRM DELIVERY).

WHY THIS WORKFLOW IS SUPERIOR:
* Better planning
* Better visibility
* Faster delivery
* Reduced delays
* Improved operational efficiency

2. REAL-TIME SYNC (WebSocket Test)
   - Open two different browsers (e.g., Chrome and Firefox).
   - Browser A: Log in as Customer -> Open Order Tracker.
   - Browser B: Log in as Admin -> Change the order status.
   - Observation: Browser A should update instantly without refreshing.

3. INVENTORY INTELLIGENCE
   - [Chef]: Go to STOCK -> Note the quantity of "Beef Patty".
   - [Customer]: Order a "Classic Burger".
   - [Chef]: Move order to PREPARING.
   - [Chef]: Check STOCK again -> Quantity should have decreased based on recipe.
   - [Chef]: Manually set "Beef Patty" to 0 in STOCK.
   - [Customer]: Refresh MENU -> "Classic Burger" should be hidden (Out of Stock).

4. COMMAND AUTHORIZATION (Admin Approval)
   - [Agent]: Open a ticket -> Click "REQUEST COMMAND AUTHORIZATION".
   - [Admin]: Go to DASHBOARD -> See "Authorization Queue" alert -> Evaluate and SIGN/DENY.
   - [Agent]: See the "AUTHORIZED" stamp appear on the ticket dossier.

5. SCHEDULING
   - [Customer]: Order a meal for tomorrow at 6:00 PM.
   - [Chef]: Check Kanban -> See the order with the scheduled time badge.

6. Database Backup & Restore
- Admin: Go to Dashboard -> Click "EXPORT DB" -> Save file locally.
- Admin: Click "IMPORT DB" -> Upload the saved file.
- Observation: System state is restored to the point of the export.


🛠️ TROUBLESHOOTING
------------------
- Port 3000 Busy: Use `taskkill /F /IM node.exe` (Windows) or `kill -9 $(lsof -ti:3000)` (Mac/Linux).
- DB Issues: Delete `cloud-kitchen.db` to reset the system to factory seed settings.
================================================================================
