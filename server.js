// server.js
// Same structure as the lab template: create the tables, then start listening.

const http = require('http');
const { app } = require('./index.js');
const { attachLiveUpdates } = require('./utils/liveUpdates');
const {
  db,
  createUserTable,
  createSessionTable,
  createPickupAddressTable,
  createPricingRuleTable,
  createDeliveryRunTable,
  createShipmentTable,
  createStatusHistoryTable,
  createAuditLogTable
} = require('./db.js');
const dotenv = require('dotenv');
dotenv.config();

async function startServer() {
  try {
    // Parents first, children after (foreign keys need the parent table to exist).
    await db.query(createUserTable);
    console.log('Users table created or already exists.');

    await db.query(createSessionTable);
    console.log('Sessions table created or already exists.');

    await db.query(createPickupAddressTable);
    console.log('Pickup addresses table created or already exists.');

    await db.query(createPricingRuleTable);
    console.log('Pricing rules table created or already exists.');

    await db.query(createDeliveryRunTable);
    console.log('Delivery runs table created or already exists.');

    await db.query(createShipmentTable);
    console.log('Shipments table created or already exists.');

    await db.query(createStatusHistoryTable);
    console.log('Shipment status history table created or already exists.');

    await db.query(createAuditLogTable);
    console.log('Audit logs table created or already exists.');

    const port = Number(process.env.PORT) || 5000;
    const host = process.env.SERVER_HOST || '127.0.0.1';

    // We create the server ourselves (instead of app.listen) so the same
    // server can also accept WebSocket connections for live updates.
    const server = http.createServer(app);

    attachLiveUpdates(server, {
      allowedOrigins: (process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5500').split(',')
    });

    server.listen(port, host, () => {
      console.log(`Server is running at http://${host}:${port}`);
      console.log(`Live updates (WebSocket) at ws://${host}:${port}/ws`);
    });
  } catch (error) {
    console.error('Error initializing the database:', error.message);
    process.exitCode = 1;
    await db.end();
  }
}

startServer();
