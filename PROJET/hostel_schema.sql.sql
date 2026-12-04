-- =========================================================
-- STUDENT HOSTEL MANAGEMENT SYSTEM - DATABASE SCHEMA
-- Dialect: PostgreSQL
-- =========================================================

CREATE TABLE wardens (
    id          SERIAL PRIMARY KEY,
    full_name   VARCHAR(150) NOT NULL,
    phone       VARCHAR(30),
    email       VARCHAR(150)
);

CREATE TABLE hostels (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    gender_type VARCHAR(10) NOT NULL CHECK (gender_type IN ('boys','girls','mixed')),
    address     VARCHAR(255),
    warden_id   INT REFERENCES wardens(id) ON DELETE SET NULL
);

CREATE TABLE rooms (
    id          SERIAL PRIMARY KEY,
    hostel_id   INT NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
    room_no     VARCHAR(10) NOT NULL,
    floor       INT,
    capacity    INT NOT NULL DEFAULT 2,
    room_type   VARCHAR(20) NOT NULL DEFAULT 'shared' CHECK (room_type IN ('single','shared','dorm')),
    status      VARCHAR(15) NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance','closed')),
    UNIQUE (hostel_id, room_no)
);

CREATE TABLE students (
    id              SERIAL PRIMARY KEY,
    reg_no          VARCHAR(30) UNIQUE NOT NULL,
    full_name       VARCHAR(150) NOT NULL,
    gender          VARCHAR(10),
    course          VARCHAR(100),
    year_of_study   INT,
    phone           VARCHAR(30),
    email           VARCHAR(150),
    guardian_name   VARCHAR(150),
    guardian_phone  VARCHAR(30)
);

CREATE TABLE allocations (
    id              SERIAL PRIMARY KEY,
    student_id      INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    room_id         INT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    bed_no          INT NOT NULL,
    allocation_date DATE NOT NULL DEFAULT CURRENT_DATE,
    vacate_date     DATE,
    status          VARCHAR(15) NOT NULL DEFAULT 'active' CHECK (status IN ('active','vacated')),
    UNIQUE (room_id, bed_no, status)   -- prevents double-booking an active bed
);

CREATE TABLE hostel_fees (
    id          SERIAL PRIMARY KEY,
    student_id  INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    term        VARCHAR(50) NOT NULL,     -- e.g. "2026 Term 1"
    amount      NUMERIC(10,2) NOT NULL,
    due_date    DATE NOT NULL,
    status      VARCHAR(15) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid','overdue'))
);

CREATE TABLE payments (
    id           SERIAL PRIMARY KEY,
    fee_id       INT NOT NULL REFERENCES hostel_fees(id) ON DELETE CASCADE,
    amount       NUMERIC(10,2) NOT NULL,
    paid_on      DATE NOT NULL DEFAULT CURRENT_DATE,
    method       VARCHAR(20) CHECK (method IN ('cash','card','bank_transfer','mobile_money')),
    reference_no VARCHAR(50)
);

CREATE TABLE complaints (
    id           SERIAL PRIMARY KEY,
    student_id   INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    room_id      INT REFERENCES rooms(id) ON DELETE SET NULL,
    category     VARCHAR(50) NOT NULL,     -- plumbing, electrical, cleaning, noise...
    description  TEXT NOT NULL,
    status       VARCHAR(15) NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
    created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    resolved_at  TIMESTAMP
);

CREATE TABLE visitors (
    id            SERIAL PRIMARY KEY,
    student_id    INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    visitor_name  VARCHAR(150) NOT NULL,
    relation      VARCHAR(50),
    in_time       TIMESTAMP NOT NULL DEFAULT NOW(),
    out_time      TIMESTAMP,
    purpose       VARCHAR(150)
);

CREATE TABLE leave_requests (
    id           SERIAL PRIMARY KEY,
    student_id   INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    reason       VARCHAR(255),
    from_date    DATE NOT NULL,
    to_date      DATE NOT NULL,
    status       VARCHAR(15) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    approved_by  INT REFERENCES wardens(id)
);

-- =========================================================
-- INDEXES
-- =========================================================
CREATE INDEX idx_rooms_hostel        ON rooms(hostel_id);
CREATE INDEX idx_allocations_student ON allocations(student_id);
CREATE INDEX idx_allocations_room    ON allocations(room_id, status);
CREATE INDEX idx_fees_student        ON hostel_fees(student_id);
CREATE INDEX idx_complaints_student  ON complaints(student_id);

-- =========================================================
-- HELPFUL VIEW: current room occupancy
-- =========================================================
CREATE VIEW room_occupancy AS
SELECT r.id AS room_id, r.room_no, h.name AS hostel_name, r.capacity,
       COUNT(a.id) FILTER (WHERE a.status = 'active') AS occupied_beds,
       r.capacity - COUNT(a.id) FILTER (WHERE a.status = 'active') AS vacant_beds
FROM rooms r
JOIN hostels h ON h.id = r.hostel_id
LEFT JOIN allocations a ON a.room_id = r.id
GROUP BY r.id, r.room_no, h.name, r.capacity;
