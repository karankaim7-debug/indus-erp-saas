const API_BASE = window.INDUS_API_BASE || 'http://localhost:4000';

const state = {
  tab: 'dashboard',
  schoolId: localStorage.getItem('indus_user_school') || 'sch-indus-delhi',
  role: localStorage.getItem('indus_user_role') || 'Student',
  token: localStorage.getItem('indus_user_token') || '',
  user: null,
  data: null,
  connected: false
};

const els = {
  authOverlay: document.getElementById('authOverlay'),
  appShell: document.getElementById('appShell'),
  authError: document.getElementById('authError'),
  schoolSelect: document.getElementById('schoolSelect'),
  roleSelect: document.getElementById('roleSelect'),
  pageTitle: document.getElementById('pageTitle'),
  pageSubtitle: document.getElementById('pageSubtitle'),
  userPill: document.getElementById('userPill'),
  syncBadge: document.getElementById('syncBadge'),
  contentArea: document.getElementById('contentArea'),
  disabledBanner: document.getElementById('schoolDisabledBanner'),
  toastContainer: document.getElementById('toastContainer')
};

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  els.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function fmtMoney(v) {
  return '₹' + Number(v || 0).toLocaleString('en-IN');
}

function activeStudent() {
  const students = state.data?.students || [];
  return students[0] || null;
}

function activeTeacher() {
  const teachers = state.data?.teachers || [];
  return teachers[0] || null;
}

function currentSchool() {
  return state.data?.school || (state.data?.schools || []).find(s => s.id === state.schoolId) || null;
}

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'X-School-Id': state.schoolId,
      'X-Role': state.role,
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(opts.headers || {})
    }
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'API Error');
  return res.json();
}

function showAuthError(msg) {
  els.authError.textContent = msg;
  els.authError.classList.toggle('hidden', !msg);
}

function setAuthMode(mode) {
  showAuthError('');
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
  document.getElementById('loginForm').classList.toggle('hidden', mode !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', mode !== 'register');
}

function fillDemo(email, pass) {
  setAuthMode('login');
  document.getElementById('loginEmail').value = email;
  document.getElementById('loginPassword').value = pass;
}

async function handleLogin(e) {
  e.preventDefault();
  showAuthError('');
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value
      })
    });
    state.token = res.token;
    state.user = res.user;
    if (res.user.schoolId && res.user.schoolId !== 'ALL') state.schoolId = res.user.schoolId;
    if (['Student', 'Parent', 'Teacher'].includes(res.user.role)) state.role = res.user.role;
    localStorage.setItem('indus_user_token', state.token);
    localStorage.setItem('indus_user_school', state.schoolId);
    localStorage.setItem('indus_user_role', state.role);
    els.roleSelect.value = state.role;
    enterApp();
  } catch (err) {
    showAuthError(err.message);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  showAuthError('');
  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        role: document.getElementById('regRole').value,
        password: document.getElementById('regPassword').value,
        schoolId: state.schoolId
      })
    });
    state.token = res.token;
    state.user = res.user;
    state.role = res.user.role;
    localStorage.setItem('indus_user_token', state.token);
    localStorage.setItem('indus_user_role', state.role);
    els.roleSelect.value = state.role;
    enterApp();
  } catch (err) {
    showAuthError(err.message);
  }
}

async function handleLogout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch (_) {}
  state.token = '';
  state.user = null;
  localStorage.removeItem('indus_user_token');
  els.appShell.classList.add('hidden');
  els.authOverlay.classList.remove('hidden');
}

function enterApp() {
  els.authOverlay.classList.add('hidden');
  els.appShell.classList.remove('hidden');
  loadData();
  if (!window._sseStarted) {
    window._sseStarted = true;
    connectSSE();
  }
}

async function bootAuth() {
  if (!state.token) return;
  try {
    const res = await api('/api/auth/me');
    state.user = res.user;
    if (res.user.schoolId && res.user.schoolId !== 'ALL') state.schoolId = res.user.schoolId;
    if (['Student', 'Parent', 'Teacher'].includes(res.user.role)) state.role = res.user.role;
    els.roleSelect.value = state.role;
    enterApp();
  } catch (_) {
    state.token = '';
    localStorage.removeItem('indus_user_token');
  }
}

