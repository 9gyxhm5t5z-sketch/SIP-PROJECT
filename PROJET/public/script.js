// =========================================================
// STUDENT HOSTEL MANAGEMENT SYSTEM - FRONTEND LOGIC
// Talks to the Express API (server.js), which talks to PostgreSQL.
// =========================================================

const api = {
  get: (path) => fetch(`/api/${path}`).then(r => r.json()),
  post: (path, body) => fetch(`/api/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }).then(r => r.json()),
  put: (path, body = {}) => fetch(`/api/${path}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }).then(r => r.json()),
  del: (path) => fetch(`/api/${path}`, { method: 'DELETE' }),
};

// ---------------------------------------------------------
// NAVIGATION
// ---------------------------------------------------------
document.querySelectorAll('.nav-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('is-active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('is-active'));
    tab.classList.add('is-active');
    document.getElementById(`view-${tab.dataset.view}`).classList.add('is-active');
    loadView(tab.dataset.view);
  });
});

function pill(status) {
  return `<span class="pill ${status}">${status.replace('_', ' ')}</span>`;
}

// ---------------------------------------------------------
// DASHBOARD
// ---------------------------------------------------------
async function loadDashboard() {
  const s = await api.get('dashboard');
  document.getElementById('conn-status').innerHTML = `<span class="dot"></span> Connected to database`;
  document.getElementById('conn-status').classList.add('ok');

  document.getElementById('stat-row').innerHTML = `
    <div class="stat-card"><div class="num">${s.total_students}</div><div class="label">Students</div></div>
    <div class="stat-card"><div class="num">${s.occupied_beds}</div><div class="label">Beds occupied</div></div>
    <div class="stat-card"><div class="num">${s.vacant_beds}</div><div class="label">Beds vacant</div></div>
    <div class="stat-card ${s.open_complaints > 0 ? 'alert' : ''}"><div class="num">${s.open_complaints}</div><div class="label">Open complaints</div></div>
    <div class="stat-card ${s.pending_fees > 0 ? 'alert' : ''}"><div class="num">${s.pending_fees}</div><div class="label">Fees pending</div></div>
  `;
}

// ---------------------------------------------------------
// STUDENTS
// ---------------------------------------------------------
async function loadStudents() {
  const students = await api.get('students');
  const tbody = document.querySelector('#table-students tbody');
  tbody.innerHTML = students.map(s => `
    <tr>
      <td class="mono">${s.reg_no}</td>
      <td>${s.full_name}</td>
      <td>${s.course || '—'}</td>
      <td>${s.year_of_study || '—'}</td>
      <td>${s.phone || '—'}</td>
      <td><button class="link-btn" onclick="deleteStudent(${s.id})">Remove</button></td>
    </tr>`).join('');
  return students;
}

async function deleteStudent(id) {
  await api.del(`students/${id}`);
  loadStudents();
}

document.getElementById('form-student').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await api.post('students', data);
  e.target.reset();
  loadStudents();
  fillStudentSelects();
});

// ---------------------------------------------------------
// ROOMS
// ---------------------------------------------------------
async function loadRooms() {
  const rooms = await api.get('rooms');
  document.getElementById('rooms-grid').innerHTML = rooms.map(r => {
    const dots = Array.from({ length: r.capacity }, (_, i) =>
      `<span class="bed-dot ${i < r.occupied_beds ? 'filled' : ''}"></span>`).join('');
    return `
      <div class="key-tag">
        <div class="room-no">${r.room_no}</div>
        <div class="hostel-label">${r.hostel_name}</div>
        <div class="bed-dots">${dots}</div>
        <div class="occ-label">${r.occupied_beds}/${r.capacity} occupied</div>
      </div>`;
  }).join('');
  return rooms;
}

document.getElementById('form-room').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await api.post('rooms', data);
  e.target.reset();
  loadRooms();
  fillRoomSelects();
});

async function fillHostelSelect() {
  const hostels = await api.get('hostels');
  document.getElementById('hostel-select').innerHTML =
    hostels.map(h => `<option value="${h.id}">${h.name}</option>`).join('');
}

// ---------------------------------------------------------
// ALLOCATIONS
// ---------------------------------------------------------
async function loadAllocations() {
  const rows = await api.get('allocations');
  document.querySelector('#table-allocations tbody').innerHTML = rows.map(a => `
    <tr>
      <td>${a.student_name} <span class="mono">(${a.reg_no})</span></td>
      <td>${a.hostel_name}</td>
      <td class="mono">${a.room_no}</td>
      <td>${a.bed_no}</td>
      <td>${new Date(a.allocation_date).toLocaleDateString()}</td>
      <td>${pill(a.status)}</td>
      <td>${a.status === 'active' ? `<button class="link-btn" onclick="vacate(${a.id})">Vacate</button>` : ''}</td>
    </tr>`).join('');
}

