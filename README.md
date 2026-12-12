# Parcel Management System – Backend

This is the REST API for the **Parcel Management System**, my coursework for the KH5041CMD
(The Internet and Web Technologies) module in the Transportation & Logistics category. Senders,
like small online shops, book a shipment and get a price before they confirm. A driver then
collects the parcel, seals it and takes it to the warehouse, where warehouse staff check it in.
After that, the parcel goes out for delivery together with other parcels, and the recipient
confirms delivery with a 4-digit code. Anyone can check a parcel's status with its tracking number.

Logging in works with **server-side sessions**. The HttpOnly cookie only holds a random session ID,
and the session is saved (hashed) in MySQL, so the server can see and end any session.

## Live website

https://parcel-backend-production.up.railway.app

The whole app runs on Railway with an HTTPS domain. Railway builds the backend from the `main`
branch using the `Dockerfile`, adds the frontend
(https://github.com/variousozil-pixel/parcel-frontend) into it and connects it to a Railway MySQL
database. Since Railway handles the HTTPS certificate, the app is set to trust its proxy
(`TRUST_PROXY=1`) and only send cookies over HTTPS (`COOKIE_SECURE=true`). Notifications use HTTP
polling (`GET /api/v1/notifications`) instead of WebSockets.

It's built with Node.js, Express and MySQL, using the MVC layout from the module's lab template
(`web-backend-base`), which I started from and then extended and fixed.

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
