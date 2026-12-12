# Parcel Management System – Backend

REST API for the **Parcel Management System**, a KH5041CMD (The Internet and Web Technologies)
coursework project in the Transportation & Logistics category. Senders, such as small online
shops, book shipments and see the price before confirming. A driver collects each parcel, seals
it and brings it to the warehouse, where warehouse staff check it in. The parcel then goes out
for delivery with other parcels, and the recipient confirms delivery with a 4-digit code.
Anyone can follow a parcel's status with its tracking number.

Logins use **server-side sessions**: the HttpOnly cookie holds only a random session ID,
and the session itself is stored (hashed) in MySQL, so the server can monitor and end any
session.

## Live website

The whole application is hosted on Railway over HTTPS: https://parcel-backend-production.up.railway.app

Railway builds the backend from the `main` branch with the `Dockerfile`, copies in the frontend
repository (https://github.com/variousozil-pixel/parcel-frontend) and connects to a Railway MySQL
database. Railway provides the HTTPS certificate, so the app runs with `TRUST_PROXY=1` and
`COOKIE_SECURE=true`. Notifications use HTTP polling (`GET /api/v1/notifications`), not WebSockets.

Built with Node.js, Express and MySQL using the MVC structure of the module's lab template
(`web-backend-base`), which this project started from and then extended and corrected.

## Third-party packages
All of these were introduced in the module labs.

| Package | Purpose |
|---|---|
| express | Web server and routing |
| mysql2 | MySQL connection pool and parameterised queries |
| bcrypt | Password hashing |
| cookie-parser | Reading the session cookie |
| cors | Allowing the frontend to call the API with cookies |
| express-rate-limit | Limiting login attempts and request floods |
| dotenv | Loading settings from `.env` |

## How to run
1. Install Node.js (LTS) and MySQL Server 8.
2. In MySQL Workbench, create the database and a limited user:
   ```sql
   CREATE DATABASE IF NOT EXISTS parcel_db;
   CREATE USER 'parcel_app'@'localhost' IDENTIFIED BY 'choose_a_password';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON parcel_db.* TO 'parcel_app'@'localhost';
   ```
3. Copy `.env.example` to `.env` and fill in your values.
4. `npm install`
5. `npm start` (or `npm run dev` to restart on every change). The tables are created on start.
6. `npm test` runs the unit tests.

The API runs at `http://127.0.0.1:5000/api/v1`.
