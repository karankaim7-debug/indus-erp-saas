const crypto = require('crypto');

function hashPassword(password) {
  const salt = 'indus-erp-salt-2026';
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function createDefaultUsers() {
  return [
    {
      id: 'usr-super',
      name: 'Indus SaaS Owner',
      email: 'superadmin@induserp.in',
      passwordHash: hashPassword('super123'),
      role: 'Super Admin',
      schoolId: 'ALL',
      linkedId: null
    },
    {
      id: 'usr-admin-delhi',
      name: 'Dr. Arvind Mehta',
      email: 'admin@indusdelhi.edu.in',
      passwordHash: hashPassword('admin123'),
      role: 'Admin',
      schoolId: 'sch-indus-delhi',
      linkedId: null
    },
    {
      id: 'usr-admin-jaipur',
      name: 'Mrs. Kavita Rathore',
      email: 'office@greenvalleyjpr.edu.in',
      passwordHash: hashPassword('admin123'),
      role: 'Admin',
      schoolId: 'sch-green-jaipur',
      linkedId: null
    },
    {
      id: 'usr-student-1',
      name: 'Aarav Sharma',
      email: 'student@indusdelhi.edu.in',
      passwordHash: hashPassword('student123'),
      role: 'Student',
      schoolId: 'sch-indus-delhi',
      linkedId: 'stu-101'
    },
    {
      id: 'usr-parent-1',
      name: 'Vikram Sharma',
      email: 'parent@indusdelhi.edu.in',
      passwordHash: hashPassword('parent123'),
      role: 'Parent',
      schoolId: 'sch-indus-delhi',
      linkedId: 'stu-101'
    },
    {
      id: 'usr-teacher-1',
      name: 'Mrs. Neha Kapoor',
      email: 'teacher@indusdelhi.edu.in',
      passwordHash: hashPassword('teacher123'),
      role: 'Teacher',
      schoolId: 'sch-indus-delhi',
      linkedId: 'tch-1'
    }
  ];
}

// Indus ERP SaaS - Initial Multi-Tenant Seed Data

function createSeedData() {
  const now = new Date().toISOString();
  return {
    meta: {
      version: '2.0.0',
      productName: 'Indus ERP',
      updatedAt: now
    },
    users: createDefaultUsers(),
    plans: [
      {
        id: 'plan-basic',
        name: 'Basic',
        priceMonthly: 4999,
        maxStudents: 500,
        storageGB: 20,
        modules: ['attendance', 'timetable', 'notices', 'exams']
      },
      {
        id: 'plan-pro',
        name: 'Pro',
        priceMonthly: 9999,
        maxStudents: 2000,
        storageGB: 100,
        modules: ['attendance', 'timetable', 'notices', 'exams', 'fees', 'assignments', 'leave', 'library']
      },
      {
        id: 'plan-enterprise',
        name: 'Enterprise',
        priceMonthly: 18999,
        maxStudents: 10000,
        storageGB: 500,
        modules: ['attendance', 'timetable', 'notices', 'exams', 'fees', 'assignments', 'leave', 'library', 'transport', 'messages']
      }
    ],
    schools: [
      {
        id: 'sch-indus-delhi',
        code: 'INDUS-DEL-01',
        name: 'Indus Public School, Delhi',
        city: 'New Delhi',
        domain: 'delhi.induserp.in',
        principal: 'Dr. Arvind Mehta',
        email: 'admin@indusdelhi.edu.in',
        phone: '+91 98100 11223',
        planId: 'plan-enterprise',
        status: 'active',
        session: '2026-27',
        modules: {
          attendance: true,
          timetable: true,
          notices: true,
          exams: true,
          fees: true,
          assignments: true,
          leave: true,
          library: true,
          transport: true,
          messages: true
        },
        createdAt: '2025-04-01T08:00:00.000Z'
      },
      {
        id: 'sch-green-jaipur',
        code: 'GVA-JPR-02',
        name: 'Green Valley Academy, Jaipur',
        city: 'Jaipur',
        domain: 'jaipur.induserp.in',
        principal: 'Mrs. Kavita Rathore',
        email: 'office@greenvalleyjpr.edu.in',
        phone: '+91 98290 44556',
        planId: 'plan-pro',
        status: 'active',
        session: '2026-27',
        modules: {
          attendance: true,
          timetable: true,
          notices: true,
          exams: true,
          fees: true,
          assignments: true,
          leave: true,
          library: true,
          transport: false,
          messages: true
        },
        createdAt: '2025-07-15T09:30:00.000Z'
      },
      {
        id: 'sch-sunrise-pune',
        code: 'SRS-PUN-03',
        name: 'Sunrise International School, Pune',
        city: 'Pune',
        domain: 'pune.induserp.in',
        principal: 'Mr. Rajesh Kulkarni',
        email: 'principal@sunrisepune.edu.in',
        phone: '+91 97650 77889',
        planId: 'plan-basic',
        status: 'active',
        session: '2026-27',
        modules: {
          attendance: true,
          timetable: true,
          notices: true,
          exams: true,
          fees: true,
          assignments: true,
          leave: true,
          library: false,
          transport: false,
          messages: false
        },
        createdAt: '2026-01-10T10:00:00.000Z'
      }
    ],
    students: [
      {
        id: 'stu-101',
        schoolId: 'sch-indus-delhi',
        admissionNo: 'IND-2026-101',
        name: 'Aarav Sharma',
        className: '10-A',
        rollNo: 1,
        parentName: 'Vikram Sharma',
        phone: '+91 98111 22334',
        email: 'aarav.sharma@indusdelhi.edu.in',
        gender: 'Male',
        status: 'active',
        attendanceRate: 94,
        busRouteId: 'bus-1'
      },
      {
        id: 'stu-102',
        schoolId: 'sch-indus-delhi',
        admissionNo: 'IND-2026-102',
        name: 'Ananya Verma',
        className: '10-A',
        rollNo: 2,
        parentName: 'Sunita Verma',
        phone: '+91 98111 33445',
        email: 'ananya.verma@indusdelhi.edu.in',
        gender: 'Female',
        status: 'active',
        attendanceRate: 97,
        busRouteId: 'bus-1'
      },
      {
        id: 'stu-103',
        schoolId: 'sch-indus-delhi',
        admissionNo: 'IND-2026-103',
        name: 'Rohan Patel',
        className: '10-A',
        rollNo: 3,
        parentName: 'Manoj Patel',
        phone: '+91 98111 44556',
        email: 'rohan.patel@indusdelhi.edu.in',
        gender: 'Male',
        status: 'active',
        attendanceRate: 88,
        busRouteId: 'bus-2'
      },
      {
        id: 'stu-104',
        schoolId: 'sch-indus-delhi',
        admissionNo: 'IND-2026-104',
        name: 'Priya Singh',
        className: '9-B',
        rollNo: 1,
        parentName: 'Ramesh Singh',
        phone: '+91 98111 55667',
        email: 'priya.singh@indusdelhi.edu.in',
        gender: 'Female',
        status: 'active',
        attendanceRate: 92,
        busRouteId: 'bus-2'
      },
      {
        id: 'stu-201',
        schoolId: 'sch-green-jaipur',
        admissionNo: 'GVA-2026-201',
        name: 'Diya Joshi',
        className: '8-A',
        rollNo: 1,
        parentName: 'Pankaj Joshi',
        phone: '+91 98291 11223',
        email: 'diya.joshi@greenvalleyjpr.edu.in',
        gender: 'Female',
        status: 'active',
        attendanceRate: 95,
        busRouteId: null
      },
      {
        id: 'stu-301',
        schoolId: 'sch-sunrise-pune',
        admissionNo: 'SRS-2026-301',
        name: 'Kabir Deshmukh',
        className: '10-A',
        rollNo: 1,
        parentName: 'Nitin Deshmukh',
        phone: '+91 97651 99887',
        email: 'kabir.d@sunrisepune.edu.in',
        gender: 'Male',
        status: 'active',
        attendanceRate: 91,
        busRouteId: null
      }
    ],
    teachers: [
      {
        id: 'tch-1',
        schoolId: 'sch-indus-delhi',
        empId: 'EMP-DEL-01',
        name: 'Mrs. Neha Kapoor',
        subject: 'Mathematics',
        assignedClass: '10-A',
        phone: '+91 98710 10001',
        email: 'neha.kapoor@indusdelhi.edu.in',
        salary: 62000,
        status: 'active'
      },
      {
        id: 'tch-2',
        schoolId: 'sch-indus-delhi',
        empId: 'EMP-DEL-02',
        name: 'Mr. Suresh Nair',
        subject: 'Physics',
        assignedClass: '10-A',
        phone: '+91 98710 10002',
        email: 'suresh.nair@indusdelhi.edu.in',
        salary: 58000,
        status: 'active'
      },
      {
        id: 'tch-3',
        schoolId: 'sch-indus-delhi',
        empId: 'EMP-DEL-03',
        name: 'Ms. Pooja Sharma',
        subject: 'English Literature',
        assignedClass: '9-B',
        phone: '+91 98710 10003',
        email: 'pooja.sharma@indusdelhi.edu.in',
        salary: 54000,
        status: 'active'
      },
      {
        id: 'tch-4',
        schoolId: 'sch-green-jaipur',
        empId: 'EMP-JPR-01',
        name: 'Mr. Amit Saxena',
        subject: 'Science',
        assignedClass: '8-A',
        phone: '+91 98290 20001',
        email: 'amit.saxena@greenvalleyjpr.edu.in',
        salary: 48000,
        status: 'active'
      },
      {
        id: 'tch-5',
        schoolId: 'sch-sunrise-pune',
        empId: 'EMP-PUN-01',
        name: 'Mrs. Meera Joshi',
        subject: 'Computer Science',
        assignedClass: '10-A',
        phone: '+91 97650 30001',
        email: 'meera.joshi@sunrisepune.edu.in',
        salary: 51000,
        status: 'active'
      }
    ],
    attendance: [
      { id: 'att-1', schoolId: 'sch-indus-delhi', studentId: 'stu-101', className: '10-A', date: '2026-12-28', status: 'Present', markedBy: 'Mrs. Neha Kapoor' },
      { id: 'att-2', schoolId: 'sch-indus-delhi', studentId: 'stu-101', className: '10-A', date: '2026-12-29', status: 'Present', markedBy: 'Mrs. Neha Kapoor' },
      { id: 'att-3', schoolId: 'sch-indus-delhi', studentId: 'stu-101', className: '10-A', date: '2026-12-30', status: 'Late', markedBy: 'Mrs. Neha Kapoor' },
      { id: 'att-4', schoolId: 'sch-indus-delhi', studentId: 'stu-102', className: '10-A', date: '2026-12-30', status: 'Present', markedBy: 'Mrs. Neha Kapoor' },
      { id: 'att-5', schoolId: 'sch-indus-delhi', studentId: 'stu-103', className: '10-A', date: '2026-12-30', status: 'Absent', markedBy: 'Mrs. Neha Kapoor' },
      { id: 'att-6', schoolId: 'sch-indus-delhi', studentId: 'stu-104', className: '9-B', date: '2026-12-30', status: 'Present', markedBy: 'Ms. Pooja Sharma' },
      { id: 'att-7', schoolId: 'sch-green-jaipur', studentId: 'stu-201', className: '8-A', date: '2026-12-30', status: 'Present', markedBy: 'Mr. Amit Saxena' },
      { id: 'att-8', schoolId: 'sch-sunrise-pune', studentId: 'stu-301', className: '10-A', date: '2026-12-30', status: 'Present', markedBy: 'Mrs. Meera Joshi' }
    ],
    timetable: [
      { id: 'tt-1', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Monday', time: '08:30 - 09:15', subject: 'Mathematics', teacher: 'Mrs. Neha Kapoor', room: 'R-201' },
      { id: 'tt-2', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Monday', time: '09:20 - 10:05', subject: 'Physics', teacher: 'Mr. Suresh Nair', room: 'Lab-1' },
      { id: 'tt-3', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Monday', time: '10:25 - 11:10', subject: 'English Literature', teacher: 'Ms. Pooja Sharma', room: 'R-201' },
      { id: 'tt-4', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Tuesday', time: '08:30 - 09:15', subject: 'Physics', teacher: 'Mr. Suresh Nair', room: 'Lab-1' },
      { id: 'tt-5', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Tuesday', time: '09:20 - 10:05', subject: 'Mathematics', teacher: 'Mrs. Neha Kapoor', room: 'R-201' },
      { id: 'tt-6', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Wednesday', time: '08:30 - 09:15', subject: 'Computer Science', teacher: 'Mr. Suresh Nair', room: 'Comp-Lab' },
      { id: 'tt-7', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Thursday', time: '08:30 - 09:15', subject: 'Mathematics', teacher: 'Mrs. Neha Kapoor', room: 'R-201' },
      { id: 'tt-8', schoolId: 'sch-indus-delhi', className: '10-A', day: 'Friday', time: '09:20 - 10:05', subject: 'English Literature', teacher: 'Ms. Pooja Sharma', room: 'R-201' },
      { id: 'tt-9', schoolId: 'sch-green-jaipur', className: '8-A', day: 'Monday', time: '09:00 - 09:45', subject: 'Science', teacher: 'Mr. Amit Saxena', room: 'R-102' },
      { id: 'tt-10', schoolId: 'sch-sunrise-pune', className: '10-A', day: 'Monday', time: '08:45 - 09:30', subject: 'Computer Science', teacher: 'Mrs. Meera Joshi', room: 'IT-1' }
    ],
    assignments: [
      {
        id: 'asg-1',
        schoolId: 'sch-indus-delhi',
        className: '10-A',
        subject: 'Mathematics',
        title: 'Quadratic Equations Worksheet #4',
        description: 'Solve questions 1 to 15 from Exercise 4.3 with complete steps.',
        dueDate: '2027-01-05',
        assignedBy: 'Mrs. Neha Kapoor',
        submissions: [
          { studentId: 'stu-102', submittedAt: '2026-12-30T11:20:00.000Z', status: 'Submitted', note: 'Completed all 15 questions.' }
        ]
      },
      {
        id: 'asg-2',
        schoolId: 'sch-indus-delhi',
        className: '10-A',
        subject: 'Physics',
        title: 'Electricity & Ohm\'s Law Lab Report',
        description: 'Upload observations and circuit diagram from today\'s lab session.',
        dueDate: '2027-01-08',
        assignedBy: 'Mr. Suresh Nair',
        submissions: []
      },
      {
        id: 'asg-3',
        schoolId: 'sch-green-jaipur',
        className: '8-A',
        subject: 'Science',
        title: 'Cell Structure Diagram',
        description: 'Draw and label plant & animal cells neatly.',
        dueDate: '2027-01-06',
        assignedBy: 'Mr. Amit Saxena',
        submissions: []
      }
    ],
    exams: [
      { id: 'exm-1', schoolId: 'sch-indus-delhi', studentId: 'stu-101', examName: 'Mid-Term 2026', subject: 'Mathematics', maxMarks: 100, marks: 91, grade: 'A+' },
      { id: 'exm-2', schoolId: 'sch-indus-delhi', studentId: 'stu-101', examName: 'Mid-Term 2026', subject: 'Physics', maxMarks: 100, marks: 86, grade: 'A' },
      { id: 'exm-3', schoolId: 'sch-indus-delhi', studentId: 'stu-101', examName: 'Mid-Term 2026', subject: 'English', maxMarks: 100, marks: 88, grade: 'A' },
      { id: 'exm-4', schoolId: 'sch-indus-delhi', studentId: 'stu-101', examName: 'Mid-Term 2026', subject: 'Computer Science', maxMarks: 100, marks: 95, grade: 'A+' },
      { id: 'exm-5', schoolId: 'sch-indus-delhi', studentId: 'stu-102', examName: 'Mid-Term 2026', subject: 'Mathematics', maxMarks: 100, marks: 96, grade: 'A+' },
      { id: 'exm-6', schoolId: 'sch-green-jaipur', studentId: 'stu-201', examName: 'Mid-Term 2026', subject: 'Science', maxMarks: 100, marks: 89, grade: 'A' },
      { id: 'exm-7', schoolId: 'sch-sunrise-pune', studentId: 'stu-301', examName: 'Mid-Term 2026', subject: 'Computer Science', maxMarks: 100, marks: 93, grade: 'A+' }
    ],
    fees: [
      {
        id: 'fee-1',
        schoolId: 'sch-indus-delhi',
        studentId: 'stu-101',
        title: 'Q4 Tuition Fee (Jan-Mar 2027)',
        amount: 14500,
        dueDate: '2027-01-15',
        status: 'Pending',
        paidAt: null,
        paymentMethod: null
      },
      {
        id: 'fee-2',
        schoolId: 'sch-indus-delhi',
        studentId: 'stu-101',
        title: 'Transport & Lab Fee (Q4)',
        amount: 3500,
        dueDate: '2027-01-15',
        status: 'Pending',
        paidAt: null,
        paymentMethod: null
      },
      {
        id: 'fee-3',
        schoolId: 'sch-indus-delhi',
        studentId: 'stu-101',
        title: 'Q3 Tuition Fee (Oct-Dec 2026)',
        amount: 14500,
        dueDate: '2026-10-15',
        status: 'Paid',
        paidAt: '2026-10-10T10:15:00.000Z',
        paymentMethod: 'UPI'
      },
      {
        id: 'fee-4',
        schoolId: 'sch-indus-delhi',
        studentId: 'stu-102',
        title: 'Q4 Tuition Fee (Jan-Mar 2027)',
        amount: 14500,
        dueDate: '2027-01-15',
        status: 'Paid',
        paidAt: '2026-12-20T14:22:00.000Z',
        paymentMethod: 'Card'
      },
      {
        id: 'fee-5',
        schoolId: 'sch-indus-delhi',
        studentId: 'stu-103',
        title: 'Q4 Tuition Fee (Jan-Mar 2027)',
        amount: 14500,
        dueDate: '2027-01-15',
        status: 'Pending',
        paidAt: null,
        paymentMethod: null
      },
      {
        id: 'fee-6',
        schoolId: 'sch-green-jaipur',
        studentId: 'stu-201',
        title: 'Q4 Tuition Fee',
        amount: 11200,
        dueDate: '2027-01-20',
        status: 'Pending',
        paidAt: null,
        paymentMethod: null
      }
    ],
    leaves: [
      {
        id: 'lv-1',
        schoolId: 'sch-indus-delhi',
        applicantId: 'stu-101',
        applicantName: 'Aarav Sharma',
        applicantRole: 'Student',
        fromDate: '2027-01-03',
        toDate: '2027-01-04',
        reason: 'Family function out of station',
        status: 'Pending',
        reviewedBy: null,
        createdAt: '2026-12-30T09:10:00.000Z'
      },
      {
        id: 'lv-2',
        schoolId: 'sch-indus-delhi',
        applicantId: 'tch-2',
        applicantName: 'Mr. Suresh Nair',
        applicantRole: 'Teacher',
        fromDate: '2027-01-06',
        toDate: '2027-01-06',
        reason: 'Medical checkup',
        status: 'Approved',
        reviewedBy: 'Dr. Arvind Mehta',
        createdAt: '2026-12-28T13:00:00.000Z'
      }
    ],
    notices: [
      {
        id: 'ntc-1',
        schoolId: 'ALL',
        title: 'Indus ERP v1.0 Real-Time Cloud Sync Active',
        body: 'All connected schools are now operating on real-time SaaS synchronization across Super Admin, Admin, and Normal User portals.',
        audience: 'All',
        priority: 'info',
        author: 'Indus ERP Super Admin',
        createdAt: '2026-12-30T08:00:00.000Z'
      },
      {
        id: 'ntc-2',
        schoolId: 'sch-indus-delhi',
        title: 'Winter Vacation Homework & PTM Schedule',
        body: 'Parent-Teacher Meeting for Classes 9 & 10 will be held on 12 January 2027 from 9:00 AM to 1:00 PM in the main auditorium.',
        audience: 'Students & Parents',
        priority: 'important',
        author: 'Dr. Arvind Mehta (Principal)',
        createdAt: '2026-12-29T10:30:00.000Z'
      },
      {
        id: 'ntc-3',
        schoolId: 'sch-indus-delhi',
        title: 'Annual Sports Meet Registrations Open',
        body: 'Students interested in track and field events may submit their names to the class teacher before 10 January 2027.',
        audience: 'Students',
        priority: 'normal',
        author: 'Sports Department',
        createdAt: '2026-12-27T11:45:00.000Z'
      },
      {
        id: 'ntc-4',
        schoolId: 'sch-green-jaipur',
        title: 'Science Exhibition Dates Announced',
        body: 'Green Valley Academy Science Exhibition is scheduled for 22 January 2027.',
        audience: 'All',
        priority: 'important',
        author: 'Mrs. Kavita Rathore',
        createdAt: '2026-12-28T12:00:00.000Z'
      }
    ],
    library: [
      { id: 'lib-1', schoolId: 'sch-indus-delhi', title: 'NCERT Mathematics Class 10', author: 'NCERT', isbn: '978-81-7450-634-4', totalCopies: 25, availableCopies: 18, issuedTo: ['stu-101'] },
      { id: 'lib-2', schoolId: 'sch-indus-delhi', title: 'Concepts of Physics Vol. 1', author: 'H.C. Verma', isbn: '978-81-7709-187-8', totalCopies: 15, availableCopies: 9, issuedTo: ['stu-102'] },
      { id: 'lib-3', schoolId: 'sch-indus-delhi', title: 'Wings of Fire', author: 'A.P.J. Abdul Kalam', isbn: '978-81-7371-146-6', totalCopies: 12, availableCopies: 10, issuedTo: [] },
      { id: 'lib-4', schoolId: 'sch-green-jaipur', title: 'Science Explorer Grade 8', author: 'R.K. Gupta', isbn: '978-93-5260-112-2', totalCopies: 20, availableCopies: 16, issuedTo: ['stu-201'] }
    ],
    transport: [
      { id: 'bus-1', schoolId: 'sch-indus-delhi', routeName: 'Route A - South Delhi Express', vehicleNo: 'DL-01-PC-4421', driverName: 'Mahesh Yadav', driverPhone: '+91 98180 55112', stops: 'Saket -> Hauz Khas -> Green Park -> School', morningTime: '07:15 AM', status: 'On Time' },
      { id: 'bus-2', schoolId: 'sch-indus-delhi', routeName: 'Route B - Rohini Connector', vehicleNo: 'DL-01-PC-8832', driverName: 'Raju Kumar', driverPhone: '+91 98180 66223', stops: 'Rohini Sec-7 -> Pitampura -> Punjabi Bagh -> School', morningTime: '07:05 AM', status: 'Running' }
    ],
    messages: [
      {
        id: 'msg-1',
        schoolId: 'sch-indus-delhi',
        senderName: 'Vikram Sharma (Parent)',
        senderRole: 'Parent',
        recipient: 'School Admin',
        subject: 'Bus Pickup Timing Inquiry',
        body: 'Could you please confirm if Route A morning pickup will shift during winter fog days?',
        createdAt: '2026-12-30T08:40:00.000Z'
      }
    ],
    auditLogs: [
      { id: 'log-1', schoolId: 'ALL', actor: 'System', role: 'Super Admin', action: 'SEED_INIT', details: 'Initialized Indus ERP Multi-Tenant SaaS database with 3 schools.', createdAt: now }
    ]
  };
}

module.exports = { createSeedData, createDefaultUsers, hashPassword };
