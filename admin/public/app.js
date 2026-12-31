const API_BASE = window.INDUS_API_BASE || 'http://localhost:4000';

const state = {
  tab: 'dashboard',
  schoolId: localStorage.getItem('indus_admin_school') || 'sch-indus-delhi',
  token: localStorage.getItem('indus_admin_token') || '',
  user: null,
  data: null
};

const els = {
  authOverlay: document.getElementById('authOverlay'),
  appShell: document.getElementById('appShell'),
  authError: document.getElementById('authError'),
  schoolSelect: document.getElementById('schoolSelect'),
  pageTitle: document.getElementById('pageTitle'),
  pageSubtitle: document.getElementById('pageSubtitle'),
  syncBadge: document.getElementById('syncBadge'),
  contentArea: document.getElementById('contentArea'),
  toastContainer: document.getElementById('toastContainer')
};

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  els.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}
function fmtMoney(v) { return '₹' + Number(v || 0).toLocaleString('en-IN'); }

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'X-School-Id': state.schoolId,
      'X-Role': 'Admin',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(opts.headers || {})
    }
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'API Error');
  return res.json();
}

function showAuthError(msg) { els.authError.textContent = msg; els.authError.classList.toggle('hidden', !msg); }
function fillDemo(email, pass) { loginEmail.value = email; loginPassword.value = pass; }
async function handleLogin(e) {
  e.preventDefault(); showAuthError('');
  try {
    const res = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: loginEmail.value, password: loginPassword.value }) });
    if (!['Admin', 'Super Admin'].includes(res.user.role)) throw new Error('Admin or Super Admin access required.');
    state.token = res.token; state.user = res.user;
    if (res.user.schoolId && res.user.schoolId !== 'ALL') state.schoolId = res.user.schoolId;
    localStorage.setItem('indus_admin_token', state.token);
    localStorage.setItem('indus_admin_school', state.schoolId);
    enterApp();
  } catch (err) { showAuthError(err.message); }
}
async function handleLogout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch (_) {}
  state.token = ''; state.user = null; localStorage.removeItem('indus_admin_token');
  els.appShell.classList.add('hidden'); els.authOverlay.classList.remove('hidden');
}
function enterApp() {
  els.authOverlay.classList.add('hidden'); els.appShell.classList.remove('hidden');
  loadData(); if (!window._sseStarted) { window._sseStarted = true; connectSSE(); }
}
async function bootAuth() {
  if (!state.token) return;
  try {
    const res = await api('/api/auth/me');
    if (!['Admin', 'Super Admin'].includes(res.user.role)) throw new Error('Role mismatch');
    state.user = res.user;
    if (res.user.schoolId && res.user.schoolId !== 'ALL') state.schoolId = res.user.schoolId;
    enterApp();
  } catch (_) { state.token = ''; localStorage.removeItem('indus_admin_token'); }
}

async function loadData(silent = false) {
  try {
    const data = await api(`/api/bootstrap?schoolId=${encodeURIComponent(state.schoolId)}`);
    state.data = data;
    if (!data.schools.some(s => s.id === state.schoolId) && data.schools.length) {
      state.schoolId = data.schools[0].id;
    }
    els.schoolSelect.innerHTML = data.schools.map(s =>
      `<option value="${s.id}" ${s.id === state.schoolId ? 'selected' : ''}>${s.name}</option>`
    ).join('');
    const school = data.school || data.schools[0];
    els.pageSubtitle.textContent = school ? `${school.name} • Principal: ${school.principal} • Plan: ${school.planId.replace('plan-', '').toUpperCase()}` : '';
    render();
  } catch (err) {
    if (!silent) toast('Cannot reach backend at http://localhost:4000');
  }
}

function connectSSE() {
  const es = new EventSource(`${API_BASE}/api/events`);
  es.onopen = () => { els.syncBadge.className = 'badge badge-live'; els.syncBadge.innerHTML = '<span class="dot"></span> Live Sync Connected'; };
  es.onerror = () => { els.syncBadge.className = 'badge badge-off'; els.syncBadge.innerHTML = '<span class="dot"></span> Reconnecting...'; };
  es.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'DATA_UPDATED' || msg.type === 'DB_RESET') {
        loadData(true);
        if (msg.payload?.log?.details) toast(`Live Sync: ${msg.payload.log.details}`);
      }
    } catch (_) {}
  };
}

