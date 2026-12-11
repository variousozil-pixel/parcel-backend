// db.js
// Same idea as the lab template:
//   1. one MySQL connection pool for the whole app
//   2. the CREATE TABLE statements, exported so server.js can run them at startup
//
// Order matters: a table with a FOREIGN KEY must be created AFTER the table it points to.

const mysql = require("mysql2/promise");
const dotenv = require("dotenv");
dotenv.config();

const db = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,          // parcel_app (least privilege), not root
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 10                 // re-use up to 10 connections (Lecture 6)
});

// 1. USERS - everyone who logs in. The role decides what they can do.
//    Senders sign up themselves; drivers, warehouse staff and admins are created by an admin.
const createUserTable = `CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        phone VARCHAR(20) NULL,
        role ENUM('sender', 'driver', 'warehouse', 'admin') NOT NULL DEFAULT 'sender',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        is_available BOOLEAN NOT NULL DEFAULT FALSE,
        failed_login_attempts INT NOT NULL DEFAULT 0,
        locked_until DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

// 1b. SESSIONS - server-side login sessions. One row per login on one device.
//    The cookie holds a random token; this table stores only its SHA-256 hash.
//    The server can see every active session and end any of them (logout,
//    admin force-logout, or when an account is deactivated).
const createSessionTable = `CREATE TABLE IF NOT EXISTS sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL UNIQUE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        revoked_at DATETIME NULL,
        ip_address VARCHAR(45) NULL,
        user_agent VARCHAR(255) NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)`;

// 2. PICKUP ADDRESSES - a sender's saved addresses (one sender -> many addresses).
const createPickupAddressTable = `CREATE TABLE IF NOT EXISTS pickup_addresses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        label VARCHAR(50) NOT NULL,
        governorate VARCHAR(50) NOT NULL,
        city VARCHAR(100) NOT NULL,
        street VARCHAR(255) NOT NULL,
        building VARCHAR(100) NOT NULL,
        contact_phone VARCHAR(20) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)`;

// 3. PRICING RULES - prices the admin enters and edits through the app
//    (e.g. rule_key 'zone_far' = 80.00). Starts empty: no automatic data.
const createPricingRuleTable = `CREATE TABLE IF NOT EXISTS pricing_rules (
        id INT AUTO_INCREMENT PRIMARY KEY,
        rule_key VARCHAR(50) NOT NULL UNIQUE,
        label VARCHAR(100) NOT NULL,
        amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0)
)`;

// 4. DELIVERY RUNS - a group of parcels that one driver takes out together.
const createDeliveryRunTable = `CREATE TABLE IF NOT EXISTS delivery_runs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        driver_id INT NOT NULL,
        created_by INT NULL,
        status ENUM('planned', 'in_progress', 'completed') NOT NULL DEFAULT 'planned',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        started_at DATETIME NULL,
        completed_at DATETIME NULL,
        FOREIGN KEY (driver_id) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
)`;

// 5. SHIPMENTS - one row per parcel. The recipient (buyer) has no account,
//    so their details are stored on the shipment itself.
const createShipmentTable = `CREATE TABLE IF NOT EXISTS shipments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tracking_number VARCHAR(20) NOT NULL UNIQUE,
        sender_id INT NOT NULL,
        pickup_address_id INT NOT NULL,
        pickup_driver_id INT NULL,
        delivery_run_id INT NULL,
        recipient_name VARCHAR(100) NOT NULL,
        recipient_phone VARCHAR(20) NOT NULL,
        recipient_governorate VARCHAR(50) NOT NULL,
        recipient_city VARCHAR(100) NOT NULL,
        recipient_street VARCHAR(255) NOT NULL,
        recipient_building VARCHAR(100) NOT NULL,
        description VARCHAR(255) NULL,
        weight_kg DECIMAL(5,2) NOT NULL CHECK (weight_kg > 0 AND weight_kg <= 20),
        is_express BOOLEAN NOT NULL DEFAULT FALSE,
        zone ENUM('same_city', 'nearby', 'far') NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        status ENUM('requested', 'assigned', 'picked_up', 'in_transit', 'at_warehouse',
                    'out_for_delivery', 'delivered', 'delivery_failed', 'returned', 'cancelled')
                    NOT NULL DEFAULT 'requested',
        seal_number VARCHAR(30) NULL,
        failed_attempts INT NOT NULL DEFAULT 0,
        confirmation_code CHAR(4) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (pickup_address_id) REFERENCES pickup_addresses(id) ON DELETE RESTRICT,
        FOREIGN KEY (pickup_driver_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (delivery_run_id) REFERENCES delivery_runs(id) ON DELETE SET NULL
)`;

// 6. SHIPMENT STATUS HISTORY - one row per status change = the parcel's timeline.
const createStatusHistoryTable = `CREATE TABLE IF NOT EXISTS shipment_status_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        shipment_id INT NOT NULL,
        old_status VARCHAR(20) NULL,
        new_status VARCHAR(20) NOT NULL,
        changed_by INT NULL,
        note VARCHAR(255) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE,
        FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
)`;

// 7. AUDIT LOGS - the security log (logins, failed logins, lockouts, admin actions).
const createAuditLogTable = `CREATE TABLE IF NOT EXISTS audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        event_type VARCHAR(50) NOT NULL,
        details VARCHAR(255) NULL,
        ip_address VARCHAR(45) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
)`;

module.exports = {
    db,
    createUserTable,
    createSessionTable,
    createPickupAddressTable,
    createPricingRuleTable,
    createDeliveryRunTable,
    createShipmentTable,
    createStatusHistoryTable,
    createAuditLogTable
};
