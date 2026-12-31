@echo off
echo Starting Indus ERP Multi-Tenant SaaS Suite...
start "Indus ERP Backend (4000)" cmd /k "cd /d %~dp0backend && node server.js"
timeout /t 1 /nobreak >nul
start "Indus ERP Normal User (3001)" cmd /k "cd /d %~dp0normal-user && node server.js"
start "Indus ERP School Admin (3002)" cmd /k "cd /d %~dp0admin && node server.js"
start "Indus ERP Super Admin (3003)" cmd /k "cd /d %~dp0super-admin && node server.js"
echo All 4 services launched!
echo Normal User Portal : http://localhost:3001
echo School Admin Panel : http://localhost:3002
echo Super Admin Panel  : http://localhost:3003
echo Backend API + SSE  : http://localhost:4000
pause
