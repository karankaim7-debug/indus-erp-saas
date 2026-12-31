# Indus ERP — Multi-Tenant School ERP SaaS Suite

Indus ERP ek full-stack, zero-dependency, real-time **Multi-School SaaS ERP** software hai jo 3 alag-alag portals aur ek shared real-time backend ke saath bana hai:

| Folder | Application | URL / Port |
| --- | --- | --- |
| `backend/` | Shared Multi-Tenant SaaS API + Real-Time SSE Sync + Persistent JSON DB | `http://localhost:4000` |
| `normal-user/` | **Normal User Portal** (Student / Parent / Teacher) | `http://localhost:3001` |
| `admin/` | **School Admin Panel** (Principal / Management) | `http://localhost:3002` |
| `super-admin/` | **Super Admin SaaS Panel** (Multi-School Owner) | `http://localhost:3003` |

## Run Kaise Karein (Windows)

Sabse aasan tarika: root folder mein `start-all.bat` par double-click karein!

Ya alag-alag terminals mein:
```powershell
node backend/server.js
node normal-user/server.js
node admin/server.js
node super-admin/server.js
```

## Real-Time Cross-Portal Sync Features

1. **Super Admin → Admin & Normal User**: Naya school connect karein, plan badlein, school suspend/activate karein, modules toggle karein, ya Global Broadcast bhejein — sabhi open portals turant update ho jaate hain.
2. **Normal User → Admin**: Fee payment (`Pay Now`), Leave Request, Assignment Submission, ya Parent Message bhejte hi Admin Panel mein live update dikhta hai.
3. **Admin → Normal User**: Student add karein, Attendance mark karein, Timetable ya Exam marks publish karein, Fee invoice banayein, Leave Approve/Reject karein, ya Notice broadcast karein — Normal User Portal turant sync ho jaata hai.
