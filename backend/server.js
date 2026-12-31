const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createSeedData, createDefaultUsers, hashPassword } = require('./seed');

const TOKEN_SECRET = process.env.INDUS_TOKEN_SECRET || 'indus-erp-ocean-secret-2026';

function signToken(user) {
  const payload = Buffer.from(JSON.stringify({
    sub: user.id,
    email: user.email,
    role: user.role,
    schoolId: user.schoolId,
    name: user.name,
    linkedId: user.linkedId || null,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp && data.exp < Date.now()) return null;
    return data;
  } catch (_) {
    return null;
  }
}

function sanitizeUser(u) {
  if (!u) return null;
  const { passwordHash, ...safe } = u;
  return safe;
}

const PORT = process.env.PORT || 4000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Ensure persistent database exists
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
let db = null;
if (fs.existsSync(DB_FILE)) {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (err) {
    console.warn('Database file corrupted, recreating from seed...');
    db = createSeedData();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  }
} else {
  db = createSeedData();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Backfill default auth users if upgrading from v1 db.json
if (!Array.isArray(db.users) || db.users.length === 0) {
  db.users = createDefaultUsers();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function saveDB() {
  db.meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function uid(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function calcGrade(marks, maxMarks) {
  const pct = maxMarks > 0 ? (marks / maxMarks) * 100 : 0;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 33) return 'D';
  return 'F';
}

// Connected Server-Sent Events (SSE) clients for real-time cross-app sync
const sseClients = new Set();

function broadcast(eventType, payload) {
  const message = `data: ${JSON.stringify({ type: eventType, payload, timestamp: new Date().toISOString() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(message);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function addAudit(schoolId, actor, role, action, details) {
  const entry = {
    id: uid('log'),
    schoolId: schoolId || 'ALL',
    actor: actor || 'User',
    role: role || 'System',
    action,
    details,
    createdAt: new Date().toISOString()
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 150) db.auditLogs.pop();
  return entry;
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-School-Id, X-Role'
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function filterBySchool(list, schoolId) {
  if (!schoolId || schoolId === 'ALL') return list;
  return list.filter(item => item.schoolId === schoolId || item.schoolId === 'ALL');
}

function getSchoolSnapshot(schoolId) {
  const schools = db.schools;
  const plans = db.plans;
  if (!schoolId || schoolId === 'ALL') {
    return {
      meta: db.meta,
      plans,
      schools,
      students: db.students,
      teachers: db.teachers,
      attendance: db.attendance,
      timetable: db.timetable,
      assignments: db.assignments,
      exams: db.exams,
      fees: db.fees,
      leaves: db.leaves,
      notices: db.notices,
      library: db.library,
      transport: db.transport,
      messages: db.messages,
      auditLogs: db.auditLogs
    };
  }
  return {
    meta: db.meta,
    plans,
    schools,
    school: schools.find(s => s.id === schoolId) || schools[0] || null,
    students: filterBySchool(db.students, schoolId),
    teachers: filterBySchool(db.teachers, schoolId),
    attendance: filterBySchool(db.attendance, schoolId),
    timetable: filterBySchool(db.timetable, schoolId),
    assignments: filterBySchool(db.assignments, schoolId),
    exams: filterBySchool(db.exams, schoolId),
    fees: filterBySchool(db.fees, schoolId),
    leaves: filterBySchool(db.leaves, schoolId),
    notices: filterBySchool(db.notices, schoolId),
    library: filterBySchool(db.library, schoolId),
    transport: filterBySchool(db.transport, schoolId),
    messages: filterBySchool(db.messages, schoolId),
    auditLogs: filterBySchool(db.auditLogs, schoolId)
  };
}

function computeSaasMetrics() {
  const activeSchools = db.schools.filter(s => s.status === 'active').length;
  const mrr = db.schools.reduce((sum, s) => {
    if (s.status !== 'active') return sum;
    const plan = db.plans.find(p => p.id === s.planId);
    return sum + (plan ? plan.priceMonthly : 0);
  }, 0);
  const feeCollected = db.fees.filter(f => f.status === 'Paid').reduce((s, f) => s + Number(f.amount || 0), 0);
  const feePending = db.fees.filter(f => f.status !== 'Paid').reduce((s, f) => s + Number(f.amount || 0), 0);
  return {
    totalSchools: db.schools.length,
    activeSchools,
    suspendedSchools: db.schools.length - activeSchools,
    mrr,
    totalStudents: db.students.length,
    totalTeachers: db.teachers.length,
    feeCollected,
    feePending,
    connectedClients: sseClients.size,
    totalAuditLogs: db.auditLogs.length
  };
}

const server = http.createServer(async (req, res) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-School-Id, X-Role'
    });
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;
  const schoolId = parsedUrl.searchParams.get('schoolId') || req.headers['x-school-id'] || '';

  try {
    // Health Check
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJSON(res, 200, {
        status: 'ok',
        service: 'Indus ERP SaaS Backend v2.0',
        authEnabled: true,
        connectedClients: sseClients.size,
        schools: db.schools.length,
        users: (db.users || []).length,
        updatedAt: db.meta.updatedAt
      });
    }

    // ===== AUTHENTICATION (LOGIN / REGISTER / ME / LOGOUT) =====
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await parseBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = (db.users || []).find(u => u.email.toLowerCase() === email);
      if (!user || user.passwordHash !== hashPassword(password)) {
        return sendJSON(res, 401, { error: 'Invalid email or password.' });
      }
      const token = signToken(user);
      const log = addAudit(user.schoolId, user.name, user.role, 'USER_LOGIN', `${user.name} (${user.role}) signed in.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'audit', schoolId: user.schoolId, log });
      return sendJSON(res, 200, { token, user: sanitizeUser(user) });
    }

    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const role = ['Student', 'Parent', 'Teacher', 'Admin'].includes(body.role) ? body.role : 'Student';
      const sid = body.schoolId || 'sch-indus-delhi';
      if (!name || !email || password.length < 4) {
        return sendJSON(res, 400, { error: 'Name, valid email, and password (min 4 chars) are required.' });
      }
      if ((db.users || []).some(u => u.email.toLowerCase() === email)) {
        return sendJSON(res, 409, { error: 'An account with this email already exists.' });
      }
      const newUser = {
        id: uid('usr'),
        name,
        email,
        passwordHash: hashPassword(password),
        role,
        schoolId: sid,
        linkedId: role === 'Student' ? 'stu-101' : (role === 'Teacher' ? 'tch-1' : null)
      };
      db.users.push(newUser);
      const token = signToken(newUser);
      const log = addAudit(sid, name, role, 'USER_REGISTERED', `New ${role} account registered: ${email}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'users', schoolId: sid, log });
      return sendJSON(res, 201, { token, user: sanitizeUser(newUser) });
    }

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const claims = verifyToken(req.headers.authorization);
      if (!claims) return sendJSON(res, 401, { error: 'Unauthorized or expired session.' });
      const user = (db.users || []).find(u => u.id === claims.sub);
      if (!user) return sendJSON(res, 401, { error: 'User not found.' });
      return sendJSON(res, 200, { user: sanitizeUser(user) });
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const claims = verifyToken(req.headers.authorization);
      if (claims) {
        addAudit(claims.schoolId, claims.name, claims.role, 'USER_LOGOUT', `${claims.name} signed out.`);
        saveDB();
      }
      return sendJSON(res, 200, { ok: true });
    }

    if (req.method === 'GET' && pathname === '/api/users') {
      return sendJSON(res, 200, (db.users || []).map(sanitizeUser));
    }

    // Real-Time SSE stream
    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
      });
      res.write(`data: ${JSON.stringify({ type: 'CONNECTED', payload: { clients: sseClients.size + 1 }, timestamp: new Date().toISOString() })}\n\n`);
      sseClients.add(res);
      broadcast('CLIENTS_CHANGED', { clients: sseClients.size });

      const keepAlive = setInterval(() => {
        try {
          res.write(`: ping\n\n`);
        } catch (_) {
          clearInterval(keepAlive);
          sseClients.delete(res);
        }
      }, 25000);

      req.on('close', () => {
        clearInterval(keepAlive);
        sseClients.delete(res);
        broadcast('CLIENTS_CHANGED', { clients: sseClients.size });
      });
      return;
    }

    // Bootstrap snapshot
    if (req.method === 'GET' && pathname === '/api/bootstrap') {
      const data = getSchoolSnapshot(schoolId || 'ALL');
      data.metrics = computeSaasMetrics();
      return sendJSON(res, 200, data);
    }

    // Reset Demo Database
    if (req.method === 'POST' && pathname === '/api/reset') {
      db = createSeedData();
      saveDB();
      broadcast('DB_RESET', { message: 'Demo database reset' });
      return sendJSON(res, 200, { ok: true, message: 'Database reset to default seed data' });
    }

    // ===== SCHOOLS (MULTI-TENANT SAAS) =====
    if (req.method === 'GET' && pathname === '/api/schools') {
      return sendJSON(res, 200, db.schools);
    }
    if (req.method === 'POST' && pathname === '/api/schools') {
      const body = await parseBody(req);
      const plan = db.plans.find(p => p.id === body.planId) || db.plans[1];
      const modules = {};
      ['attendance', 'timetable', 'notices', 'exams', 'fees', 'assignments', 'leave', 'library', 'transport', 'messages'].forEach(m => {
        modules[m] = body.modules && typeof body.modules[m] === 'boolean' ? body.modules[m] : plan.modules.includes(m);
      });
      const school = {
        id: uid('sch'),
        code: (body.code || `SCH-${Math.floor(100 + Math.random() * 900)}`).toUpperCase(),
        name: body.name || 'New School',
        city: body.city || 'India',
        domain: body.domain || `${(body.name || 'school').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}.induserp.in`,
        principal: body.principal || 'Principal',
        email: body.email || 'admin@school.edu.in',
        phone: body.phone || '+91 90000 00000',
        planId: plan.id,
        status: 'active',
        session: body.session || '2026-27',
        modules,
        createdAt: new Date().toISOString()
      };
      db.schools.push(school);
      const log = addAudit(school.id, body.actor || 'Super Admin', 'Super Admin', 'SCHOOL_CREATED', `Created school tenant "${school.name}" (${school.code}) on ${plan.name} plan.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'schools', schoolId: school.id, log });
      return sendJSON(res, 201, school);
    }
    if (pathname.startsWith('/api/schools/') && (req.method === 'PATCH' || req.method === 'PUT')) {
      const id = pathname.split('/')[3];
      const school = db.schools.find(s => s.id === id);
      if (!school) return sendJSON(res, 404, { error: 'School not found' });
      const body = await parseBody(req);
      if (body.name) school.name = body.name;
      if (body.city) school.city = body.city;
      if (body.domain) school.domain = body.domain;
      if (body.principal) school.principal = body.principal;
      if (body.email) school.email = body.email;
      if (body.phone) school.phone = body.phone;
      if (body.session) school.session = body.session;
      if (body.status) school.status = body.status;
      if (body.planId) school.planId = body.planId;
      if (body.modules && typeof body.modules === 'object') {
        school.modules = { ...school.modules, ...body.modules };
      }
      const log = addAudit(school.id, body.actor || 'Super Admin', body.role || 'Super Admin', 'SCHOOL_UPDATED', `Updated tenant "${school.name}" settings/status.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'schools', schoolId: school.id, log });
      return sendJSON(res, 200, school);
    }

    // ===== PLANS =====
    if (req.method === 'GET' && pathname === '/api/plans') {
      return sendJSON(res, 200, db.plans);
    }
    if (pathname.startsWith('/api/plans/') && req.method === 'PATCH') {
      const id = pathname.split('/')[3];
      const plan = db.plans.find(p => p.id === id);
      if (!plan) return sendJSON(res, 404, { error: 'Plan not found' });
      const body = await parseBody(req);
      if (body.priceMonthly !== undefined) plan.priceMonthly = Number(body.priceMonthly);
      if (body.maxStudents !== undefined) plan.maxStudents = Number(body.maxStudents);
      if (Array.isArray(body.modules)) plan.modules = body.modules;
      const log = addAudit('ALL', 'Super Admin', 'Super Admin', 'PLAN_UPDATED', `Updated SaaS plan "${plan.name}".`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'plans', schoolId: 'ALL', log });
      return sendJSON(res, 200, plan);
    }

    // ===== STUDENTS =====
    if (req.method === 'GET' && pathname === '/api/students') {
      return sendJSON(res, 200, filterBySchool(db.students, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/students') {
      const body = await parseBody(req);
      const stu = {
        id: uid('stu'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        admissionNo: body.admissionNo || `IND-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
        name: body.name || 'Unnamed Student',
        className: body.className || '10-A',
        rollNo: Number(body.rollNo || db.students.length + 1),
        parentName: body.parentName || '',
        phone: body.phone || '',
        email: body.email || '',
        gender: body.gender || 'Other',
        status: body.status || 'active',
        attendanceRate: Number(body.attendanceRate || 100),
        busRouteId: body.busRouteId || null
      };
      db.students.unshift(stu);
      const log = addAudit(stu.schoolId, body.actor || 'Admin', 'Admin', 'STUDENT_ADDED', `Admitted student ${stu.name} (${stu.className}).`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'students', schoolId: stu.schoolId, log });
      return sendJSON(res, 201, stu);
    }
    if (pathname.startsWith('/api/students/') && req.method === 'DELETE') {
      const id = pathname.split('/')[3];
      const idx = db.students.findIndex(s => s.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'Student not found' });
      const [removed] = db.students.splice(idx, 1);
      const log = addAudit(removed.schoolId, 'Admin', 'Admin', 'STUDENT_DELETED', `Removed student ${removed.name}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'students', schoolId: removed.schoolId, log });
      return sendJSON(res, 200, { ok: true, id });
    }
    if (pathname.startsWith('/api/students/') && req.method === 'PATCH') {
      const id = pathname.split('/')[3];
      const stu = db.students.find(s => s.id === id);
      if (!stu) return sendJSON(res, 404, { error: 'Student not found' });
      const body = await parseBody(req);
      Object.assign(stu, body, { id: stu.id });
      const log = addAudit(stu.schoolId, 'Admin', 'Admin', 'STUDENT_UPDATED', `Updated student ${stu.name}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'students', schoolId: stu.schoolId, log });
      return sendJSON(res, 200, stu);
    }

    // ===== TEACHERS =====
    if (req.method === 'GET' && pathname === '/api/teachers') {
      return sendJSON(res, 200, filterBySchool(db.teachers, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/teachers') {
      const body = await parseBody(req);
      const tch = {
        id: uid('tch'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        empId: body.empId || `EMP-${Math.floor(100 + Math.random() * 900)}`,
        name: body.name || 'New Teacher',
        subject: body.subject || 'General',
        assignedClass: body.assignedClass || '10-A',
        phone: body.phone || '',
        email: body.email || '',
        salary: Number(body.salary || 45000),
        status: 'active'
      };
      db.teachers.unshift(tch);
      const log = addAudit(tch.schoolId, 'Admin', 'Admin', 'TEACHER_ADDED', `Added teacher ${tch.name} (${tch.subject}).`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'teachers', schoolId: tch.schoolId, log });
      return sendJSON(res, 201, tch);
    }
    if (pathname.startsWith('/api/teachers/') && req.method === 'DELETE') {
      const id = pathname.split('/')[3];
      const idx = db.teachers.findIndex(t => t.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'Teacher not found' });
      const [removed] = db.teachers.splice(idx, 1);
      const log = addAudit(removed.schoolId, 'Admin', 'Admin', 'TEACHER_DELETED', `Removed teacher ${removed.name}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'teachers', schoolId: removed.schoolId, log });
      return sendJSON(res, 200, { ok: true, id });
    }

    // ===== ATTENDANCE =====
    if (req.method === 'GET' && pathname === '/api/attendance') {
      return sendJSON(res, 200, filterBySchool(db.attendance, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/attendance') {
      const body = await parseBody(req);
      const records = Array.isArray(body.records) ? body.records : [body];
      const affectedSchools = new Set();
      for (const r of records) {
        const sid = r.schoolId || schoolId || 'sch-indus-delhi';
        affectedSchools.add(sid);
        const date = r.date || new Date().toISOString().slice(0, 10);
        const existing = db.attendance.find(a => a.schoolId === sid && a.studentId === r.studentId && a.date === date);
        if (existing) {
          existing.status = r.status;
          existing.markedBy = r.markedBy || 'Teacher';
        } else {
          db.attendance.unshift({
            id: uid('att'),
            schoolId: sid,
            studentId: r.studentId,
            className: r.className || '10-A',
            date,
            status: r.status || 'Present',
            markedBy: r.markedBy || 'Teacher'
          });
        }
        // Recalculate simple attendance rate
        const stuAtt = db.attendance.filter(a => a.studentId === r.studentId);
        const presentCount = stuAtt.filter(a => a.status === 'Present' || a.status === 'Late').length;
        const stu = db.students.find(s => s.id === r.studentId);
        if (stu && stuAtt.length > 0) {
          stu.attendanceRate = Math.round((presentCount / stuAtt.length) * 100);
        }
      }
      const primarySchool = [...affectedSchools][0] || 'ALL';
      const log = addAudit(primarySchool, body.markedBy || 'Staff', body.role || 'Teacher', 'ATTENDANCE_MARKED', `Marked ${records.length} attendance record(s).`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'attendance', schoolId: primarySchool, log });
      return sendJSON(res, 201, { ok: true, count: records.length });
    }

    // ===== TIMETABLE =====
    if (req.method === 'GET' && pathname === '/api/timetable') {
      return sendJSON(res, 200, filterBySchool(db.timetable, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/timetable') {
      const body = await parseBody(req);
      const slot = {
        id: uid('tt'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        className: body.className || '10-A',
        day: body.day || 'Monday',
        time: body.time || '10:00 - 10:45',
        subject: body.subject || 'Subject',
        teacher: body.teacher || 'Teacher',
        room: body.room || 'R-101'
      };
      db.timetable.push(slot);
      const log = addAudit(slot.schoolId, 'Admin', 'Admin', 'TIMETABLE_ADDED', `Added ${slot.subject} slot for ${slot.className} on ${slot.day}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'timetable', schoolId: slot.schoolId, log });
      return sendJSON(res, 201, slot);
    }
    if (pathname.startsWith('/api/timetable/') && req.method === 'DELETE') {
      const id = pathname.split('/')[3];
      const idx = db.timetable.findIndex(t => t.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'Timetable slot not found' });
      const [removed] = db.timetable.splice(idx, 1);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'timetable', schoolId: removed.schoolId });
      return sendJSON(res, 200, { ok: true });
    }

    // ===== ASSIGNMENTS =====
    if (req.method === 'GET' && pathname === '/api/assignments') {
      return sendJSON(res, 200, filterBySchool(db.assignments, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/assignments') {
      const body = await parseBody(req);
      const asg = {
        id: uid('asg'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        className: body.className || '10-A',
        subject: body.subject || 'General',
        title: body.title || 'New Assignment',
        description: body.description || '',
        dueDate: body.dueDate || '2027-01-15',
        assignedBy: body.assignedBy || 'Teacher',
        submissions: []
      };
      db.assignments.unshift(asg);
      const log = addAudit(asg.schoolId, asg.assignedBy, 'Teacher', 'ASSIGNMENT_CREATED', `Created assignment "${asg.title}" for ${asg.className}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'assignments', schoolId: asg.schoolId, log });
      return sendJSON(res, 201, asg);
    }
    if (pathname.match(/^\/api\/assignments\/[^/]+\/submit$/) && req.method === 'POST') {
      const id = pathname.split('/')[3];
      const asg = db.assignments.find(a => a.id === id);
      if (!asg) return sendJSON(res, 404, { error: 'Assignment not found' });
      const body = await parseBody(req);
      const studentId = body.studentId || 'stu-101';
      const existing = asg.submissions.find(s => s.studentId === studentId);
      if (existing) {
        existing.note = body.note || existing.note;
        existing.submittedAt = new Date().toISOString();
      } else {
        asg.submissions.push({
          studentId,
          submittedAt: new Date().toISOString(),
          status: 'Submitted',
          note: body.note || 'Submitted online via Normal User Portal'
        });
      }
      const stu = db.students.find(s => s.id === studentId);
      const log = addAudit(asg.schoolId, stu ? stu.name : 'Student', 'Student', 'ASSIGNMENT_SUBMITTED', `${stu ? stu.name : studentId} submitted "${asg.title}".`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'assignments', schoolId: asg.schoolId, log });
      return sendJSON(res, 200, asg);
    }

    // ===== EXAMS =====
    if (req.method === 'GET' && pathname === '/api/exams') {
      return sendJSON(res, 200, filterBySchool(db.exams, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/exams') {
      const body = await parseBody(req);
      const marks = Number(body.marks || 0);
      const maxMarks = Number(body.maxMarks || 100);
      const exm = {
        id: uid('exm'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        studentId: body.studentId,
        examName: body.examName || 'Final Exam 2027',
        subject: body.subject || 'Subject',
        maxMarks,
        marks,
        grade: calcGrade(marks, maxMarks)
      };
      db.exams.unshift(exm);
      const log = addAudit(exm.schoolId, body.actor || 'Admin', 'Admin', 'EXAM_MARK_ADDED', `Published ${exm.subject} marks (${exm.marks}/${exm.maxMarks}) for ${exm.examName}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'exams', schoolId: exm.schoolId, log });
      return sendJSON(res, 201, exm);
    }

    // ===== FEES =====
    if (req.method === 'GET' && pathname === '/api/fees') {
      return sendJSON(res, 200, filterBySchool(db.fees, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/fees') {
      const body = await parseBody(req);
      const fee = {
        id: uid('fee'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        studentId: body.studentId,
        title: body.title || 'Tuition Fee',
        amount: Number(body.amount || 0),
        dueDate: body.dueDate || '2027-01-31',
        status: 'Pending',
        paidAt: null,
        paymentMethod: null
      };
      db.fees.unshift(fee);
      const stu = db.students.find(s => s.id === fee.studentId);
      const log = addAudit(fee.schoolId, 'Admin', 'Admin', 'FEE_CREATED', `Created fee invoice "${fee.title}" (₹${fee.amount}) for ${stu ? stu.name : fee.studentId}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'fees', schoolId: fee.schoolId, log });
      return sendJSON(res, 201, fee);
    }
    if (pathname.match(/^\/api\/fees\/[^/]+\/pay$/) && req.method === 'POST') {
      const id = pathname.split('/')[3];
      const fee = db.fees.find(f => f.id === id);
      if (!fee) return sendJSON(res, 404, { error: 'Fee invoice not found' });
      const body = await parseBody(req);
      fee.status = 'Paid';
      fee.paidAt = new Date().toISOString();
      fee.paymentMethod = body.paymentMethod || 'UPI';
      const stu = db.students.find(s => s.id === fee.studentId);
      const log = addAudit(fee.schoolId, body.actor || (stu ? stu.name : 'Parent'), body.role || 'Parent', 'FEE_PAID', `Paid ₹${fee.amount} for "${fee.title}" via ${fee.paymentMethod}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'fees', schoolId: fee.schoolId, log });
      return sendJSON(res, 200, fee);
    }

    // ===== LEAVES =====
    if (req.method === 'GET' && pathname === '/api/leaves') {
      return sendJSON(res, 200, filterBySchool(db.leaves, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/leaves') {
      const body = await parseBody(req);
      const leave = {
        id: uid('lv'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        applicantId: body.applicantId || 'stu-101',
        applicantName: body.applicantName || 'User',
        applicantRole: body.applicantRole || 'Student',
        fromDate: body.fromDate,
        toDate: body.toDate,
        reason: body.reason || '',
        status: 'Pending',
        reviewedBy: null,
        createdAt: new Date().toISOString()
      };
      db.leaves.unshift(leave);
      const log = addAudit(leave.schoolId, leave.applicantName, leave.applicantRole, 'LEAVE_SUBMITTED', `${leave.applicantName} requested leave (${leave.fromDate} to ${leave.toDate}).`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'leaves', schoolId: leave.schoolId, log });
      return sendJSON(res, 201, leave);
    }
    if (pathname.startsWith('/api/leaves/') && req.method === 'PATCH') {
      const id = pathname.split('/')[3];
      const leave = db.leaves.find(l => l.id === id);
      if (!leave) return sendJSON(res, 404, { error: 'Leave request not found' });
      const body = await parseBody(req);
      leave.status = body.status || leave.status;
      leave.reviewedBy = body.reviewedBy || 'School Admin';
      const log = addAudit(leave.schoolId, leave.reviewedBy, 'Admin', 'LEAVE_REVIEWED', `${leave.status} leave request for ${leave.applicantName}.`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'leaves', schoolId: leave.schoolId, log });
      return sendJSON(res, 200, leave);
    }

    // ===== NOTICES =====
    if (req.method === 'GET' && pathname === '/api/notices') {
      return sendJSON(res, 200, filterBySchool(db.notices, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/notices') {
      const body = await parseBody(req);
      const notice = {
        id: uid('ntc'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        title: body.title || 'Announcement',
        body: body.body || '',
        audience: body.audience || 'All',
        priority: body.priority || 'normal',
        author: body.author || 'School Admin',
        createdAt: new Date().toISOString()
      };
      db.notices.unshift(notice);
      const log = addAudit(notice.schoolId, notice.author, body.role || 'Admin', 'NOTICE_POSTED', `Published notice: "${notice.title}".`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'notices', schoolId: notice.schoolId, log });
      return sendJSON(res, 201, notice);
    }
    if (pathname.startsWith('/api/notices/') && req.method === 'DELETE') {
      const id = pathname.split('/')[3];
      const idx = db.notices.findIndex(n => n.id === id);
      if (idx === -1) return sendJSON(res, 404, { error: 'Notice not found' });
      const [removed] = db.notices.splice(idx, 1);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'notices', schoolId: removed.schoolId });
      return sendJSON(res, 200, { ok: true });
    }

    // ===== LIBRARY =====
    if (req.method === 'GET' && pathname === '/api/library') {
      return sendJSON(res, 200, filterBySchool(db.library, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/library') {
      const body = await parseBody(req);
      const book = {
        id: uid('lib'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        title: body.title || 'New Book',
        author: body.author || 'Unknown',
        isbn: body.isbn || '',
        totalCopies: Number(body.totalCopies || 10),
        availableCopies: Number(body.availableCopies || body.totalCopies || 10),
        issuedTo: []
      };
      db.library.unshift(book);
      const log = addAudit(book.schoolId, 'Admin', 'Admin', 'BOOK_ADDED', `Added library book "${book.title}".`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'library', schoolId: book.schoolId, log });
      return sendJSON(res, 201, book);
    }

    // ===== TRANSPORT =====
    if (req.method === 'GET' && pathname === '/api/transport') {
      return sendJSON(res, 200, filterBySchool(db.transport, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/transport') {
      const body = await parseBody(req);
      const route = {
        id: uid('bus'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        routeName: body.routeName || 'New Bus Route',
        vehicleNo: body.vehicleNo || 'DL-01-XX-0000',
        driverName: body.driverName || 'Driver',
        driverPhone: body.driverPhone || '',
        stops: body.stops || '',
        morningTime: body.morningTime || '07:15 AM',
        status: body.status || 'On Time'
      };
      db.transport.push(route);
      const log = addAudit(route.schoolId, 'Admin', 'Admin', 'ROUTE_ADDED', `Added transport route "${route.routeName}".`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'transport', schoolId: route.schoolId, log });
      return sendJSON(res, 201, route);
    }

    // ===== MESSAGES =====
    if (req.method === 'GET' && pathname === '/api/messages') {
      return sendJSON(res, 200, filterBySchool(db.messages, schoolId));
    }
    if (req.method === 'POST' && pathname === '/api/messages') {
      const body = await parseBody(req);
      const msg = {
        id: uid('msg'),
        schoolId: body.schoolId || schoolId || 'sch-indus-delhi',
        senderName: body.senderName || 'User',
        senderRole: body.senderRole || 'Parent',
        recipient: body.recipient || 'School Admin',
        subject: body.subject || 'Inquiry',
        body: body.body || '',
        createdAt: new Date().toISOString()
      };
      db.messages.unshift(msg);
      const log = addAudit(msg.schoolId, msg.senderName, msg.senderRole, 'MESSAGE_SENT', `Message to ${msg.recipient}: "${msg.subject}".`);
      saveDB();
      broadcast('DATA_UPDATED', { resource: 'messages', schoolId: msg.schoolId, log });
      return sendJSON(res, 201, msg);
    }

    // ===== AUDIT LOGS =====
    if (req.method === 'GET' && pathname === '/api/audit-logs') {
      return sendJSON(res, 200, filterBySchool(db.auditLogs, schoolId));
    }

    // ===== METRICS =====
    if (req.method === 'GET' && pathname === '/api/metrics') {
      return sendJSON(res, 200, computeSaasMetrics());
    }

    return sendJSON(res, 404, { error: `Route not found: ${req.method} ${pathname}` });
  } catch (err) {
    console.error('API Error:', err);
    return sendJSON(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, () => {
  console.log(`Indus ERP SaaS Backend running at http://localhost:${PORT}`);
  console.log(`Real-time SSE endpoint: http://localhost:${PORT}/api/events`);
});
