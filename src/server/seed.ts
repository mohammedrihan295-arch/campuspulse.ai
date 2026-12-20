import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  announcements,
  assignments,
  courses,
  departments,
  documentChunks,
  documents,
  timetable,
} from '../db/schema.ts';

let seedChecked = false;

export const BTECH_DEPARTMENTS = [
  {
    code: 'CSE-AI',
    name: 'Computer Science (AI & Data Science)',
    headName: 'Dr. Kavita Rao',
    description: 'Core computing, machine learning, neural networks, and data engineering.',
  },
  {
    code: 'CSE',
    name: 'Computer Science & Engineering',
    headName: 'Dr. Arvind Menon',
    description: 'Algorithms, operating systems, databases, and distributed systems.',
  },
  {
    code: 'CSE-AIML',
    name: 'Computer Science (AI & Machine Learning)',
    headName: 'Dr. Meera Krishnan',
    description: 'Deep learning, computer vision, natural language processing, and intelligent systems.',
  },
  {
    code: 'CSE-CYBER',
    name: 'Computer Science (Cyber Security)',
    headName: 'Dr. Siddharth Verma',
    description: 'Network security, cryptography, ethical hacking, and digital forensics.',
  },
  {
    code: 'CSE-IOT',
    name: 'Computer Science (IoT & Blockchain)',
    headName: 'Dr. Neha Deshmukh',
    description: 'Connected devices, edge computing, sensor networks, and distributed ledgers.',
  },
  {
    code: 'ISE',
    name: 'Information Science & Engineering',
    headName: 'Dr. Suresh Bhat',
    description: 'Software engineering, cloud architectures, analytics, and information systems.',
  },
  {
    code: 'IT',
    name: 'Information Technology',
    headName: 'Dr. Anjali Joshi',
    description: 'Web technologies, enterprise software, cloud infrastructure, and networking.',
  },
  {
    code: 'ECE',
    name: 'Electronics & Communication Engineering',
    headName: 'Dr. Priya Nair',
    description: 'Digital electronics, embedded systems, signal processing, and VLSI.',
  },
  {
    code: 'EEE',
    name: 'Electrical & Electronics Engineering',
    headName: 'Dr. Mahesh Gowda',
    description: 'Power systems, control engineering, electrical machines, and renewable energy.',
  },
  {
    code: 'EIE',
    name: 'Electronics & Instrumentation Engineering',
    headName: 'Dr. Sunita Patil',
    description: 'Sensors, process control, biomedical instrumentation, and automation.',
  },
  {
    code: 'MECH',
    name: 'Mechanical Engineering',
    headName: 'Dr. Rajesh Kulkarni',
    description: 'Thermodynamics, robotics, CAD manufacturing, and fluid mechanics.',
  },
  {
    code: 'CIVIL',
    name: 'Civil Engineering',
    headName: 'Dr. Ramesh Hegde',
    description: 'Structural design, geotechnical engineering, transportation, and urban planning.',
  },
  {
    code: 'CHEM',
    name: 'Chemical Engineering',
    headName: 'Dr. Deepa Iyer',
    description: 'Process engineering, reaction kinetics, petrochemicals, and materials.',
  },
  {
    code: 'AERO',
    name: 'Aerospace & Aeronautical Engineering',
    headName: 'Dr. Vikramjit Singh',
    description: 'Aerodynamics, propulsion, flight mechanics, and spacecraft structures.',
  },
  {
    code: 'AUTO',
    name: 'Automobile Engineering',
    headName: 'Dr. Harish Rao',
    description: 'Vehicle dynamics, EV powertrains, automotive electronics, and safety systems.',
  },
  {
    code: 'BIOTECH',
    name: 'Biotechnology Engineering',
    headName: 'Dr. Shreya Sen',
    description: 'Genetic engineering, bioinformatics, bioprocess technology, and molecular biology.',
  },
  {
    code: 'RA',
    name: 'Robotics & Automation Engineering',
    headName: 'Dr. Karthik Subramanian',
    description: 'Mechatronics, autonomous navigation, industrial robotics, and embedded AI.',
  },
  {
    code: 'IND',
    name: 'Industrial & Production Engineering',
    headName: 'Dr. Vivek Malhotra',
    description: 'Operations research, supply chain management, lean manufacturing, and quality control.',
  },
];