async function vacate(id) {
  await api.put(`allocations/${id}/vacate`);
  loadAllocations();
  loadRooms();
}

document.getElementById('form-allocation').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await api.post('allocations', data);
  e.target.reset();
  loadAllocations();
  loadRooms();
});

// ---------------------------------------------------------
// FEES
// ---------------------------------------------------------
async function loadFees() {
  const rows = await api.get('fees');
  document.querySelector('#table-fees tbody').innerHTML = rows.map(f => `
    <tr>
      <td>${f.student_name} <span class="mono">(${f.reg_no})</span></td>
      <td>${f.term}</td>
      <td>${Number(f.amount).toFixed(2)}</td>
      <td>${Number(f.amount_paid).toFixed(2)}</td>
      <td>${new Date(f.due_date).toLocaleDateString()}</td>
      <td>${pill(f.status)}</td>
      <td>${f.status !== 'paid' ? `<button class="link-btn" onclick="recordPayment(${f.id}, ${f.amount - f.amount_paid})">Record payment</button>` : ''}</td>
    </tr>`).join('');
}

async function recordPayment(feeId, remaining) {
  const amount = prompt(`Amount received (balance: ${Number(remaining).toFixed(2)}):`, remaining);
  if (!amount) return;
  await api.post('payments', { fee_id: feeId, amount: parseFloat(amount), method: 'cash' });
  loadFees();
}

document.getElementById('form-fee').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await api.post('fees', data);
  e.target.reset();
  loadFees();
});

// ---------------------------------------------------------
// COMPLAINTS
// ---------------------------------------------------------
async function loadComplaints() {
  const rows = await api.get('complaints');
  document.querySelector('#table-complaints tbody').innerHTML = rows.map(c => `
    <tr>
      <td>${c.student_name}</td>
      <td class="mono">${c.room_no || '—'}</td>
      <td>${c.category}</td>
      <td>${c.description}</td>
      <td>${pill(c.status)}</td>
      <td>${c.status !== 'resolved' ? `<button class="link-btn" onclick="advanceComplaint(${c.id}, '${c.status}')">Advance</button>` : ''}</td>
    </tr>`).join('');
}

async function advanceComplaint(id, current) {
  const next = current === 'open' ? 'in_progress' : 'resolved';
  await api.put(`complaints/${id}/status`, { status: next });
  loadComplaints();
}

document.getElementById('form-complaint').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  await api.post('complaints', data);
  e.target.reset();
  loadComplaints();
});

// ---------------------------------------------------------
// SHARED SELECT FILLERS
// ---------------------------------------------------------
async function fillStudentSelects() {
  const students = await api.get('students');
  const opts = students.map(s => `<option value="${s.id}">${s.full_name} (${s.reg_no})</option>`).join('');
  ['alloc-student-select', 'fee-student-select', 'complaint-student-select'].forEach(id => {
    document.getElementById(id).innerHTML = opts;
  });
}

async function fillRoomSelects() {
  const rooms = await api.get('rooms');
  const opts = rooms.map(r => `<option value="${r.id}">${r.hostel_name} — ${r.room_no}</option>`).join('');
  ['alloc-room-select', 'complaint-room-select'].forEach(id => {
    document.getElementById(id).innerHTML = opts;
  });
}

// ---------------------------------------------------------
// VIEW ROUTER
// ---------------------------------------------------------
async function loadView(view) {
  if (view === 'dashboard') return loadDashboard();
  if (view === 'students') return loadStudents();
  if (view === 'rooms') return loadRooms();
  if (view === 'allocations') { await fillStudentSelects(); await fillRoomSelects(); return loadAllocations(); }
  if (view === 'fees') { await fillStudentSelects(); return loadFees(); }
  if (view === 'complaints') { await fillStudentSelects(); await fillRoomSelects(); return loadComplaints(); }
}

// ---------------------------------------------------------
// INIT
// ---------------------------------------------------------
(async function init() {
  try {
    await loadDashboard();
  } catch (err) {
    document.getElementById('conn-status').innerHTML = `<span class="dot"></span> Cannot reach database`;
    console.error('Could not connect to API — is server.js running with a valid .env?', err);
  }
  fillHostelSelect();
  fillStudentSelects();
  fillRoomSelects();
})();