const TITLES = {
  dashboard: 'Admin Dashboard',
  students: 'Students Management',
  teachers: 'Teachers & Staff',
  attendance: 'Attendance Control',
  timetable: 'Timetable Manager',
  exams: 'Exams & Grades',
  fees: 'Fees & Finance',
  leaves: 'Leave Approvals',
  notices: 'Notices & Broadcasts',
  library: 'Library Management',
  transport: 'Transport Routes',
  messages: 'Messages Inbox'
};

function render() {
  if (!state.data) return;
  els.pageTitle.textContent = TITLES[state.tab] || 'Admin Dashboard';
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  const map = {
    dashboard: renderDashboard,
    students: renderStudents,
    teachers: renderTeachers,
    attendance: renderAttendance,
    timetable: renderTimetable,
    exams: renderExams,
    fees: renderFees,
    leaves: renderLeaves,
    notices: renderNotices,
    library: renderLibrary,
    transport: renderTransport,
    messages: renderMessages
  };
  (map[state.tab] || renderDashboard)();
}

function renderDashboard() {
  const { students, teachers, fees, leaves, notices, messages } = state.data;
  const collected = fees.filter(f => f.status === 'Paid').reduce((s, f) => s + Number(f.amount || 0), 0);
  const pending = fees.filter(f => f.status !== 'Paid').reduce((s, f) => s + Number(f.amount || 0), 0);
  const pendingLeaves = leaves.filter(l => l.status === 'Pending');

  els.contentArea.innerHTML = `
    <div class="stats-grid">
      <div class="card"><div class="stat-label">Total Students</div><div class="stat-value">${students.length}</div><div class="stat-sub">Active enrollments</div></div>
      <div class="card"><div class="stat-label">Teachers & Staff</div><div class="stat-value">${teachers.length}</div><div class="stat-sub">Assigned faculty</div></div>
      <div class="card"><div class="stat-label">Fees Collected</div><div class="stat-value">${fmtMoney(collected)}</div><div class="stat-sub">Live payments synced</div></div>
      <div class="card"><div class="stat-label">Pending Fees</div><div class="stat-value">${fmtMoney(pending)}</div><div class="stat-sub">${fees.filter(f => f.status !== 'Paid').length} open invoice(s)</div></div>
      <div class="card"><div class="stat-label">Pending Leaves</div><div class="stat-value">${pendingLeaves.length}</div><div class="stat-sub">Needs approval</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><div class="card-title">Pending Leave Approvals</div></div>
        ${pendingLeaves.map(l => `
          <div class="list-item">
            <div class="list-item-top">
              <div><strong>${l.applicantName}</strong> (${l.applicantRole})<div class="muted">${l.fromDate} → ${l.toDate}</div></div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-success btn-sm" onclick="reviewLeave('${l.id}','Approved')">Approve</button>
                <button class="btn btn-danger btn-sm" onclick="reviewLeave('${l.id}','Rejected')">Reject</button>
              </div>
            </div>
            <p style="font-size:13px;">${l.reason}</p>
          </div>
        `).join('') || '<div class="empty">No pending leave requests.</div>'}
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Recent Parent Messages & Notices</div></div>
        ${messages.slice(0, 2).map(m => `<div class="list-item"><strong>${m.subject}</strong><div class="muted">From ${m.senderName}</div><p style="font-size:13px;margin-top:4px;">${m.body}</p></div>`).join('')}
        ${notices.slice(0, 2).map(n => `<div class="list-item"><strong>${n.title}</strong><div class="muted">Notice • ${n.audience}</div></div>`).join('')}
      </div>
    </div>
  `;
}

