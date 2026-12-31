const API_BASE = window.INDUS_API_BASE || 'http://localhost:4000';
const ALL_MODULES = ['attendance', 'timetable', 'notices', 'exams', 'fees', 'assignments', 'leave', 'library', 'transport', 'messages'];

const state = {
  tab: 'overview',
  token: localStorage.getItem('indus_super_token') || '',
  user: null,
  data: null
};

const els = {
  authOverlay: document.getElementById('authOverlay'),
  appShell: document.getElementById('appShell'),
  authError: document.getElementById('authError'),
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
      'X-Role': 'Super Admin',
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
    if (res.user.role !== 'Super Admin') throw new Error('Super Admin access required.');
    state.token = res.token; state.user = res.user;
    localStorage.setItem('indus_super_token', state.token);
    enterApp();
  } catch (err) { showAuthError(err.message); }
}
async function handleLogout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch (_) {}
  state.token = ''; state.user = null; localStorage.removeItem('indus_super_token');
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
    if (res.user.role !== 'Super Admin') throw new Error('Role mismatch');
    state.user = res.user; enterApp();
  } catch (_) { state.token = ''; localStorage.removeItem('indus_super_token'); }
}

async function loadData(silent = false) {
  try {
    state.data = await api('/api/bootstrap?schoolId=ALL');
    const m = state.data.metrics;
    els.pageSubtitle.textContent = `${m.totalSchools} connected schools • ${m.connectedClients} live portal client(s) synced`;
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
      if (msg.type === 'DATA_UPDATED' || msg.type === 'CLIENTS_CHANGED' || msg.type === 'DB_RESET') {
        loadData(true);
        if (msg.payload?.log?.details) toast(`Audit Event: ${msg.payload.log.details}`);
      }
    } catch (_) {}
  };
}

const TITLES = {
  overview: 'SaaS Overview',
  schools: 'Multi-School Tenant Management',
  modules: 'Feature Flags & Module Controls',
  plans: 'Subscription Plans & Billing',
  broadcasts: 'Global SaaS Broadcasts',
  audit: 'Live Audit Logs & Sync Monitor'
};

function render() {
  if (!state.data) return;
  els.pageTitle.textContent = TITLES[state.tab] || 'SaaS Overview';
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  const map = {
    overview: renderOverview,
    schools: renderSchools,
    modules: renderModules,
    plans: renderPlans,
    broadcasts: renderBroadcasts,
    audit: renderAudit
  };
  (map[state.tab] || renderOverview)();
}