async function loadData(silent = false) {
  try {
    const data = await api(`/api/bootstrap?schoolId=${encodeURIComponent(state.schoolId)}`);
    state.data = data;

    // Ensure selected school exists
    if (!data.schools.some(s => s.id === state.schoolId) && data.schools.length > 0) {
      state.schoolId = data.schools[0].id;
    }

    // Populate school dropdown
    els.schoolSelect.innerHTML = data.schools.map(s =>
      `<option value="${s.id}" ${s.id === state.schoolId ? 'selected' : ''}>${s.name} ${s.status === 'suspended' ? '(Suspended)' : ''}</option>`
    ).join('');

    const school = currentSchool();
    els.disabledBanner.classList.toggle('hidden', !school || school.status !== 'suspended');
    els.pageSubtitle.textContent = school ? `${school.name} • Code: ${school.code} • Session ${school.session}` : 'No school connected';
    els.userPill.textContent = state.role === 'Teacher'
      ? `Teacher: ${activeTeacher()?.name || 'Staff'}`
      : state.role === 'Parent'
        ? `Parent of ${activeStudent()?.name || 'Student'}`
        : `Student: ${activeStudent()?.name || 'User'}`;

    render();
  } catch (err) {
    if (!silent) toast('Backend connection failed. Start backend on port 4000.');
    els.contentArea.innerHTML = `<div class="card"><div class="card-title">Cannot connect to Indus ERP Backend</div><p class="muted" style="margin-top:8px;">Please ensure <code>backend/server.js</code> is running on <strong>http://localhost:4000</strong>.</p></div>`;
  }
}

function connectSSE() {
  const es = new EventSource(`${API_BASE}/api/events`);
  es.onopen = () => {
    state.connected = true;
    els.syncBadge.className = 'badge badge-live';
    els.syncBadge.innerHTML = '<span class="dot"></span> Live Sync Connected';
  };
  es.onerror = () => {
    state.connected = false;
    els.syncBadge.className = 'badge badge-off';
    els.syncBadge.innerHTML = '<span class="dot"></span> Reconnecting...';
  };
  es.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === 'DATA_UPDATED' || msg.type === 'DB_RESET') {
        loadData(true);
        if (msg.payload?.log?.details) {
          toast(`Live Sync: ${msg.payload.log.details}`);
        }
      }
    } catch (_) {}
  };
}

const TITLES = {
  dashboard: 'Dashboard',
  attendance: 'Attendance',
  timetable: 'Timetable',
  assignments: 'Assignments & Homework',
  exams: 'Exams & Report Card',
  fees: 'Fees & Payments',
  leaves: 'Leave Requests',
  library: 'Library Catalog',
  transport: 'Bus & Transport',
  notices: 'Notices & Announcements',
  messages: 'Messages & Support'
};

function render() {
  if (!state.data) return;
  els.pageTitle.textContent = TITLES[state.tab] || 'Dashboard';

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });

  switch (state.tab) {
    case 'dashboard': renderDashboard(); break;
    case 'attendance': renderAttendance(); break;
    case 'timetable': renderTimetable(); break;
    case 'assignments': renderAssignments(); break;
    case 'exams': renderExams(); break;
    case 'fees': renderFees(); break;
    case 'leaves': renderLeaves(); break;
    case 'library': renderLibrary(); break;
    case 'transport': renderTransport(); break;
    case 'notices': renderNotices(); break;
    case 'messages': renderMessages(); break;
  }
}

