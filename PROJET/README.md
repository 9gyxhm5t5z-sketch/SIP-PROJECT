# Student Hostel Management System

A full system: PostgreSQL database, ER diagram, Express API, and an HTML/CSS/JS
frontend ("Hostel Register") that talks to the database live.

## Files

- `hostel_schema.sql` — the database schema (tables, constraints, indexes, an occupancy view)
- `server.js` — Express API that connects to PostgreSQL and serves the frontend
- `package.json` — Node dependencies
- `.env.example` — copy to `.env` and fill in your DB credentials
- `public/index.html`, `public/style.css`, `public/script.js` — the frontend

## Setup

1. **Install PostgreSQL** if you don't have it, and create a database:
   ```bash
   createdb hostel_db
   ```

2. **Load the schema:**
   ```bash
   psql -d hostel_db -f hostel_schema.sql
   ```

3. **Add at least one hostel and warden** so the "Rooms" tab has something to
   attach rooms to (the schema doesn't seed data on purpose, so you control it):
   ```sql
   INSERT INTO wardens (full_name, phone) VALUES ('Mme Koné', '0700000000');
   INSERT INTO hostels (name, gender_type, warden_id) VALUES ('Résidence A', 'mixed', 1);
   ```

4. **Configure the backend:**
   ```bash
   cp .env.example .env
   # edit .env with your DB_USER / DB_PASSWORD / DB_NAME
   ```

5. **Install dependencies and start the server:**
   ```bash
   npm install
   npm start
   ```

6. Open **http://localhost:3000** — the dashboard, students, rooms,
   allocations, fees, and complaints tabs are all wired to live API calls
   (`public/script.js` → `server.js` → PostgreSQL).

## How the connection works

`public/script.js` never touches the database directly — browsers can't open
a SQL connection. Instead it calls `fetch('/api/...')`, which hits the
Express routes in `server.js`, which run parameterized queries through the
`pg` library against PostgreSQL. This is the standard three-tier pattern:
**browser → API → database**.

## Extending it

- Add authentication (warden login) by checking credentials against a new
  `staff_logins` table and issuing a session cookie or JWT.
- The `room_occupancy` SQL view already does the heavy lifting for bed
  counts — reuse it anywhere you need "is this room full" logic.
- Want a visitor log or leave-request tab in the UI? The tables
  (`visitors`, `leave_requests`) are already in the schema — just add a
  matching Express route and a frontend view, same pattern as the others.
