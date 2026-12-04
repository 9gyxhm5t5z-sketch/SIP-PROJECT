// =========================================================
// STUDENT HOSTEL MANAGEMENT SYSTEM - BACKEND (Express + PostgreSQL)
// =========================================================
// Setup:
//   1. npm install
//   2. Create a .env file (see .env.example)
//   3. Run hostel_schema.sql against your PostgreSQL database
//   4. npm start
//   5. Open http://localhost:3000
// =========================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hostel_db',
});

// Small helper so every route doesn't repeat try/catch boilerplate
function route(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  };
}

// ---------------------------------------------------------
// DASHBOARD SUMMARY
// ---------------------------------------------------------
app.get('/api/dashboard', route(async (req, res) => {
  const [students, rooms, occupancy, complaints, fees] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count FROM students'),
    pool.query('SELECT COUNT(*)::int AS count FROM rooms'),
    pool.query(`SELECT COALESCE(SUM(occupied_beds),0)::int AS occupied,
                       COALESCE(SUM(vacant_beds),0)::int AS vacant
                FROM room_occupancy`),
    pool.query(`SELECT COUNT(*)::int AS count FROM complaints WHERE status != 'resolved'`),
    pool.query(`SELECT COUNT(*)::int AS count FROM hostel_fees WHERE status IN ('unpaid','overdue')`),
  ]);
  res.json({
    total_students: students.rows[0].count,
    total_rooms: rooms.rows[0].count,
    occupied_beds: occupancy.rows[0].occupied,
    vacant_beds: occupancy.rows[0].vacant,
    open_complaints: complaints.rows[0].count,
    pending_fees: fees.rows[0].count,
  });
}));

// ---------------------------------------------------------
// STUDENTS
// ---------------------------------------------------------
app.get('/api/students', route(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM students ORDER BY id DESC');
  res.json(rows);
}));

app.post('/api/students', route(async (req, res) => {
  const { reg_no, full_name, gender, course, year_of_study, phone, email, guardian_name, guardian_phone } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO students (reg_no, full_name, gender, course, year_of_study, phone, email, guardian_name, guardian_phone)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [reg_no, full_name, gender, course, year_of_study, phone, email, guardian_name, guardian_phone]
  );
  res.status(201).json(rows[0]);
}));

app.delete('/api/students/:id', route(async (req, res) => {
  await pool.query('DELETE FROM students WHERE id = $1', [req.params.id]);
  res.status(204).end();
}));

// ---------------------------------------------------------
// ROOMS  (with hostel name + live occupancy)
// ---------------------------------------------------------
app.get('/api/rooms', route(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT r.*, h.name AS hostel_name, o.occupied_beds, o.vacant_beds
    FROM rooms r
    JOIN hostels h ON h.id = r.hostel_id
    JOIN room_occupancy o ON o.room_id = r.id
    ORDER BY h.name, r.room_no`);
  res.json(rows);
}));

app.post('/api/rooms', route(async (req, res) => {
  const { hostel_id, room_no, floor, capacity, room_type } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO rooms (hostel_id, room_no, floor, capacity, room_type)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [hostel_id, room_no, floor, capacity, room_type]
  );
  res.status(201).json(rows[0]);
}));

app.get('/api/hostels', route(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM hostels ORDER BY name');
  res.json(rows);
}));

// ---------------------------------------------------------
// ALLOCATIONS  (assign a student to a room/bed)
// ---------------------------------------------------------
app.get('/api/allocations', route(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT a.*, s.full_name AS student_name, s.reg_no, r.room_no, h.name AS hostel_name
    FROM allocations a
    JOIN students s ON s.id = a.student_id
    JOIN rooms r ON r.id = a.room_id
    JOIN hostels h ON h.id = r.hostel_id
    ORDER BY a.allocation_date DESC`);
  res.json(rows);
}));

app.post('/api/allocations', route(async (req, res) => {
  const { student_id, room_id, bed_no } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO allocations (student_id, room_id, bed_no) VALUES ($1,$2,$3) RETURNING *`,
    [student_id, room_id, bed_no]
  );
  res.status(201).json(rows[0]);
}));

app.put('/api/allocations/:id/vacate', route(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE allocations SET status = 'vacated', vacate_date = CURRENT_DATE
     WHERE id = $1 RETURNING *`,
    [req.params.id]
  );
  res.json(rows[0]);
}));

// ---------------------------------------------------------
// FEES + PAYMENTS
// ---------------------------------------------------------
app.get('/api/fees', route(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT f.*, s.full_name AS student_name, s.reg_no,
           COALESCE((SELECT SUM(amount) FROM payments WHERE fee_id = f.id), 0) AS amount_paid
    FROM hostel_fees f
    JOIN students s ON s.id = f.student_id
    ORDER BY f.due_date`);
  res.json(rows);
}));

app.post('/api/fees', route(async (req, res) => {
  const { student_id, term, amount, due_date } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO hostel_fees (student_id, term, amount, due_date) VALUES ($1,$2,$3,$4) RETURNING *`,
    [student_id, term, amount, due_date]
  );
  res.status(201).json(rows[0]);
}));

app.post('/api/payments', route(async (req, res) => {
  const { fee_id, amount, method, reference_no } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO payments (fee_id, amount, method, reference_no) VALUES ($1,$2,$3,$4) RETURNING *`,
    [fee_id, amount, method, reference_no]
  );
  // Update fee status based on total paid so far
  const totalPaid = await pool.query(
    `SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE fee_id = $1`, [fee_id]);
  const feeAmount = await pool.query(`SELECT amount FROM hostel_fees WHERE id = $1`, [fee_id]);
  const paid = parseFloat(totalPaid.rows[0].total);
  const due = parseFloat(feeAmount.rows[0].amount);
  const status = paid >= due ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
  await pool.query(`UPDATE hostel_fees SET status = $1 WHERE id = $2`, [status, fee_id]);

  res.status(201).json(rows[0]);
}));

// ---------------------------------------------------------
// COMPLAINTS
// ---------------------------------------------------------
app.get('/api/complaints', route(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT c.*, s.full_name AS student_name, r.room_no
    FROM complaints c
    JOIN students s ON s.id = c.student_id
    LEFT JOIN rooms r ON r.id = c.room_id
    ORDER BY c.created_at DESC`);
  res.json(rows);
}));

app.post('/api/complaints', route(async (req, res) => {
  const { student_id, room_id, category, description } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO complaints (student_id, room_id, category, description) VALUES ($1,$2,$3,$4) RETURNING *`,
    [student_id, room_id, category, description]
  );
  res.status(201).json(rows[0]);
}));

app.put('/api/complaints/:id/status', route(async (req, res) => {
  const { status } = req.body;
  const resolvedAt = status === 'resolved' ? 'NOW()' : 'NULL';
  const { rows } = await pool.query(
    `UPDATE complaints SET status = $1, resolved_at = ${status === 'resolved' ? 'NOW()' : 'NULL'}
     WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  res.json(rows[0]);
}));

app.listen(PORT, () => {
  console.log(`Hostel Management System running at http://localhost:${PORT}`);
});