function renderDashboard() {
  const { students, attendance, fees, assignments, notices, timetable, leaves } = state.data;
  const stu = activeStudent();
  const stuFees = stu ? fees.filter(f => f.studentId === stu.id) : fees;
  const pendingFees = stuFees.filter(f => f.status !== 'Paid').reduce((a, b) => a + Number(b.amount || 0), 0);
  const myAttendance = stu ? attendance.filter(a => a.studentId === stu.id) : attendance;
  const attRate = stu ? stu.attendanceRate : (myAttendance.length ? Math.round((myAttendance.filter(a => a.status !== 'Absent').length / myAttendance.length) * 100) : 100);
  const openAsg = assignments.filter(a => !stu || !a.submissions.some(s => s.studentId === stu.id)).length;
  const pendingLeaves = leaves.filter(l => l.status === 'Pending').length;

  els.contentArea.innerHTML = `
    <div class="stats-grid">
      <div class="card">
        <div class="stat-label">${state.role === 'Teacher' ? 'Class Students' : 'Attendance Rate'}</div>
        <div class="stat-value">${state.role === 'Teacher' ? students.length : attRate + '%'}</div>
        <div class="stat-sub">${state.role === 'Teacher' ? 'Active enrolled learners' : 'Overall attendance score'}</div>
        ${state.role !== 'Teacher' ? `<div class="progress-track"><div class="progress-fill" style="width:${attRate}%"></div></div>` : ''}
      </div>
      <div class="card">
        <div class="stat-label">Pending Fees</div>
        <div class="stat-value">${fmtMoney(pendingFees)}</div>
        <div class="stat-sub">${stuFees.filter(f => f.status !== 'Paid').length} unpaid invoice(s)</div>
      </div>
      <div class="card">
        <div class="stat-label">Active Assignments</div>
        <div class="stat-value">${openAsg}</div>
        <div class="stat-sub">Synced live with teachers</div>
      </div>
      <div class="card">
        <div class="stat-label">Pending Leaves</div>
        <div class="stat-value">${pendingLeaves}</div>
        <div class="stat-sub">${notices.length} school notice(s) active</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Today's Timetable</div>
          <button class="btn btn-outline btn-sm" onclick="switchTab('timetable')">View All</button>
        </div>
        ${timetable.slice(0, 4).length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Time</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead>
              <tbody>
                ${timetable.slice(0, 4).map(t => `<tr><td>${t.time}</td><td><strong>${t.subject}</strong></td><td>${t.teacher}</td><td>${t.room}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty">No timetable scheduled yet.</div>`}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Latest Notices</div>
          <button class="btn btn-outline btn-sm" onclick="switchTab('notices')">View All</button>
        </div>
        ${notices.slice(0, 3).map(n => `
          <div class="list-item">
            <div class="list-item-top">
              <h4>${n.title}</h4>
              <span class="badge ${n.priority === 'important' ? 'badge-warning' : 'badge-info'}">${n.schoolId === 'ALL' ? 'SaaS Global' : n.priority}</span>
            </div>
            <p>${n.body}</p>
          </div>
        `).join('') || '<div class="empty">No notices available.</div>'}
      </div>
    </div>
  `;
}

function renderAttendance() {
  const { students, attendance } = state.data;
  const stu = activeStudent();
  const isTeacher = state.role === 'Teacher';
  const today = new Date().toISOString().slice(0, 10);

  let html = '';
  if (isTeacher) {
    html += `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Mark Class Attendance (Teacher View)</div>
          <span class="badge badge-info">Date: ${today}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Roll</th><th>Student</th><th>Class</th><th>Current Rate</th><th>Mark Status</th></tr></thead>
            <tbody>
              ${students.map(s => `
                <tr>
                  <td>${s.rollNo}</td>
                  <td><strong>${s.name}</strong></td>
                  <td>${s.className}</td>
                  <td>${s.attendanceRate}%</td>
                  <td>
                    <select id="att-status-${s.id}" style="padding:6px;border-radius:6px;border:1px solid #cbd5e1;">
                      <option value="Present">Present</option>
                      <option value="Absent">Absent</option>
                      <option value="Late">Late</option>
                    </select>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div style="margin-top:14px;">
          <button class="btn btn-primary" onclick="saveTeacherAttendance()">Save & Sync Attendance Live</button>
        </div>
      </div>
    `;
  }

  const rows = isTeacher ? attendance : (stu ? attendance.filter(a => a.studentId === stu.id) : attendance);
  html += `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Attendance History</div>
        <span class="badge badge-success">${rows.length} record(s)</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Student</th><th>Class</th><th>Status</th><th>Marked By</th></tr></thead>
          <tbody>
            ${rows.map(a => {
              const s = students.find(x => x.id === a.studentId);
              const cls = a.status === 'Present' ? 'badge-success' : a.status === 'Late' ? 'badge-warning' : 'badge-danger';
              return `<tr>
                <td>${a.date}</td>
                <td>${s ? s.name : a.studentId}</td>
                <td>${a.className}</td>
                <td><span class="badge ${cls}">${a.status}</span></td>
                <td>${a.markedBy}</td>
              </tr>`;
            }).join('') || '<tr><td colspan="5" class="empty">No attendance records found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
  els.contentArea.innerHTML = html;
}

async function saveTeacherAttendance() {
  const date = new Date().toISOString().slice(0, 10);
  const records = state.data.students.map(s => ({
    schoolId: state.schoolId,
    studentId: s.id,
    className: s.className,
    date,
    status: document.getElementById(`att-status-${s.id}`)?.value || 'Present',
    markedBy: activeTeacher()?.name || 'Teacher'
  }));
  await api('/api/attendance', { method: 'POST', body: JSON.stringify({ records, markedBy: activeTeacher()?.name || 'Teacher', role: 'Teacher' }) });
  toast('Attendance saved & synced across all portals!');
  loadData(true);
}

function renderTimetable() {
  const { timetable } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Weekly Class Timetable</div>
        <span class="badge badge-info">${timetable.length} slot(s)</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Room</th></tr></thead>
          <tbody>
            ${timetable.map(t => `<tr>
              <td><strong>${t.day}</strong></td>
              <td>${t.time}</td>
              <td>${t.className}</td>
              <td>${t.subject}</td>
              <td>${t.teacher}</td>
              <td>${t.room}</td>
            </tr>`).join('') || '<tr><td colspan="6" class="empty">No timetable entries yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAssignments() {
  const { assignments } = state.data;
  const stu = activeStudent();
  const isTeacher = state.role === 'Teacher';

  let html = '';
  if (isTeacher) {
    html += `
      <div class="card">
        <div class="card-title" style="margin-bottom:12px;">Post New Assignment (Teacher)</div>
        <form onsubmit="createAssignment(event)">
          <div class="form-grid">
            <div class="field"><label>Title</label><input id="asgTitle" required placeholder="e.g. Algebra Practice Set" /></div>
            <div class="field"><label>Subject</label><input id="asgSubject" required value="Mathematics" /></div>
            <div class="field"><label>Class</label><input id="asgClass" required value="10-A" /></div>
            <div class="field"><label>Due Date</label><input id="asgDue" type="date" required value="2027-01-12" /></div>
          </div>
          <div class="field" style="margin-bottom:12px;"><label>Description</label><textarea id="asgDesc" rows="2" placeholder="Instructions for students..."></textarea></div>
          <button class="btn btn-primary" type="submit">Publish Assignment</button>
        </form>
      </div>
    `;
  }

  html += `<div class="card"><div class="card-title" style="margin-bottom:14px;">Assignments List</div>`;
  html += assignments.map(a => {
    const submitted = stu && a.submissions.some(s => s.studentId === stu.id);
    return `
      <div class="list-item">
        <div class="list-item-top">
          <div>
            <h4>${a.title}</h4>
            <div class="muted">${a.subject} • Class ${a.className} • Due: ${a.dueDate} • By ${a.assignedBy}</div>
          </div>
          <span class="badge ${submitted ? 'badge-success' : 'badge-warning'}">${submitted ? 'Submitted' : `${a.submissions.length} Submission(s)`}</span>
        </div>
        <p style="margin:6px 0 10px;">${a.description || ''}</p>
        ${!isTeacher && !submitted && stu ? `<button class="btn btn-primary btn-sm" onclick="submitAssignment('${a.id}')">Mark & Submit Homework</button>` : ''}
      </div>
    `;
  }).join('') || '<div class="empty">No assignments posted yet.</div>';
  html += `</div>`;
  els.contentArea.innerHTML = html;
}

async function createAssignment(e) {
  e.preventDefault();
  await api('/api/assignments', {
    method: 'POST',
    body: JSON.stringify({
      schoolId: state.schoolId,
      title: document.getElementById('asgTitle').value,
      subject: document.getElementById('asgSubject').value,
      className: document.getElementById('asgClass').value,
      dueDate: document.getElementById('asgDue').value,
      description: document.getElementById('asgDesc').value,
      assignedBy: activeTeacher()?.name || 'Teacher'
    })
  });
  toast('Assignment published live!');
  loadData(true);
}

async function submitAssignment(id) {
  const stu = activeStudent();
  if (!stu) return;
  await api(`/api/assignments/${id}/submit`, {
    method: 'POST',
    body: JSON.stringify({ studentId: stu.id, note: 'Submitted via Indus ERP User Portal' })
  });
  toast('Assignment submitted successfully!');
  loadData(true);
}

function renderExams() {
  const { exams, students } = state.data;
  const stu = activeStudent();
  const rows = state.role === 'Teacher' ? exams : (stu ? exams.filter(e => e.studentId === stu.id) : exams);
  const totalMarks = rows.reduce((s, r) => s + Number(r.marks || 0), 0);
  const totalMax = rows.reduce((s, r) => s + Number(r.maxMarks || 100), 0);
  const pct = totalMax ? ((totalMarks / totalMax) * 100).toFixed(1) : '0.0';

  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Exams & Report Card</div>
          <div class="muted">${stu && state.role !== 'Teacher' ? `Student: ${stu.name} (${stu.className}) • Overall: ${pct}%` : 'All Published Marks'}</div>
        </div>
        <button class="btn btn-outline btn-sm no-print" onclick="window.print()">Print Report Card</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Exam</th><th>Student</th><th>Subject</th><th>Marks</th><th>Grade</th></tr></thead>
          <tbody>
            ${rows.map(r => {
              const s = students.find(x => x.id === r.studentId);
              return `<tr>
                <td>${r.examName}</td>
                <td>${s ? s.name : r.studentId}</td>
                <td><strong>${r.subject}</strong></td>
                <td>${r.marks} / ${r.maxMarks}</td>
                <td><span class="badge badge-success">${r.grade}</span></td>
              </tr>`;
            }).join('') || '<tr><td colspan="5" class="empty">No exam results published yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderFees() {
  const { fees, students } = state.data;
  const stu = activeStudent();
  const rows = state.role === 'Teacher' ? fees : (stu ? fees.filter(f => f.studentId === stu.id) : fees);

  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Fees & Online Payment</div>
        <span class="badge badge-info">Real-time Ledger Sync</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Invoice</th><th>Student</th><th>Amount</th><th>Due Date</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${rows.map(f => {
              const s = students.find(x => x.id === f.studentId);
              return `<tr>
                <td><strong>${f.title}</strong></td>
                <td>${s ? s.name : f.studentId}</td>
                <td>${fmtMoney(f.amount)}</td>
                <td>${f.dueDate}</td>
                <td><span class="badge ${f.status === 'Paid' ? 'badge-success' : 'badge-danger'}">${f.status}</span></td>
                <td>
                  ${f.status !== 'Paid'
                    ? `<button class="btn btn-success btn-sm" onclick="payFee('${f.id}')">Pay Now (UPI)</button>`
                    : `<span class="muted">Paid via ${f.paymentMethod || 'Online'}</span>`}
                </td>
              </tr>`;
            }).join('') || '<tr><td colspan="6" class="empty">No fee invoices found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function payFee(id) {
  await api(`/api/fees/${id}/pay`, {
    method: 'POST',
    body: JSON.stringify({ paymentMethod: 'UPI', actor: activeStudent()?.name || 'Parent', role: state.role })
  });
  toast('Fee paid! Admin ledger updated in real time.');
  loadData(true);
}

function renderLeaves() {
  const { leaves } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Apply for Leave</div>
      <form onsubmit="submitLeave(event)">
        <div class="form-grid">
          <div class="field"><label>From Date</label><input id="lvFrom" type="date" required value="2027-01-10" /></div>
          <div class="field"><label>To Date</label><input id="lvTo" type="date" required value="2027-01-11" /></div>
          <div class="field"><label>Reason</label><input id="lvReason" required placeholder="Medical / Family / Personal" /></div>
        </div>
        <button class="btn btn-primary" type="submit">Submit Leave Request</button>
      </form>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Leave History & Approval Status</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Applicant</th><th>Role</th><th>Dates</th><th>Reason</th><th>Status</th><th>Reviewed By</th></tr></thead>
          <tbody>
            ${leaves.map(l => {
              const cls = l.status === 'Approved' ? 'badge-success' : l.status === 'Rejected' ? 'badge-danger' : 'badge-warning';
              return `<tr>
                <td><strong>${l.applicantName}</strong></td>
                <td>${l.applicantRole}</td>
                <td>${l.fromDate} → ${l.toDate}</td>
                <td>${l.reason}</td>
                <td><span class="badge ${cls}">${l.status}</span></td>
                <td>${l.reviewedBy || '—'}</td>
              </tr>`;
            }).join('') || '<tr><td colspan="6" class="empty">No leave requests yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function submitLeave(e) {
  e.preventDefault();
  const isTeacher = state.role === 'Teacher';
  await api('/api/leaves', {
    method: 'POST',
    body: JSON.stringify({
      schoolId: state.schoolId,
      applicantId: isTeacher ? activeTeacher()?.id : activeStudent()?.id,
      applicantName: isTeacher ? activeTeacher()?.name : activeStudent()?.name,
      applicantRole: state.role,
      fromDate: document.getElementById('lvFrom').value,
      toDate: document.getElementById('lvTo').value,
      reason: document.getElementById('lvReason').value
    })
  });
  toast('Leave request sent to School Admin!');
  loadData(true);
}

function renderLibrary() {
  const { library } = state.data;
  const stu = activeStudent();
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Library Catalog</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>Author</th><th>ISBN</th><th>Available</th><th>Your Status</th></tr></thead>
          <tbody>
            ${library.map(b => {
              const issued = stu && (b.issuedTo || []).includes(stu.id);
              return `<tr>
                <td><strong>${b.title}</strong></td>
                <td>${b.author}</td>
                <td>${b.isbn}</td>
                <td>${b.availableCopies} / ${b.totalCopies}</td>
                <td>${issued ? '<span class="badge badge-info">Issued to You</span>' : '<span class="badge badge-success">Available</span>'}</td>
              </tr>`;
            }).join('') || '<tr><td colspan="5" class="empty">No books added for this school yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderTransport() {
  const { transport } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">School Bus Routes & Live Status</div>
      ${transport.map(r => `
        <div class="list-item">
          <div class="list-item-top">
            <div>
              <h4>${r.routeName} (${r.vehicleNo})</h4>
              <div class="muted">Driver: ${r.driverName} • Phone: ${r.driverPhone} • Morning Pickup: ${r.morningTime}</div>
            </div>
            <span class="badge badge-success">${r.status}</span>
          </div>
          <p><strong>Stops:</strong> ${r.stops}</p>
        </div>
      `).join('') || '<div class="empty">No transport routes configured for this school.</div>'}
    </div>
  `;
}

function renderNotices() {
  const { notices } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">School & SaaS Notices</div>
      ${notices.map(n => `
        <div class="list-item">
          <div class="list-item-top">
            <div>
              <h4>${n.title}</h4>
              <div class="muted">By ${n.author} • Audience: ${n.audience}</div>
            </div>
            <span class="badge ${n.schoolId === 'ALL' ? 'badge-info' : (n.priority === 'important' ? 'badge-warning' : 'badge-success')}">${n.schoolId === 'ALL' ? 'Global Broadcast' : n.priority}</span>
          </div>
          <p>${n.body}</p>
        </div>
      `).join('') || '<div class="empty">No notices found.</div>'}
    </div>
  `;
}

function renderMessages() {
  const { messages } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Send Message to School Admin</div>
      <form onsubmit="sendMessage(event)">
        <div class="form-grid">
          <div class="field"><label>Recipient</label><select id="msgTo"><option>School Admin</option><option>Class Teacher</option><option>Accounts Office</option></select></div>
          <div class="field"><label>Subject</label><input id="msgSubject" required placeholder="e.g. Fee receipt query" /></div>
        </div>
        <div class="field" style="margin-bottom:12px;"><label>Message</label><textarea id="msgBody" rows="3" required placeholder="Write your message..."></textarea></div>
        <button class="btn btn-primary" type="submit">Send Message</button>
      </form>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Message History</div>
      ${messages.map(m => `
        <div class="list-item">
          <div class="list-item-top">
            <h4>${m.subject}</h4>
            <span class="badge badge-info">To: ${m.recipient}</span>
          </div>
          <p>${m.body}</p>
          <div class="muted" style="margin-top:6px;">From: ${m.senderName} (${m.senderRole})</div>
        </div>
      `).join('') || '<div class="empty">No messages yet.</div>'}
    </div>
  `;
}

async function sendMessage(e) {
  e.preventDefault();
  await api('/api/messages', {
    method: 'POST',
    body: JSON.stringify({
      schoolId: state.schoolId,
      senderName: state.role === 'Teacher' ? activeTeacher()?.name : activeStudent()?.name,
      senderRole: state.role,
      recipient: document.getElementById('msgTo').value,
      subject: document.getElementById('msgSubject').value,
      body: document.getElementById('msgBody').value
    })
  });
  toast('Message delivered live!');
  loadData(true);
}

window.switchTab = (tab) => { state.tab = tab; render(); };
window.saveTeacherAttendance = saveTeacherAttendance;
window.createAssignment = createAssignment;
window.submitAssignment = submitAssignment;
window.payFee = payFee;
window.submitLeave = submitLeave;
window.sendMessage = sendMessage;

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    state.tab = btn.dataset.tab;
    render();
  });
});

els.schoolSelect.addEventListener('change', (e) => {
  state.schoolId = e.target.value;
  localStorage.setItem('indus_user_school', state.schoolId);
  loadData();
});

els.roleSelect.value = state.role;
els.roleSelect.addEventListener('change', (e) => {
  state.role = e.target.value;
  localStorage.setItem('indus_user_role', state.role);
  render();
});

window.setAuthMode = setAuthMode;
window.fillDemo = fillDemo;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.handleLogout = handleLogout;

bootAuth();
