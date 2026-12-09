// server.js
// Same structure as the lab template: create the tables, then start listening.

const { app } = require('./index.js');
const {
  db,
  createUserTable,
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
    // Stop early with a clear message if the login secret is missing or too short.
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET in .env must be at least 32 characters long');
    }

    // Parents first, children after (foreign keys need the parent table to exist).
    await db.query(createUserTable);
    console.log('Users table created or already exists.');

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

    app.listen(port, host, () => {
      console.log(`Server is running at http://${host}:${port}`);
    });
  } catch (error) {
    console.error('Error initializing the database:', error.message);
    process.exitCode = 1;
    await db.end();
  }
}

startServer();