function renderOverview() {
  const { metrics, schools, plans, auditLogs } = state.data;
  els.contentArea.innerHTML = `
    <div class="stats-grid">
      <div class="card"><div class="stat-label">Connected Schools</div><div class="stat-value">${metrics.totalSchools}</div><div class="stat-sub">${metrics.activeSchools} active • ${metrics.suspendedSchools} suspended</div></div>
      <div class="card"><div class="stat-label">Monthly SaaS Revenue</div><div class="stat-value">${fmtMoney(metrics.mrr)}</div><div class="stat-sub">Active subscription MRR</div></div>
      <div class="card"><div class="stat-label">Total Students</div><div class="stat-value">${metrics.totalStudents}</div><div class="stat-sub">Across all tenants</div></div>
      <div class="card"><div class="stat-label">Platform Fee Collected</div><div class="stat-value">${fmtMoney(metrics.feeCollected)}</div><div class="stat-sub">${fmtMoney(metrics.feePending)} pending</div></div>
      <div class="card"><div class="stat-label">Live Sync Clients</div><div class="stat-value">${metrics.connectedClients}</div><div class="stat-sub">Connected browser tabs</div></div>
    </div>

    <div class="card">
      <div class="card-header"><div class="card-title">Connected School Tenants</div><button class="btn btn-primary btn-sm" onclick="switchTab('schools')">+ Connect New School</button></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>School</th><th>Code</th><th>Domain</th><th>Plan</th><th>Students</th><th>Status</th></tr></thead>
          <tbody>
            ${schools.map(s => {
              const plan = plans.find(p => p.id === s.planId);
              const count = state.data.students.filter(st => st.schoolId === s.id).length;
              return `<tr>
                <td><strong>${s.name}</strong><div class="muted">${s.city}</div></td>
                <td>${s.code}</td>
                <td>${s.domain}</td>
                <td><span class="badge badge-info">${plan ? plan.name : s.planId}</span></td>
                <td>${count}</td>
                <td><span class="badge ${s.status === 'active' ? 'badge-success' : 'badge-danger'}">${s.status}</span></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Latest Live Activity Across All Portals</div>
      ${auditLogs.slice(0, 5).map(l => `
        <div class="list-item" style="display:flex;justify-content:space-between;align-items:center;">
          <div><strong>${l.action}</strong> — ${l.details}<div class="muted">Actor: ${l.actor} (${l.role})</div></div>
          <span class="badge badge-info">${new Date(l.createdAt).toLocaleTimeString()}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderSchools() {
  const { schools, plans } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Connect / Onboard New School (SaaS Tenant)</div>
      <form onsubmit="createSchool(event)">
        <div class="form-grid">
          <div class="field"><label>School Name</label><input id="scName" required placeholder="e.g. Bharat Public School, Lucknow" /></div>
          <div class="field"><label>School Code</label><input id="scCode" required placeholder="BPS-LKO-04" /></div>
          <div class="field"><label>City</label><input id="scCity" required placeholder="Lucknow" /></div>
          <div class="field"><label>Principal Name</label><input id="scPrin" required placeholder="Dr. R.K. Verma" /></div>
          <div class="field"><label>Subdomain</label><input id="scDom" placeholder="lucknow.induserp.in" /></div>
          <div class="field"><label>Subscription Plan</label><select id="scPlan">${plans.map(p => `<option value="${p.id}">${p.name} (${fmtMoney(p.priceMonthly)}/mo)</option>`).join('')}</select></div>
        </div>
        <button class="btn btn-primary" type="submit">Create & Connect School Live</button>
      </form>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">All Registered Schools (${schools.length})</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>School</th><th>Code</th><th>Principal</th><th>Domain</th><th>Plan</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${schools.map(s => `<tr>
              <td><strong>${s.name}</strong><div class="muted">${s.city}</div></td>
              <td>${s.code}</td>
              <td>${s.principal}</td>
              <td>${s.domain}</td>
              <td>
                <select onchange="changeSchoolPlan('${s.id}', this.value)" style="padding:5px;border-radius:6px;border:1px solid #cbd5e1;">
                  ${plans.map(p => `<option value="${p.id}" ${s.planId === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}
                </select>
              </td>
              <td><span class="badge ${s.status === 'active' ? 'badge-success' : 'badge-danger'}">${s.status}</span></td>
              <td>
                ${s.status === 'active'
                  ? `<button class="btn btn-danger btn-sm" onclick="toggleSchoolStatus('${s.id}','suspended')">Suspend</button>`
                  : `<button class="btn btn-success btn-sm" onclick="toggleSchoolStatus('${s.id}','active')">Activate</button>`}
              </td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function createSchool(e) {
  e.preventDefault();
  await api('/api/schools', {
    method: 'POST',
    body: JSON.stringify({
      name: scName.value,
      code: scCode.value,
      city: scCity.value,
      principal: scPrin.value,
      domain: scDom.value,
      planId: scPlan.value
    })
  });
  toast('New school connected! Now visible in Admin & User Portals.');
  loadData(true);
}
async function toggleSchoolStatus(id, status) {
  await api(`/api/schools/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
  toast(`School status updated to ${status}.`);
  loadData(true);
}
async function changeSchoolPlan(id, planId) {
  await api(`/api/schools/${id}`, { method: 'PATCH', body: JSON.stringify({ planId }) });
  toast('School plan updated!');
  loadData(true);
}

function renderModules() {
  const { schools } = state.data;
  els.contentArea.innerHTML = schools.map(s => `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">${s.name}</div><div class="muted">${s.code} • Toggle enabled ERP modules live</div></div>
        <span class="badge ${s.status === 'active' ? 'badge-success' : 'badge-danger'}">${s.status}</span>
      </div>
      <div class="toggle-grid">
        ${ALL_MODULES.map(m => {
          const on = !!(s.modules && s.modules[m]);
          return `<button class="toggle-chip ${on ? 'on' : ''}" onclick="toggleModule('${s.id}','${m}',${!on})">${on ? '✓' : '○'} ${m.toUpperCase()}</button>`;
        }).join('')}
      </div>
    </div>
  `).join('');
}

async function toggleModule(schoolId, mod, val) {
  await api(`/api/schools/${schoolId}`, { method: 'PATCH', body: JSON.stringify({ modules: { [mod]: val } }) });
  toast(`Module ${mod.toUpperCase()} ${val ? 'enabled' : 'disabled'}.`);
  loadData(true);
}

function renderPlans() {
  const { plans, schools } = state.data;
  els.contentArea.innerHTML = `
    <div class="grid-3">
      ${plans.map(p => {
        const count = schools.filter(s => s.planId === p.id).length;
        return `
          <div class="card">
            <div class="card-header"><div class="card-title">${p.name} Plan</div><span class="badge badge-info">${count} school(s)</span></div>
            <div class="stat-value">${fmtMoney(p.priceMonthly)}<span class="muted" style="font-size:13px;"> / month</span></div>
            <div class="muted" style="margin-bottom:12px;">Up to ${p.maxStudents} students • ${p.storageGB} GB cloud storage</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${p.modules.map(m => `<span class="badge badge-success">${m}</span>`).join('')}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderBroadcasts() {
  const globals = state.data.notices.filter(n => n.schoolId === 'ALL');
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Send Global Announcement to ALL Connected Schools</div>
      <form onsubmit="sendGlobalNotice(event)">
        <div class="form-grid">
          <div class="field"><label>Title</label><input id="gTitle" required placeholder="e.g. Scheduled Cloud Maintenance" /></div>
          <div class="field"><label>Priority</label><select id="gPri"><option value="info">Info</option><option value="important">Important</option></select></div>
        </div>
        <div class="field" style="margin-bottom:12px;"><label>Message</label><textarea id="gBody" rows="3" required placeholder="This message will pop up instantly in every school's Admin and User portal..."></textarea></div>
        <button class="btn btn-primary" type="submit">Broadcast to All Schools</button>
      </form>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:12px;">Global Broadcast History</div>
      ${globals.map(n => `<div class="list-item"><strong>${n.title}</strong><p style="font-size:13px;margin-top:4px;">${n.body}</p><div class="muted" style="margin-top:4px;">${new Date(n.createdAt).toLocaleString()}</div></div>`).join('')}
    </div>
  `;
}

async function sendGlobalNotice(e) {
  e.preventDefault();
  await api('/api/notices', {
    method: 'POST',
    body: JSON.stringify({
      schoolId: 'ALL',
      title: gTitle.value,
      body: gBody.value,
      priority: gPri.value,
      audience: 'All',
      author: 'Indus ERP Super Admin',
      role: 'Super Admin'
    })
  });
  toast('Global broadcast delivered to all schools!');
  loadData(true);
}

function renderAudit() {
  const { auditLogs } = state.data;
  els.contentArea.innerHTML = `
    <div class="card">
      <div class="card-header"><div class="card-title">Real-Time Audit Logs (${auditLogs.length})</div><span class="badge badge-live"><span class="dot"></span> Streaming Live</span></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Action</th><th>Details</th><th>Actor</th><th>Role</th><th>School</th></tr></thead>
          <tbody>
            ${auditLogs.map(l => `<tr>
              <td>${new Date(l.createdAt).toLocaleTimeString()}</td>
              <td><span class="badge badge-info">${l.action}</span></td>
              <td>${l.details}</td>
              <td>${l.actor}</td>
              <td>${l.role}</td>
              <td>${l.schoolId}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function resetDemo() {
  await api('/api/reset', { method: 'POST' });
  toast('Demo database reset to default seed data!');
  loadData(true);
}

window.switchTab = (tab) => { state.tab = tab; render(); };
window.createSchool = createSchool;
window.toggleSchoolStatus = toggleSchoolStatus;
window.changeSchoolPlan = changeSchoolPlan;
window.toggleModule = toggleModule;
window.sendGlobalNotice = sendGlobalNotice;
window.resetDemo = resetDemo;

document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; render(); }));

window.fillDemo = fillDemo;
window.handleLogin = handleLogin;
window.handleLogout = handleLogout;

bootAuth();