function renderStudents() {
  const { students } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Admit New Student</div>
      <form onsubmit="addStudent(event)">
        <div class="form-grid">
          <div class="field"><label>Full Name</label><input id="stuName" required placeholder="e.g. Kabir Malhotra" /></div>
          <div class="field"><label>Class</label><input id="stuClass" required value="10-A" /></div>
          <div class="field"><label>Parent Name</label><input id="stuParent" required placeholder="Parent name" /></div>
          <div class="field"><label>Phone</label><input id="stuPhone" required placeholder="+91 98..." /></div>
        </div>
        <button class="btn btn-primary" type="submit">Add Student</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Students Directory (${students.length})</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Adm No</th><th>Name</th><th>Class</th><th>Parent</th><th>Phone</th><th>Attendance</th><th>Action</th></tr></thead>
          <tbody>
            ${students.map(s => `<tr>
              <td>${s.admissionNo}</td>
              <td><strong>${s.name}</strong></td>
              <td>${s.className}</td>
              <td>${s.parentName}</td>
              <td>${s.phone}</td>
              <td><span class="badge badge-info">${s.attendanceRate}%</span></td>
              <td><button class="btn btn-danger btn-sm" onclick="deleteStudent('${s.id}')">Remove</button></td>
            </tr>`).join('') || '<tr><td colspan="7" class="empty">No students yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function addStudent(e) {
  e.preventDefault();
  await api('/api/students', {
    method: 'POST',
    body: JSON.stringify({
      schoolId: state.schoolId,
      name: document.getElementById('stuName').value,
      className: document.getElementById('stuClass').value,
      parentName: document.getElementById('stuParent').value,
      phone: document.getElementById('stuPhone').value
    })
  });
  toast('Student added & synced!');
  loadData(true);
}
async function deleteStudent(id) {
  await api(`/api/students/${id}`, { method: 'DELETE' });
  toast('Student removed.');
  loadData(true);
}

function renderTeachers() {
  const { teachers } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Add Teacher / Staff</div>
      <form onsubmit="addTeacher(event)">
        <div class="form-grid">
          <div class="field"><label>Name</label><input id="tName" required placeholder="Teacher name" /></div>
          <div class="field"><label>Subject</label><input id="tSub" required placeholder="e.g. Chemistry" /></div>
          <div class="field"><label>Assigned Class</label><input id="tClass" required value="10-A" /></div>
          <div class="field"><label>Monthly Salary (₹)</label><input id="tSal" type="number" required value="50000" /></div>
        </div>
        <button class="btn btn-primary" type="submit">Add Teacher</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Teachers List (${teachers.length})</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Emp ID</th><th>Name</th><th>Subject</th><th>Class</th><th>Salary</th><th>Action</th></tr></thead>
          <tbody>
            ${teachers.map(t => `<tr>
              <td>${t.empId}</td>
              <td><strong>${t.name}</strong></td>
              <td>${t.subject}</td>
              <td>${t.assignedClass}</td>
              <td>${fmtMoney(t.salary)}</td>
              <td><button class="btn btn-danger btn-sm" onclick="deleteTeacher('${t.id}')">Remove</button></td>
            </tr>`).join('') || '<tr><td colspan="6" class="empty">No teachers found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function addTeacher(e) {
  e.preventDefault();
  await api('/api/teachers', {
    method: 'POST',
    body: JSON.stringify({
      schoolId: state.schoolId,
      name: document.getElementById('tName').value,
      subject: document.getElementById('tSub').value,
      assignedClass: document.getElementById('tClass').value,
      salary: document.getElementById('tSal').value
    })
  });
  toast('Teacher added.');
  loadData(true);
}
async function deleteTeacher(id) {
  await api(`/api/teachers/${id}`, { method: 'DELETE' });
  toast('Teacher removed.');
  loadData(true);
}

function renderAttendance() {
  const { students, attendance } = state.data;
  const today = new Date().toISOString().slice(0, 10);
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Mark Daily Attendance</div><span class="badge badge-info">${today}</span></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Class</th><th>Rate</th><th>Mark Today</th></tr></thead>
          <tbody>
            ${students.map(s => `<tr>
              <td><strong>${s.name}</strong></td><td>${s.className}</td><td>${s.attendanceRate}%</td>
              <td><select id="adm-att-${s.id}" style="padding:6px;border-radius:6px;border:1px solid #cbd5e1;"><option>Present</option><option>Absent</option><option>Late</option></select></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <button class="btn btn-primary" style="margin-top:12px;" onclick="saveAdminAttendance()">Save & Sync Live</button>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Recent Attendance Records</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Student</th><th>Status</th><th>Marked By</th></tr></thead>
          <tbody>
            ${attendance.slice(0, 20).map(a => {
              const s = students.find(x => x.id === a.studentId);
              return `<tr><td>${a.date}</td><td>${s ? s.name : a.studentId}</td><td><span class="badge ${a.status === 'Present' ? 'badge-success' : a.status === 'Late' ? 'badge-warning' : 'badge-danger'}">${a.status}</span></td><td>${a.markedBy}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
async function saveAdminAttendance() {
  const date = new Date().toISOString().slice(0, 10);
  const records = state.data.students.map(s => ({
    schoolId: state.schoolId,
    studentId: s.id,
    className: s.className,
    date,
    status: document.getElementById(`adm-att-${s.id}`)?.value || 'Present',
    markedBy: 'School Admin'
  }));
  await api('/api/attendance', { method: 'POST', body: JSON.stringify({ records, markedBy: 'School Admin', role: 'Admin' }) });
  toast('Attendance updated live!');
  loadData(true);
}

function renderTimetable() {
  const { timetable } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Add Timetable Slot</div>
      <form onsubmit="addTimetable(event)">
        <div class="form-grid">
          <div class="field"><label>Class</label><input id="ttClass" value="10-A" required /></div>
          <div class="field"><label>Day</label><select id="ttDay"><option>Monday</option><option>Tuesday</option><option>Wednesday</option><option>Thursday</option><option>Friday</option><option>Saturday</option></select></div>
          <div class="field"><label>Time</label><input id="ttTime" value="11:15 - 12:00" required /></div>
          <div class="field"><label>Subject</label><input id="ttSub" required placeholder="Subject" /></div>
          <div class="field"><label>Teacher</label><input id="ttTeacher" required placeholder="Teacher" /></div>
          <div class="field"><label>Room</label><input id="ttRoom" value="R-201" required /></div>
        </div>
        <button class="btn btn-primary" type="submit">Add Slot</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Active Timetable</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Room</th><th>Action</th></tr></thead>
          <tbody>
            ${timetable.map(t => `<tr><td>${t.day}</td><td>${t.time}</td><td>${t.className}</td><td><strong>${t.subject}</strong></td><td>${t.teacher}</td><td>${t.room}</td><td><button class="btn btn-danger btn-sm" onclick="delTimetable('${t.id}')">Delete</button></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
async function addTimetable(e) {
  e.preventDefault();
  await api('/api/timetable', { method: 'POST', body: JSON.stringify({ schoolId: state.schoolId, className: ttClass.value, day: ttDay.value, time: ttTime.value, subject: ttSub.value, teacher: ttTeacher.value, room: ttRoom.value }) });
  toast('Timetable slot synced!');
  loadData(true);
}
async function delTimetable(id) { await api(`/api/timetable/${id}`, { method: 'DELETE' }); loadData(true); }

function renderExams() {
  const { exams, students } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Publish Exam Marks</div>
      <form onsubmit="addExamMark(event)">
        <div class="form-grid">
          <div class="field"><label>Student</label><select id="exStu">${students.map(s => `<option value="${s.id}">${s.name} (${s.className})</option>`).join('')}</select></div>
          <div class="field"><label>Exam Name</label><input id="exName" value="Final Term 2027" required /></div>
          <div class="field"><label>Subject</label><input id="exSub" placeholder="e.g. Chemistry" required /></div>
          <div class="field"><label>Marks</label><input id="exMarks" type="number" max="100" min="0" value="88" required /></div>
        </div>
        <button class="btn btn-primary" type="submit">Publish Result</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Published Results</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Exam</th><th>Student</th><th>Subject</th><th>Marks</th><th>Grade</th></tr></thead>
          <tbody>
            ${exams.map(e => {
              const s = students.find(x => x.id === e.studentId);
              return `<tr><td>${e.examName}</td><td>${s ? s.name : e.studentId}</td><td><strong>${e.subject}</strong></td><td>${e.marks}/${e.maxMarks}</td><td><span class="badge badge-success">${e.grade}</span></td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
async function addExamMark(e) {
  e.preventDefault();
  await api('/api/exams', { method: 'POST', body: JSON.stringify({ schoolId: state.schoolId, studentId: exStu.value, examName: exName.value, subject: exSub.value, marks: Number(exMarks.value), maxMarks: 100 }) });
  toast('Exam marks published live!');
  loadData(true);
}

function renderFees() {
  const { fees, students } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Create Fee Invoice</div>
      <form onsubmit="createFee(event)">
        <div class="form-grid">
          <div class="field"><label>Student</label><select id="feeStu">${students.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
          <div class="field"><label>Title</label><input id="feeTitle" value="Exam & Activity Fee" required /></div>
          <div class="field"><label>Amount (₹)</label><input id="feeAmt" type="number" value="2500" required /></div>
          <div class="field"><label>Due Date</label><input id="feeDue" type="date" value="2027-02-01" required /></div>
        </div>
        <button class="btn btn-primary" type="submit">Generate Invoice</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Fee Ledger (Synced with User Payments)</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Invoice</th><th>Student</th><th>Amount</th><th>Due</th><th>Status</th><th>Method</th></tr></thead>
          <tbody>
            ${fees.map(f => {
              const s = students.find(x => x.id === f.studentId);
              return `<tr><td><strong>${f.title}</strong></td><td>${s ? s.name : f.studentId}</td><td>${fmtMoney(f.amount)}</td><td>${f.dueDate}</td><td><span class="badge ${f.status === 'Paid' ? 'badge-success' : 'badge-danger'}">${f.status}</span></td><td>${f.paymentMethod || '—'}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
async function createFee(e) {
  e.preventDefault();
  await api('/api/fees', { method: 'POST', body: JSON.stringify({ schoolId: state.schoolId, studentId: feeStu.value, title: feeTitle.value, amount: Number(feeAmt.value), dueDate: feeDue.value }) });
  toast('Fee invoice generated & synced to User Portal!');
  loadData(true);
}

function renderLeaves() {
  const { leaves } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Leave Requests Queue</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Applicant</th><th>Role</th><th>Dates</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${leaves.map(l => `<tr>
              <td><strong>${l.applicantName}</strong></td>
              <td>${l.applicantRole}</td>
              <td>${l.fromDate} → ${l.toDate}</td>
              <td>${l.reason}</td>
              <td><span class="badge ${l.status === 'Approved' ? 'badge-success' : l.status === 'Rejected' ? 'badge-danger' : 'badge-warning'}">${l.status}</span></td>
              <td>
                ${l.status === 'Pending' ? `
                  <button class="btn btn-success btn-sm" onclick="reviewLeave('${l.id}','Approved')">Approve</button>
                  <button class="btn btn-danger btn-sm" onclick="reviewLeave('${l.id}','Rejected')">Reject</button>
                ` : `Reviewed by ${l.reviewedBy || 'Admin'}`}
              </td>
            </tr>`).join('') || '<tr><td colspan="6" class="empty">No leave requests.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
async function reviewLeave(id, status) {
  await api(`/api/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status, reviewedBy: 'School Admin' }) });
  toast(`Leave ${status.toLowerCase()} & synced live!`);
  loadData(true);
}

function renderNotices() {
  const { notices } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Publish School Notice</div>
      <form onsubmit="addNotice(event)">
        <div class="form-grid">
          <div class="field"><label>Title</label><input id="ntTitle" required placeholder="Notice title" /></div>
          <div class="field"><label>Audience</label><select id="ntAud"><option>All</option><option>Students & Parents</option><option>Teachers</option></select></div>
          <div class="field"><label>Priority</label><select id="ntPri"><option value="normal">Normal</option><option value="important">Important</option></select></div>
        </div>
        <div class="field" style="margin-bottom:12px;"><label>Message</label><textarea id="ntBody" rows="2" required placeholder="Write notice details..."></textarea></div>
        <button class="btn btn-primary" type="submit">Broadcast Notice</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Published Notices</div>
      ${notices.map(n => `
        <div class="list-item">
          <div class="list-item-top">
            <div><strong>${n.title}</strong><div class="muted">${n.author} • ${n.audience}</div></div>
            ${n.schoolId !== 'ALL' ? `<button class="btn btn-danger btn-sm" onclick="delNotice('${n.id}')">Delete</button>` : '<span class="badge badge-info">Global</span>'}
          </div>
          <p style="font-size:13px;">${n.body}</p>
        </div>
      `).join('')}
    </div>
  `;
}
async function addNotice(e) {
  e.preventDefault();
  await api('/api/notices', { method: 'POST', body: JSON.stringify({ schoolId: state.schoolId, title: ntTitle.value, audience: ntAud.value, priority: ntPri.value, body: ntBody.value, author: 'School Admin', role: 'Admin' }) });
  toast('Notice broadcasted live!');
  loadData(true);
}
async function delNotice(id) { await api(`/api/notices/${id}`, { method: 'DELETE' }); loadData(true); }

function renderLibrary() {
  const { library } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Add Book to Library</div>
      <form onsubmit="addBook(event)">
        <div class="form-grid">
          <div class="field"><label>Title</label><input id="bkTitle" required /></div>
          <div class="field"><label>Author</label><input id="bkAuthor" required /></div>
          <div class="field"><label>ISBN</label><input id="bkIsbn" placeholder="978-..." /></div>
          <div class="field"><label>Copies</label><input id="bkCopies" type="number" value="10" required /></div>
        </div>
        <button class="btn btn-primary" type="submit">Add Book</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Library Books (${library.length})</div>
      <div class="table-wrap"><table><thead><tr><th>Title</th><th>Author</th><th>ISBN</th><th>Available</th></tr></thead><tbody>
        ${library.map(b => `<tr><td><strong>${b.title}</strong></td><td>${b.author}</td><td>${b.isbn}</td><td>${b.availableCopies}/${b.totalCopies}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
  `;
}
async function addBook(e) {
  e.preventDefault();
  await api('/api/library', { method: 'POST', body: JSON.stringify({ schoolId: state.schoolId, title: bkTitle.value, author: bkAuthor.value, isbn: bkIsbn.value, totalCopies: Number(bkCopies.value) }) });
  toast('Book added!');
  loadData(true);
}

function renderTransport() {
  const { transport } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Add Bus Route</div>
      <form onsubmit="addRoute(event)">
        <div class="form-grid">
          <div class="field"><label>Route Name</label><input id="rtName" required placeholder="Route C - East Express" /></div>
          <div class="field"><label>Vehicle No</label><input id="rtVeh" required placeholder="DL-01-XX-1234" /></div>
          <div class="field"><label>Driver Name</label><input id="rtDriver" required /></div>
          <div class="field"><label>Pickup Time</label><input id="rtTime" value="07:20 AM" required /></div>
        </div>
        <div class="field" style="margin-bottom:12px;"><label>Stops</label><input id="rtStops" required placeholder="Stop 1 -> Stop 2 -> School" /></div>
        <button class="btn btn-primary" type="submit">Add Route</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Active Bus Routes</div>
      ${transport.map(r => `<div class="list-item"><strong>${r.routeName}</strong> (${r.vehicleNo})<div class="muted">Driver: ${r.driverName} • ${r.morningTime}</div><p style="font-size:13px;">${r.stops}</p></div>`).join('') || '<div class="empty">No routes configured.</div>'}
    </div>
  `;
}
async function addRoute(e) {
  e.preventDefault();
  await api('/api/transport', { method: 'POST', body: JSON.stringify({ schoolId: state.schoolId, routeName: rtName.value, vehicleNo: rtVeh.value, driverName: rtDriver.value, morningTime: rtTime.value, stops: rtStops.value }) });
  toast('Bus route added!');
  loadData(true);
}

function renderMessages() {
  const { messages } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Messages from Parents / Students / Teachers</div>
      ${messages.map(m => `<div class="list-item"><div class="list-item-top"><strong>${m.subject}</strong><span class="badge badge-info">${m.senderRole}</span></div><p style="font-size:13px;">${m.body}</p><div class="muted" style="margin-top:6px;">From: ${m.senderName} → ${m.recipient}</div></div>`).join('') || '<div class="empty">Inbox empty.</div>'}
    </div>
  `;
}

window.addStudent = addStudent;
window.deleteStudent = deleteStudent;
window.addTeacher = addTeacher;
window.deleteTeacher = deleteTeacher;
window.saveAdminAttendance = saveAdminAttendance;
window.addTimetable = addTimetable;
window.delTimetable = delTimetable;
window.addExamMark = addExamMark;
window.createFee = createFee;
window.reviewLeave = reviewLeave;
window.addNotice = addNotice;
window.delNotice = delNotice;
window.addBook = addBook;
window.addRoute = addRoute;

document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; render(); }));
els.schoolSelect.addEventListener('change', (e) => {
  state.schoolId = e.target.value;
  localStorage.setItem('indus_admin_school', state.schoolId);
  loadData();
});

window.fillDemo = fillDemo;
window.handleLogin = handleLogin;
window.handleLogout = handleLogout;

bootAuth();