export async function seedCampusIfEmpty(actorUserId: string): Promise<void> {
  if (seedChecked) return;

  try {
    // Always ensure standard B.Tech departments exist without overwriting custom rows
    await db
      .insert(departments)
      .values(BTECH_DEPARTMENTS)
      .onConflictDoNothing();

    const courseCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(courses);

    if ((courseCountRes[0]?.count ?? 0) > 0) {
      seedChecked = true;
      return;
    }

    const allDepts = await db.select().from(departments);

    const aiDept = allDepts.find((d) => d.code === 'CSE-AI') || allDepts[0];
    const cseDept = allDepts.find((d) => d.code === 'CSE') || allDepts[0];

    const insertedCourses = await db
      .insert(courses)
      .values([
        {
          code: 'AI101',
          name: 'Programming & Problem Solving in Python',
          departmentId: aiDept.id,
          semester: 1,
          credits: 4,
        },
        {
          code: 'AI102',
          name: 'Linear Algebra & Calculus for AI',
          departmentId: aiDept.id,
          semester: 1,
          credits: 4,
        },
        {
          code: 'AI103',
          name: 'Foundations of Data Science',
          departmentId: aiDept.id,
          semester: 1,
          credits: 3,
        },
        {
          code: 'AI104',
          name: 'Digital Logic & Computer Architecture',
          departmentId: aiDept.id,
          semester: 1,
          credits: 3,
        },
        {
          code: 'CS201',
          name: 'Data Structures & Algorithms',
          departmentId: cseDept.id,
          semester: 3,
          credits: 4,
        },
      ])
      .onConflictDoNothing()
      .returning();

    const allCourses =
      insertedCourses.length > 0 ? insertedCourses : await db.select().from(courses);

    const ai101 = allCourses.find((c) => c.code === 'AI101') || allCourses[0];
    const ai102 = allCourses.find((c) => c.code === 'AI102') || allCourses[0];
    const ai103 = allCourses.find((c) => c.code === 'AI103') || allCourses[0];
    const ai104 = allCourses.find((c) => c.code === 'AI104') || allCourses[0];

    // Seed weekly timetable for CSE-AI Semester 1 (Mon-Fri)
    const timetableRows = [
      // Monday
      { departmentId: aiDept.id, courseId: ai101.id, semester: 1, dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: 'Block A · 204', instructorName: 'Prof. Vikram Desai' },
      { departmentId: aiDept.id, courseId: ai102.id, semester: 1, dayOfWeek: 1, startTime: '10:15', endTime: '11:15', room: 'Block A · 208', instructorName: 'Dr. Ananya Sharma' },
      { departmentId: aiDept.id, courseId: ai103.id, semester: 1, dayOfWeek: 1, startTime: '11:30', endTime: '12:30', room: 'AI Lab 2', instructorName: 'Dr. Kavita Rao' },
      // Tuesday
      { departmentId: aiDept.id, courseId: ai104.id, semester: 1, dayOfWeek: 2, startTime: '09:00', endTime: '10:00', room: 'Block B · 105', instructorName: 'Prof. Rohan Joshi' },
      { departmentId: aiDept.id, courseId: ai101.id, semester: 1, dayOfWeek: 2, startTime: '10:15', endTime: '12:15', room: 'Computing Lab 1', instructorName: 'Prof. Vikram Desai' },
      // Wednesday
      { departmentId: aiDept.id, courseId: ai102.id, semester: 1, dayOfWeek: 3, startTime: '09:00', endTime: '10:00', room: 'Block A · 208', instructorName: 'Dr. Ananya Sharma' },
      { departmentId: aiDept.id, courseId: ai103.id, semester: 1, dayOfWeek: 3, startTime: '10:15', endTime: '11:15', room: 'Block A · 204', instructorName: 'Dr. Kavita Rao' },
      { departmentId: aiDept.id, courseId: ai104.id, semester: 1, dayOfWeek: 3, startTime: '14:00', endTime: '15:00', room: 'Block B · 105', instructorName: 'Prof. Rohan Joshi' },
      // Thursday
      { departmentId: aiDept.id, courseId: ai101.id, semester: 1, dayOfWeek: 4, startTime: '09:00', endTime: '10:00', room: 'Block A · 204', instructorName: 'Prof. Vikram Desai' },
      { departmentId: aiDept.id, courseId: ai103.id, semester: 1, dayOfWeek: 4, startTime: '11:30', endTime: '13:00', room: 'AI Lab 2', instructorName: 'Dr. Kavita Rao' },
      // Friday
      { departmentId: aiDept.id, courseId: ai102.id, semester: 1, dayOfWeek: 5, startTime: '09:00', endTime: '10:00', room: 'Block A · 208', instructorName: 'Dr. Ananya Sharma' },
      { departmentId: aiDept.id, courseId: ai104.id, semester: 1, dayOfWeek: 5, startTime: '10:15', endTime: '11:15', room: 'Block B · 105', instructorName: 'Prof. Rohan Joshi' },
      // Saturday studio session
      { departmentId: aiDept.id, courseId: ai103.id, semester: 1, dayOfWeek: 6, startTime: '10:00', endTime: '11:30', room: 'Seminar Hall C', instructorName: 'Dr. Kavita Rao' },
      // Sunday self-study orientation slot
      { departmentId: aiDept.id, courseId: ai101.id, semester: 1, dayOfWeek: 0, startTime: '11:00', endTime: '12:00', room: 'Digital Library Hub', instructorName: 'Peer Mentor Desk' },
    ];
    await db.insert(timetable).values(timetableRows);

    // Seed sample announcements (clearly labeled demonstration notices)
    await db.insert(announcements).values([
      {
        title: 'Internal Assessment 1 Schedule Published',
        body: 'First Internal Assessment for Semester 1 CSE (AI & DS) begins on Monday at 9:30 AM in Block A Examination Halls. Students should carry their college ID card and arrive 15 minutes prior. Syllabus covers Units 1 and 2 across all core subjects.',
        authorId: actorUserId,
        departmentId: aiDept.id,
        semester: 1,
        priority: 'URGENT',
        attachmentName: 'IA1_Guidelines_Demo.pdf',
      },
      {
        title: 'AI & Data Science Lab Orientation & GPU Access',
        body: 'First-semester students can collect their Computing Lab 1 login credentials from Dr. Kavita Rao’s office between 2:00 PM and 4:00 PM this week. Lab safety guidelines are available inside Academic Resources.',
        authorId: actorUserId,
        departmentId: aiDept.id,
        semester: 1,
        priority: 'IMPORTANT',
      },
      {
        title: 'Library Extended Hours During Exam Preparation',
        body: 'Starting next Monday, the Central Library and Digital Reading Hub will remain open until 9:30 PM on weekdays and 6:00 PM on Saturdays. Wi-Fi maintenance is scheduled for Sunday 7:00 AM – 8:00 AM.',
        authorId: actorUserId,
        departmentId: null,
        semester: null,
        priority: 'NORMAL',
      },
    ]);

    // Seed sample assignments
    const now = Date.now();
    await db.insert(assignments).values([
      {
        courseId: ai101.id,
        title: 'Python Control Flow & Functions Lab Sheet',
        instructions: 'Complete exercises 1–5 covering loops, recursion, and dictionary comprehensions. Submit a single PDF or .py file with clear comments and sample outputs.',
        dueDate: new Date(now + 4 * 24 * 60 * 60 * 1000),
        maxMarks: 25,
        createdBy: actorUserId,
      },
      {
        courseId: ai102.id,
        title: 'Matrix Transformations & Eigenvalue Problem Set',
        instructions: 'Solve all 6 problems on vector spaces, matrix rank, and determinant properties. Show step-by-step derivations neatly before uploading.',
        dueDate: new Date(now + 7 * 24 * 60 * 60 * 1000),
        maxMarks: 20,
        createdBy: actorUserId,
      },
      {
        courseId: ai103.id,
        title: 'Exploratory Data Analysis Mini-Report',
        instructions: 'Pick a clean CSV dataset and prepare a 2-page summary describing missing values, summary statistics (mean, median, standard deviation), and two key visualizations.',
        dueDate: new Date(now + 11 * 24 * 60 * 60 * 1000),
        maxMarks: 30,
        createdBy: actorUserId,
      },
    ]);

    // Seed approved academic reference documents with real RAG text chunks
    const [handbookDoc] = await db
      .insert(documents)
      .values({
        title: 'Campus Academic Policy & Student Handbook (Demo)',
        description: 'Official demonstration handbook covering attendance rules, grading structure, library hours, and examination guidelines.',
        departmentId: null,
        semester: 1,
        subject: 'Campus Policy',
        originalFileName: 'Student_Handbook_Demo.txt',
        mimeType: 'text/plain',
        fileSize: 3200,
        pageCount: 2,
        chunkCount: 3,
        uploadedBy: actorUserId,
        isApproved: true,
      })
      .returning();

    await db.insert(documentChunks).values([
      {
        documentId: handbookDoc.id,
        pageNumber: 1,
        chunkIndex: 0,
        content:
          'Attendance Requirement: Every student must maintain a minimum of 75% attendance in each theory and laboratory course to be eligible to appear for end-semester examinations. Medical condonation up to 10% may be considered with verified hospital certificates submitted to the Head of Department within 7 working days.',
      },
      {
        documentId: handbookDoc.id,
        pageNumber: 1,
        chunkIndex: 1,
        content:
          'Assessment & Grading Policy: Continuous Internal Evaluation (CIE) carries 40% weightage (two internal tests, lab records, and assignments). The Semester-End Examination (SEE) carries 60% weightage. A minimum passing grade requires 40% in SEE and 45% aggregate overall.',
      },
      {
        documentId: handbookDoc.id,
        pageNumber: 2,
        chunkIndex: 2,
        content:
          'Library & Campus Support Hours: Central Library operates from 8:30 AM to 8:00 PM on regular days and extends to 9:30 PM during exam weeks. Students may borrow up to 4 textbooks for 14 days. Campus maintenance, laboratory, and Wi-Fi issues should be submitted via the Issue Reporting module in CAMPUSPULSE AI.',
      },
    ]);

    const [pythonNotesDoc] = await db
      .insert(documents)
      .values({
        title: 'AI101 Python Programming — Unit 1 Notes (Demo)',
        description: 'Demonstration lecture notes covering Python basics, data types, functions, and lists/dictionaries for Semester 1.',
        courseId: ai101.id,
        departmentId: aiDept.id,
        semester: 1,
        subject: 'Python Programming',
        originalFileName: 'AI101_Unit1_Notes_Demo.txt',
        mimeType: 'text/plain',
        fileSize: 2800,
        pageCount: 2,
        chunkCount: 2,
        uploadedBy: actorUserId,
        isApproved: true,
      })
      .returning();

    await db.insert(documentChunks).values([
      {
        documentId: pythonNotesDoc.id,
        pageNumber: 1,
        chunkIndex: 0,
        content:
          'Unit 1 — Core Python Data Types & Variables: Python is dynamically typed. Primary built-in types include int (arbitrary precision integers), float (IEEE-754 decimals), bool (True/False), str (immutable Unicode sequences), list (mutable ordered collection), tuple (immutable ordered collection), set (unordered unique elements), and dict (key-value hash map with O(1) average lookup).',
      },
      {
        documentId: pythonNotesDoc.id,
        pageNumber: 2,
        chunkIndex: 1,
        content:
          'Functions & Recursion: Define reusable functions with the def keyword. Always include a clear base case in recursive functions to avoid RecursionError. Time complexity note: naive recursive Fibonacci is O(2^n), whereas iterative or memoized Fibonacci runs in O(n) time. Dictionary comprehensions provide concise syntax like {x: x**2 for x in range(5)}.',
      },
    ]);

    await db.insert(activityLogs).values({
      actorId: actorUserId,
      actorName: 'System Setup',
      action: 'INITIALIZED',
      targetType: 'CAMPUS',
      targetSummary: 'Initialized demonstration departments, courses, timetable, announcements, assignments, and RAG handbook documents.',
    });

    seedChecked = true;
  } catch (error) {
    console.error('Starter campus seeding error:', error);
  }
}
