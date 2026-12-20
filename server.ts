import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  announcementReads,
  announcements,
  assignments,
  chatMessages,
  conversations,
  courses,
  departments,
  documentChunks,
  documents,
  issueReports,
  notifications,
  submissions,
  timetable,
  users,
  type ChatSourceCitation,
} from './src/db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import { generateCampusAnswer } from './src/server/gemini.ts';
import {
  ensureUploadsDir,
  extractDocumentChunks,
  rankChunksByRelevance,
  resolveSafeUploadPath,
} from './src/server/rag.ts';
import { seedCampusIfEmpty } from './src/server/seed.ts';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '2mb' }));

// Configure safe server-side file storage for PDFs, assignments, and issue images
const uploadsDir = ensureUploadsDir();
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/x-python',
  'application/octet-stream',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, ensureUploadsDir());
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 12);
    const safeExt = /^[a-z0-9.]+$/.test(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024 }, // 12 MB cap
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = ['.pdf', '.txt', '.md', '.png', '.jpg', '.jpeg', '.webp', '.py', '.csv', '.docx'];
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || allowedExt.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Upload PDF, TXT, MD, CSV, PY, DOCX, or image files.'));
    }
  },
});

// Helper: clean up temp upload on validation failure
function removeFileQuietly(filePath?: string) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore cleanup failures
  }
}

// Helper: log admin/platform activity
async function logActivity(
  actorId: string,
  actorName: string,
  action: string,
  targetType: string,
  targetSummary: string,
) {
  try {
    await db.insert(activityLogs).values({
      actorId,
      actorName,
      action,
      targetType,
      targetSummary,
    });
  } catch (err) {
    console.error('Activity log write error:', err);
  }
}

// Helper: notify matching users
async function createNotificationsForUsers(
  userIds: string[],
  title: string,
  body: string,
  type: string,
  linkPath: string,
) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  try {
    await db.insert(notifications).values(
      uniqueIds.map((userId) => ({
        userId,
        title,
        body,
        type,
        linkPath,
      })),
    );
  } catch (err) {
    console.error('Notification fan-out error:', err);
  }
}

// Helper: map user record with department details
async function getUserWithDepartment(userId: string) {
  const rows = await db
    .select({
      user: users,
      departmentName: departments.name,
      departmentCode: departments.code,
    })
    .from(users)
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!rows.length) return null;
  const { user, departmentName, departmentCode } = rows[0];
  return {
    ...user,
    departmentName: departmentName ?? null,
    departmentCode: departmentCode ?? null,
  };
}

// Public health check (no DB probe on boot)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'CAMPUSPULSE AI' });
});

// ---------------------------------------------------------------------------
// Auth & Profile
// ---------------------------------------------------------------------------
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await seedCampusIfEmpty(req.dbUser!.id);

    // Assign default CSE-AI department to new users who haven't picked one yet
    if (!req.dbUser!.departmentId) {
      const firstDept = await db.select().from(departments).limit(1);
      if (firstDept.length > 0) {
        await db
          .update(users)
          .set({ departmentId: firstDept[0].id, updatedAt: new Date() })
          .where(eq(users.id, req.dbUser!.id));
      }
    }

    const profile = await getUserWithDepartment(req.dbUser!.id);
    res.json({ user: profile });
  } catch (error) {
    console.error('GET /api/me error:', error);
    res.status(500).json({ error: 'Unable to load your profile.' });
  }
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  semester: z.coerce.number().int().min(1).max(8).optional(),
  section: z.string().trim().min(1).max(6).optional(),
  rollNumber: z.string().trim().max(40).optional(),
  employeeId: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(400).optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check your profile fields and try again.' });
      return;
    }

    // Never accept role or approvalStatus from client payload
    const data = parsed.data;
    await db
      .update(users)
      .set({
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
        ...(data.semester !== undefined ? { semester: data.semester } : {}),
        ...(data.section !== undefined ? { section: data.section.toUpperCase() } : {}),
        ...(data.rollNumber !== undefined ? { rollNumber: data.rollNumber } : {}),
        ...(data.employeeId !== undefined ? { employeeId: data.employeeId } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.bio !== undefined ? { bio: data.bio } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id));

    const profile = await getUserWithDepartment(req.dbUser!.id);
    res.json({ user: profile });
  } catch (error) {
    console.error('PATCH /api/me error:', error);
    res.status(500).json({ error: 'Unable to save profile changes.' });
  }
});

const facultyRequestSchema = z.object({
  employeeId: z.string().trim().min(2).max(40),
  departmentId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(300).optional(),
});

app.post('/api/me/request-faculty', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.dbUser!.role === 'ADMIN' || req.dbUser!.role === 'FACULTY') {
      res.status(400).json({ error: 'Your account already has elevated academic privileges.' });
      return;
    }

    const parsed = facultyRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid Employee / Faculty ID.' });
      return;
    }

    await db
      .update(users)
      .set({
        requestedRole: 'FACULTY',
        approvalStatus: 'PENDING',
        employeeId: parsed.data.employeeId,
        ...(parsed.data.departmentId ? { departmentId: parsed.data.departmentId } : {}),
        ...(parsed.data.note ? { bio: parsed.data.note } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id));

    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'ADMIN'));
    await createNotificationsForUsers(
      admins.map((a) => a.id),
      'New Faculty Access Request',
      `${req.dbUser!.fullName || req.dbUser!.email} requested faculty access (ID: ${parsed.data.employeeId}).`,
      'SYSTEM',
      '/app/approvals',
    );
    await logActivity(
      req.dbUser!.id,
      req.dbUser!.fullName,
      'FACULTY_REQUEST',
      'USER',
      `Requested faculty approval with ID ${parsed.data.employeeId}`,
    );

    const profile = await getUserWithDepartment(req.dbUser!.id);
    res.json({ user: profile });
  } catch (error) {
    console.error('POST /api/me/request-faculty error:', error);
    res.status(500).json({ error: 'Could not submit faculty approval request.' });
  }
});

// ---------------------------------------------------------------------------
// Overview Stats (Role-Tailored)
// ---------------------------------------------------------------------------
app.get('/api/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;

    const [
      studentCnt,
      facultyCnt,
      pendingFacultyCnt,
      announcementCnt,
      readAnnouncementCnt,
      assignmentCnt,
      documentCnt,
      openIssueCnt,
      unreadNotifCnt,
      mySubmissionCnt,
    ] = await Promise.all([
      db.select({ c: sql<number>`count(*)::int` }).from(users).where(eq(users.role, 'STUDENT')),
      db.select({ c: sql<number>`count(*)::int` }).from(users).where(eq(users.role, 'FACULTY')),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.requestedRole, 'FACULTY'), eq(users.approvalStatus, 'PENDING'))),
      db.select({ c: sql<number>`count(*)::int` }).from(announcements),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(announcementReads)
        .where(eq(announcementReads.userId, user.id)),
      db.select({ c: sql<number>`count(*)::int` }).from(assignments),
      db.select({ c: sql<number>`count(*)::int` }).from(documents),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(issueReports)
        .where(sql`${issueReports.status} != 'RESOLVED'`),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false))),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(submissions)
        .where(eq(submissions.studentId, user.id)),
    ]);

    const totalAnn = announcementCnt[0]?.c ?? 0;
    const totalAsg = assignmentCnt[0]?.c ?? 0;

    res.json({
      stats: {
        totalStudents: studentCnt[0]?.c ?? 0,
        totalFaculty: facultyCnt[0]?.c ?? 0,
        pendingFacultyApprovals: pendingFacultyCnt[0]?.c ?? 0,
        totalAnnouncements: totalAnn,
        unreadAnnouncements: Math.max(0, totalAnn - (readAnnouncementCnt[0]?.c ?? 0)),
        totalAssignments: totalAsg,
        pendingAssignments: Math.max(0, totalAsg - (mySubmissionCnt[0]?.c ?? 0)),
        totalDocuments: documentCnt[0]?.c ?? 0,
        openIssues: openIssueCnt[0]?.c ?? 0,
        unreadNotifications: unreadNotifCnt[0]?.c ?? 0,
      },
    });
  } catch (error) {
    console.error('GET /api/overview error:', error);
    res.status(500).json({ error: 'Unable to load dashboard overview.' });
  }
});

// ---------------------------------------------------------------------------
// Departments & Courses
// ---------------------------------------------------------------------------
app.get('/api/departments', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(departments).orderBy(asc(departments.name));
    res.json({ departments: rows });
  } catch (error) {
    console.error('GET /api/departments error:', error);
    res.status(500).json({ error: 'Unable to fetch departments.' });
  }
});

const deptSchema = z.object({
  code: z.string().trim().min(2).max(16),
  name: z.string().trim().min(3).max(120),
  headName: z.string().trim().max(100).default(''),
  description: z.string().trim().max(300).default(''),
});

app.post('/api/departments', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = deptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid department code and name.' });
      return;
    }
    const [created] = await db
      .insert(departments)
      .values({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        headName: parsed.data.headName,
        description: parsed.data.description,
      })
      .returning();

    await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'CREATED', 'DEPARTMENT', created.name);
    res.status(201).json({ department: created });
  } catch (error) {
    console.error('POST /api/departments error:', error);
    res.status(400).json({ error: 'Could not create department. Code may already exist.' });
  }
});

app.delete('/api/departments/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const deptId = String(req.params['id']);
    await db.delete(departments).where(eq(departments.id, deptId));
    await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'DELETED', 'DEPARTMENT', deptId);
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/departments error:', error);
    res.status(500).json({ error: 'Unable to delete department.' });
  }
});

app.get('/api/courses', requireAuth, async (req, res) => {
  try {
    const deptId = req.query['departmentId'] ? String(req.query['departmentId']) : undefined;
    const rows = await db
      .select({
        id: courses.id,
        code: courses.code,
        name: courses.name,
        departmentId: courses.departmentId,
        departmentName: departments.name,
        departmentCode: departments.code,
        semester: courses.semester,
        facultyId: courses.facultyId,
        facultyName: users.fullName,
        credits: courses.credits,
      })
      .from(courses)
      .leftJoin(departments, eq(courses.departmentId, departments.id))
      .leftJoin(users, eq(courses.facultyId, users.id))
      .where(deptId ? eq(courses.departmentId, deptId) : undefined)
      .orderBy(asc(courses.semester), asc(courses.code));

    res.json({ courses: rows });
  } catch (error) {
    console.error('GET /api/courses error:', error);
    res.status(500).json({ error: 'Unable to load courses.' });
  }
});

const courseSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(3).max(120),
  departmentId: z.string().uuid(),
  semester: z.coerce.number().int().min(1).max(8),
  credits: z.coerce.number().int().min(1).max(6).default(3),
});

app.post('/api/courses', requireAuth, requireRole('ADMIN', 'FACULTY'), async (req: AuthRequest, res) => {
  try {
    const parsed = courseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all course fields.' });
      return;
    }
    const [created] = await db
      .insert(courses)
      .values({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        departmentId: parsed.data.departmentId,
        semester: parsed.data.semester,
        credits: parsed.data.credits,
        facultyId: req.dbUser!.role === 'FACULTY' ? req.dbUser!.id : null,
      })
      .returning();

    res.status(201).json({ course: created });
  } catch (error) {
    console.error('POST /api/courses error:', error);
    res.status(400).json({ error: 'Could not create course. Course code may already exist.' });
  }
});

// ---------------------------------------------------------------------------
// Timetable
// ---------------------------------------------------------------------------
app.get('/api/timetable', requireAuth, async (req: AuthRequest, res) => {
  try {
    const deptFilter = req.query['departmentId']
      ? String(req.query['departmentId'])
      : req.dbUser!.departmentId || undefined;
    const dayParam = req.query['dayOfWeek'];
    const semParam = req.query['semester'];
    const sectionParam = req.query['section'];

    const conditions = [];
    if (deptFilter && deptFilter !== 'ALL') {
      conditions.push(eq(timetable.departmentId, deptFilter));
    }
    if (dayParam !== undefined && dayParam !== '') {
      conditions.push(eq(timetable.dayOfWeek, Number(dayParam)));
    }
    if (semParam !== undefined && semParam !== '' && semParam !== 'ALL') {
      conditions.push(eq(timetable.semester, Number(semParam)));
    }
    if (sectionParam !== undefined && sectionParam !== '' && sectionParam !== 'ALL') {
      conditions.push(eq(timetable.section, String(sectionParam).toUpperCase()));
    } else if (!sectionParam && req.dbUser!.role === 'STUDENT' && req.dbUser!.section) {
      conditions.push(eq(timetable.section, req.dbUser!.section.toUpperCase()));
    }

    const rows = await db
      .select({
        id: timetable.id,
        departmentId: timetable.departmentId,
        courseId: timetable.courseId,
        courseCode: courses.code,
        courseName: courses.name,
        semester: timetable.semester,
        section: timetable.section,
        dayOfWeek: timetable.dayOfWeek,
        startTime: timetable.startTime,
        endTime: timetable.endTime,
        room: timetable.room,
        instructorName: timetable.instructorName,
      })
      .from(timetable)
      .innerJoin(courses, eq(timetable.courseId, courses.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(timetable.dayOfWeek), asc(timetable.startTime));

    res.json({ timetable: rows });
  } catch (error) {
    console.error('GET /api/timetable error:', error);
    res.status(500).json({ error: 'Unable to load timetable.' });
  }
});

const timetableSchema = z.object({
  departmentId: z.string().uuid(),
  courseId: z.string().uuid(),
  semester: z.coerce.number().int().min(1).max(8),
  section: z.string().trim().min(1).max(6).default('A'),
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  room: z.string().trim().min(2).max(60),
  instructorName: z.string().trim().min(2).max(100),
});

app.post('/api/timetable', requireAuth, requireRole('ADMIN', 'FACULTY'), async (req, res) => {
  try {
    const parsed = timetableSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Check timetable time format (HH:MM) and required fields.' });
      return;
    }
    const [created] = await db
      .insert(timetable)
      .values({ ...parsed.data, section: parsed.data.section.toUpperCase() })
      .returning();
    res.status(201).json({ entry: created });
  } catch (error) {
    console.error('POST /api/timetable error:', error);
    res.status(500).json({ error: 'Unable to add timetable slot.' });
  }
});

const bulkRowSchema = z.object({
  departmentCode: z.string().trim().min(2).max(20),
  semester: z.coerce.number().int().min(1).max(8),
  section: z.string().trim().min(1).max(6).default('A'),
  day: z.string().trim().min(1).max(20),
  startTime: z.string().trim().regex(/^\d{1,2}:\d{2}$/),
  endTime: z.string().trim().regex(/^\d{1,2}:\d{2}$/),
  courseCode: z.string().trim().min(2).max(24),
  courseName: z.string().trim().min(2).max(120),
  room: z.string().trim().min(1).max(60),
  instructorName: z.string().trim().min(1).max(100),
});

const parseDayIndex = (raw: string): number | null => {
  const clean = raw.trim().toLowerCase();
  const numeric = Number(clean);
  if (Number.isInteger(numeric) && numeric >= 0 && numeric <= 6) return numeric;
  if (clean.startsWith('sun')) return 0;
  if (clean.startsWith('mon')) return 1;
  if (clean.startsWith('tue')) return 2;
  if (clean.startsWith('wed')) return 3;
  if (clean.startsWith('thu')) return 4;
  if (clean.startsWith('fri')) return 5;
  if (clean.startsWith('sat')) return 6;
  return null;
};

const padTime = (t: string): string => {
  const [h, m] = t.split(':');
  return `${h.padStart(2, '0')}:${m}`;
};

app.post('/api/timetable/bulk', requireAuth, requireRole('ADMIN', 'FACULTY'), async (req: AuthRequest, res) => {
  try {
    const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const replaceExisting = Boolean(req.body?.replaceExisting);

    if (rawRows.length === 0) {
      res.status(400).json({ error: 'No valid rows found in your upload.' });
      return;
    }
    if (rawRows.length > 300) {
      res.status(400).json({ error: 'Upload up to 300 timetable rows per batch.' });
      return;
    }

    const allDepts = await db.select().from(departments);
    const deptByCode = new Map(allDepts.map((d) => [d.code.toUpperCase(), d]));

    const allCourses = await db.select().from(courses);
    const courseByCode = new Map(allCourses.map((c) => [c.code.toUpperCase(), c]));

    const toInsert: Array<{
      departmentId: string;
      courseId: string;
      semester: number;
      section: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      room: string;
      instructorName: string;
    }> = [];
    const touchedScopes = new Set<string>();
    const errors: string[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const parsed = bulkRowSchema.safeParse(rawRows[i]);
      if (!parsed.success) {
        errors.push(`Row ${i + 1}: Invalid format or missing fields.`);
        continue;
      }
      const row = parsed.data;
      const dept = deptByCode.get(row.departmentCode.toUpperCase());
      if (!dept) {
        errors.push(`Row ${i + 1}: Department code "${row.departmentCode}" not found.`);
        continue;
      }
      const dayIdx = parseDayIndex(row.day);
      if (dayIdx === null) {
        errors.push(`Row ${i + 1}: Unrecognized day "${row.day}".`);
        continue;
      }

      const codeUpper = row.courseCode.toUpperCase();
      let course = courseByCode.get(codeUpper);
      if (!course) {
        const [createdCourse] = await db
          .insert(courses)
          .values({
            code: codeUpper,
            name: row.courseName,
            departmentId: dept.id,
            semester: row.semester,
            credits: 3,
          })
          .onConflictDoNothing()
          .returning();
        if (createdCourse) {
          course = createdCourse;
          courseByCode.set(codeUpper, createdCourse);
        } else {
          const refetched = await db
            .select()
            .from(courses)
            .where(eq(courses.code, codeUpper))
            .limit(1);
          if (refetched[0]) {
            course = refetched[0];
            courseByCode.set(codeUpper, refetched[0]);
          }
        }
      }
      if (!course) {
        errors.push(`Row ${i + 1}: Could not resolve course "${row.courseCode}".`);
        continue;
      }

      const sectionUpper = row.section.toUpperCase();
      touchedScopes.add(`${dept.id}|${row.semester}|${sectionUpper}`);
      toInsert.push({
        departmentId: dept.id,
        courseId: course.id,
        semester: row.semester,
        section: sectionUpper,
        dayOfWeek: dayIdx,
        startTime: padTime(row.startTime),
        endTime: padTime(row.endTime),
        room: row.room,
        instructorName: row.instructorName,
      });
    }

    if (toInsert.length === 0) {
      res.status(400).json({ error: errors[0] || 'No valid timetable rows could be imported.', errors });
      return;
    }

    if (replaceExisting) {
      for (const scope of touchedScopes) {
        const [dId, semStr, sec] = scope.split('|');
        await db
          .delete(timetable)
          .where(
            and(
              eq(timetable.departmentId, dId),
              eq(timetable.semester, Number(semStr)),
              eq(timetable.section, sec),
            ),
          );
      }
    }

    await db.insert(timetable).values(toInsert);
    await logActivity(
      req.dbUser!.id,
      req.dbUser!.fullName,
      'BULK_IMPORT',
      'TIMETABLE',
      `Imported ${toInsert.length} timetable slots across ${touchedScopes.size} class section(s).`,
    );

    res.status(201).json({
      importedCount: toInsert.length,
      errorCount: errors.length,
      errors: errors.slice(0, 10),
    });
  } catch (error) {
    console.error('POST /api/timetable/bulk error:', error);
    res.status(500).json({ error: 'Unable to process bulk timetable import.' });
  }
});

app.delete('/api/timetable/:id', requireAuth, requireRole('ADMIN', 'FACULTY'), async (req, res) => {
  try {
    await db.delete(timetable).where(eq(timetable.id, String(req.params['id'])));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/timetable error:', error);
    res.status(500).json({ error: 'Unable to remove timetable slot.' });
  }
});

// ---------------------------------------------------------------------------
// Announcements (Realtime-ready polling + Read tracking + Fan-out notifications)
// ---------------------------------------------------------------------------
app.get('/api/announcements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        body: announcements.body,
        authorId: announcements.authorId,
        authorName: users.fullName,
        authorRole: users.role,
        departmentId: announcements.departmentId,
        departmentName: departments.name,
        semester: announcements.semester,
        priority: announcements.priority,
        attachmentName: announcements.attachmentName,
        createdAt: announcements.createdAt,
      })
      .from(announcements)
      .innerJoin(users, eq(announcements.authorId, users.id))
      .leftJoin(departments, eq(announcements.departmentId, departments.id))
      .where(
        user.role === 'STUDENT' && user.departmentId
          ? or(isNull(announcements.departmentId), eq(announcements.departmentId, user.departmentId))
          : undefined,
      )
      .orderBy(desc(announcements.createdAt));

    const reads = await db
      .select({ announcementId: announcementReads.announcementId })
      .from(announcementReads)
      .where(eq(announcementReads.userId, user.id));
    const readSet = new Set(reads.map((r) => r.announcementId));

    res.json({
      announcements: rows.map((r) => ({
        ...r,
        isRead: readSet.has(r.id),
      })),
    });
  } catch (error) {
    console.error('GET /api/announcements error:', error);
    res.status(500).json({ error: 'Unable to fetch announcements.' });
  }
});

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(4000),
  departmentId: z.string().uuid().nullable().optional(),
  semester: z.coerce.number().int().min(1).max(8).nullable().optional(),
  priority: z.enum(['NORMAL', 'IMPORTANT', 'URGENT']).default('NORMAL'),
  attachmentName: z.string().trim().max(160).optional(),
});

app.post('/api/announcements', requireAuth, requireRole('FACULTY', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a clear title and message body (at least 10 characters).' });
      return;
    }

    const [created] = await db
      .insert(announcements)
      .values({
        title: parsed.data.title,
        body: parsed.data.body,
        authorId: req.dbUser!.id,
        departmentId: parsed.data.departmentId ?? null,
        semester: parsed.data.semester ?? null,
        priority: parsed.data.priority,
        attachmentName: parsed.data.attachmentName ?? '',
      })
      .returning();

    // Fan-out notifications to relevant users
    const recipients = await db
      .select({ id: users.id })
      .from(users)
      .where(
        parsed.data.departmentId
          ? eq(users.departmentId, parsed.data.departmentId)
          : undefined,
      );
    await createNotificationsForUsers(
      recipients.map((u) => u.id).filter((id) => id !== req.dbUser!.id),
      parsed.data.priority === 'URGENT' ? `Urgent: ${created.title}` : created.title,
      created.body.slice(0, 120),
      'ANNOUNCEMENT',
      '/app/announcements',
    );
    await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'PUBLISHED', 'ANNOUNCEMENT', created.title);

    res.status(201).json({ announcement: created });
  } catch (error) {
    console.error('POST /api/announcements error:', error);
    res.status(500).json({ error: 'Unable to publish announcement.' });
  }
});

app.post('/api/announcements/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const annId = String(req.params['id']);
    await db
      .insert(announcementReads)
      .values({ announcementId: annId, userId: req.dbUser!.id })
      .onConflictDoNothing();
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/announcements/:id/read error:', error);
    res.status(500).json({ error: 'Could not mark announcement as read.' });
  }
});

app.delete('/api/announcements/:id', requireAuth, requireRole('FACULTY', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const annId = String(req.params['id']);
    const [existing] = await db
      .select()
      .from(announcements)
      .where(eq(announcements.id, annId))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    if (req.dbUser!.role !== 'ADMIN' && existing.authorId !== req.dbUser!.id) {
      res.status(403).json({ error: 'You can only delete announcements you published.' });
      return;
    }
    await db.delete(announcements).where(eq(announcements.id, annId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/announcements error:', error);
    res.status(500).json({ error: 'Unable to delete announcement.' });
  }
});

// ---------------------------------------------------------------------------
// Assignments & Submissions
// ---------------------------------------------------------------------------
app.get('/api/assignments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select({
        id: assignments.id,
        courseId: assignments.courseId,
        courseCode: courses.code,
        courseName: courses.name,
        departmentId: courses.departmentId,
        semester: courses.semester,
        title: assignments.title,
        instructions: assignments.instructions,
        dueDate: assignments.dueDate,
        maxMarks: assignments.maxMarks,
        createdBy: assignments.createdBy,
        creatorName: users.fullName,
        createdAt: assignments.createdAt,
      })
      .from(assignments)
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .innerJoin(users, eq(assignments.createdBy, users.id))
      .orderBy(asc(assignments.dueDate));

    const mySubs = await db
      .select()
      .from(submissions)
      .where(eq(submissions.studentId, user.id));
    const mySubMap = new Map(mySubs.map((s) => [s.assignmentId, s]));

    let countMap = new Map<string, number>();
    if (user.role === 'FACULTY' || user.role === 'ADMIN') {
      const counts = await db
        .select({
          assignmentId: submissions.assignmentId,
          count: sql<number>`count(*)::int`,
        })
        .from(submissions)
        .groupBy(submissions.assignmentId);
      countMap = new Map(counts.map((c) => [c.assignmentId, c.count]));
    }

    res.json({
      assignments: rows.map((a) => ({
        ...a,
        mySubmission: mySubMap.get(a.id) ?? null,
        submissionCount: countMap.get(a.id) ?? 0,
      })),
    });
  } catch (error) {
    console.error('GET /api/assignments error:', error);
    res.status(500).json({ error: 'Unable to fetch assignments.' });
  }
});

const assignmentSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().min(5).max(4000),
  dueDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid due date'),
  maxMarks: z.coerce.number().int().min(1).max(500).default(25),
});

app.post('/api/assignments', requireAuth, requireRole('FACULTY', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = assignmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Check assignment details and due date.' });
      return;
    }

    const [created] = await db
      .insert(assignments)
      .values({
        courseId: parsed.data.courseId,
        title: parsed.data.title,
        instructions: parsed.data.instructions,
        dueDate: new Date(parsed.data.dueDate),
        maxMarks: parsed.data.maxMarks,
        createdBy: req.dbUser!.id,
      })
      .returning();

    const students = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'STUDENT'));
    await createNotificationsForUsers(
      students.map((s) => s.id),
      `New Assignment: ${created.title}`,
      `Due ${new Date(created.dueDate).toLocaleDateString()}. Open Assignments to view instructions.`,
      'ASSIGNMENT',
      '/app/assignments',
    );
    await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'CREATED', 'ASSIGNMENT', created.title);

    res.status(201).json({ assignment: created });
  } catch (error) {
    console.error('POST /api/assignments error:', error);
    res.status(500).json({ error: 'Unable to create assignment.' });
  }
});

app.delete('/api/assignments/:id', requireAuth, requireRole('FACULTY', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const [existing] = await db.select().from(assignments).where(eq(assignments.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    if (req.dbUser!.role !== 'ADMIN' && existing.createdBy !== req.dbUser!.id) {
      res.status(403).json({ error: 'You can only remove assignments you created.' });
      return;
    }
    await db.delete(assignments).where(eq(assignments.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/assignments error:', error);
    res.status(500).json({ error: 'Unable to delete assignment.' });
  }
});

app.post(
  '/api/assignments/:id/submit',
  requireAuth,
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      const assignmentId = String(req.params['id']);
      const [assignment] = await db
        .select()
        .from(assignments)
        .where(eq(assignments.id, assignmentId))
        .limit(1);
      if (!assignment) {
        removeFileQuietly(req.file?.path);
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }

      const notes = String(req.body['notes'] || '').trim().slice(0, 2000);
      if (!notes && !req.file) {
        res.status(400).json({ error: 'Please include submission notes or attach your file.' });
        return;
      }

      const isLate = Date.now() > new Date(assignment.dueDate).getTime();
      const status = isLate ? 'LATE' : 'SUBMITTED';

      const [saved] = await db
        .insert(submissions)
        .values({
          assignmentId,
          studentId: req.dbUser!.id,
          notes,
          fileName: req.file?.originalname || '',
          storedFilePath: req.file ? path.basename(req.file.path) : '',
          mimeType: req.file?.mimetype || '',
          fileSize: req.file?.size || 0,
          status,
          submittedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [submissions.assignmentId, submissions.studentId],
          set: {
            notes,
            ...(req.file
              ? {
                  fileName: req.file.originalname,
                  storedFilePath: path.basename(req.file.path),
                  mimeType: req.file.mimetype,
                  fileSize: req.file.size,
                }
              : {}),
            status,
            submittedAt: new Date(),
          },
        })
        .returning();

      await createNotificationsForUsers(
        [assignment.createdBy],
        `Submission Received: ${assignment.title}`,
        `${req.dbUser!.fullName} submitted work for ${assignment.title}.`,
        'ASSIGNMENT',
        '/app/submissions',
      );

      res.status(201).json({ submission: saved });
    } catch (error) {
      removeFileQuietly(req.file?.path);
      console.error('POST /api/assignments/:id/submit error:', error);
      res.status(500).json({ error: 'Unable to submit assignment.' });
    }
  },
);

app.get('/api/submissions', requireAuth, requireRole('FACULTY', 'ADMIN'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: submissions.id,
        assignmentId: submissions.assignmentId,
        assignmentTitle: assignments.title,
        studentId: submissions.studentId,
        studentName: users.fullName,
        studentEmail: users.email,
        rollNumber: users.rollNumber,
        notes: submissions.notes,
        fileName: submissions.fileName,
        mimeType: submissions.mimeType,
        fileSize: submissions.fileSize,
        status: submissions.status,
        marks: submissions.marks,
        feedback: submissions.feedback,
        submittedAt: submissions.submittedAt,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .innerJoin(users, eq(submissions.studentId, users.id))
      .orderBy(desc(submissions.submittedAt));

    res.json({ submissions: rows });
  } catch (error) {
    console.error('GET /api/submissions error:', error);
    res.status(500).json({ error: 'Unable to load submissions.' });
  }
});

const gradeSchema = z.object({
  marks: z.coerce.number().int().min(0).max(500),
  feedback: z.string().trim().max(1000).default(''),
});

app.patch('/api/submissions/:id/grade', requireAuth, requireRole('FACULTY', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = gradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter valid numeric marks.' });
      return;
    }

    const subId = String(req.params['id']);
    const [updated] = await db
      .update(submissions)
      .set({
        marks: parsed.data.marks,
        feedback: parsed.data.feedback,
        status: 'GRADED',
      })
      .where(eq(submissions.id, subId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    await createNotificationsForUsers(
      [updated.studentId],
      'Assignment Graded',
      `Your submission received ${parsed.data.marks} marks.`,
      'ASSIGNMENT',
      '/app/assignments',
    );
    res.json({ submission: updated });
  } catch (error) {
    console.error('PATCH /api/submissions/:id/grade error:', error);
    res.status(500).json({ error: 'Unable to save grade.' });
  }
});

app.get('/api/submissions/:id/download', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [sub] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, String(req.params['id'])))
      .limit(1);
    if (!sub || !sub.storedFilePath) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (
      req.dbUser!.role === 'STUDENT' &&
      sub.studentId !== req.dbUser!.id
    ) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const safePath = resolveSafeUploadPath(sub.storedFilePath);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Stored file is no longer available.' });
      return;
    }
    res.download(safePath, sub.fileName || 'submission');
  } catch (error) {
    console.error('GET /api/submissions/:id/download error:', error);
    res.status(500).json({ error: 'Could not download file.' });
  }
});

// ---------------------------------------------------------------------------
// Academic Resources & Documents (with PDF text extraction & RAG chunking)
// ---------------------------------------------------------------------------
app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search = req.query['q'] ? String(req.query['q']).trim() : '';
    const semParam = req.query['semester'];
    const deptParam = req.query['departmentId'];

    const conditions = [eq(documents.isApproved, true)];
    if (search) {
      conditions.push(
        or(
          ilike(documents.title, `%${search}%`),
          ilike(documents.subject, `%${search}%`),
          ilike(documents.description, `%${search}%`),
        )!,
      );
    }
    if (semParam && semParam !== 'ALL') {
      conditions.push(eq(documents.semester, Number(semParam)));
    }
    if (deptParam && deptParam !== 'ALL') {
      conditions.push(
        or(isNull(documents.departmentId), eq(documents.departmentId, String(deptParam)))!,
      );
    } else if (req.dbUser!.role === 'STUDENT' && req.dbUser!.departmentId) {
      conditions.push(
        or(isNull(documents.departmentId), eq(documents.departmentId, req.dbUser!.departmentId))!,
      );
    }

    const rows = await db
      .select({
        id: documents.id,
        title: documents.title,
        description: documents.description,
        courseId: documents.courseId,
        courseCode: courses.code,
        departmentId: documents.departmentId,
        departmentName: departments.name,
        semester: documents.semester,
        subject: documents.subject,
        originalFileName: documents.originalFileName,
        storedFilePath: documents.storedFilePath,
        mimeType: documents.mimeType,
        fileSize: documents.fileSize,
        pageCount: documents.pageCount,
        chunkCount: documents.chunkCount,
        uploadedBy: documents.uploadedBy,
        uploaderName: users.fullName,
        isApproved: documents.isApproved,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .innerJoin(users, eq(documents.uploadedBy, users.id))
      .leftJoin(courses, eq(documents.courseId, courses.id))
      .leftJoin(departments, eq(documents.departmentId, departments.id))
      .where(and(...conditions))
      .orderBy(desc(documents.createdAt));

    res.json({
      documents: rows.map((d) => ({
        ...d,
        hasFile: Boolean(d.storedFilePath),
        storedFilePath: undefined,
      })),
    });
  } catch (error) {
    console.error('GET /api/documents error:', error);
    res.status(500).json({ error: 'Unable to load academic resources.' });
  }
});

app.post(
  '/api/documents/upload',
  requireAuth,
  requireRole('FACULTY', 'ADMIN'),
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body['title'] || '').trim();
      const description = String(req.body['description'] || '').trim().slice(0, 600);
      const subject = String(req.body['subject'] || 'General').trim().slice(0, 80);
      const semester = Number(req.body['semester'] || 1);
      const departmentId = req.body['departmentId'] ? String(req.body['departmentId']) : null;
      const courseId = req.body['courseId'] ? String(req.body['courseId']) : null;
      const rawTextNote = String(req.body['textContent'] || '').trim();

      if (!title || title.length < 3) {
        removeFileQuietly(req.file?.path);
        res.status(400).json({ error: 'Provide a descriptive document title.' });
        return;
      }

      if (!req.file && !rawTextNote) {
        res.status(400).json({ error: 'Attach a PDF/text file or paste study note content.' });
        return;
      }

      let pageCount = 1;
      let chunks: Array<{ pageNumber: number; chunkIndex: number; content: string }> = [];

      if (req.file) {
        const extracted = await extractDocumentChunks(req.file.path, req.file.mimetype);
        pageCount = extracted.pageCount;
        chunks = extracted.chunks;
      }

      if (chunks.length === 0 && rawTextNote) {
        const chunkSize = 850;
        let idx = 0;
        for (let i = 0; i < rawTextNote.length; i += chunkSize) {
          chunks.push({
            pageNumber: Math.floor(i / 2400) + 1,
            chunkIndex: idx++,
            content: rawTextNote.slice(i, i + chunkSize).trim(),
          });
        }
        pageCount = Math.max(1, Math.ceil(rawTextNote.length / 2400));
      }

      const [created] = await db
        .insert(documents)
        .values({
          title,
          description,
          subject,
          semester: Number.isFinite(semester) ? Math.min(8, Math.max(1, semester)) : 1,
          departmentId: departmentId && departmentId !== 'ALL' ? departmentId : null,
          courseId: courseId && courseId !== 'NONE' ? courseId : null,
          originalFileName: req.file?.originalname || `${title.replace(/\s+/g, '_')}.txt`,
          storedFilePath: req.file ? path.basename(req.file.path) : '',
          mimeType: req.file?.mimetype || 'text/plain',
          fileSize: req.file?.size || Buffer.byteLength(rawTextNote, 'utf-8'),
          pageCount,
          chunkCount: chunks.length,
          uploadedBy: req.dbUser!.id,
          isApproved: true,
        })
        .returning();

      if (chunks.length > 0) {
        await db.insert(documentChunks).values(
          chunks.map((c) => ({
            documentId: created.id,
            pageNumber: c.pageNumber,
            chunkIndex: c.chunkIndex,
            content: c.content,
          })),
        );
      }

      const students = await db
        .select({ id: users.id })
        .from(users)
        .where(
          departmentId && departmentId !== 'ALL'
            ? and(eq(users.role, 'STUDENT'), eq(users.departmentId, departmentId))
            : eq(users.role, 'STUDENT'),
        );
      await createNotificationsForUsers(
        students.map((s) => s.id),
        `New Resource: ${created.title}`,
        `Uploaded under ${created.subject} (Semester ${created.semester}). Now searchable in CAMPUSGPT.`,
        'RESOURCE',
        '/app/resources',
      );
      await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'UPLOADED', 'RESOURCE', `${created.title} (${chunks.length} RAG chunks)`);

      res.status(201).json({
        document: { ...created, hasFile: Boolean(created.storedFilePath) },
        chunksIndexed: chunks.length,
      });
    } catch (error) {
      removeFileQuietly(req.file?.path);
      console.error('POST /api/documents/upload error:', error);
      res.status(500).json({ error: 'Unable to process and upload document.' });
    }
  },
);

app.get('/api/documents/:id/download', requireAuth, async (req: AuthRequest, res) => {
  try {
    const docId = String(req.params['id']);
    const [doc] = await db.select().from(documents).where(eq(documents.id, docId)).limit(1);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    if (
      req.dbUser!.role === 'STUDENT' &&
      doc.departmentId &&
      req.dbUser!.departmentId &&
      doc.departmentId !== req.dbUser!.departmentId
    ) {
      res.status(403).json({ error: 'You are not authorized to access this document.' });
      return;
    }

    if (doc.storedFilePath) {
      const safePath = resolveSafeUploadPath(doc.storedFilePath);
      if (safePath && fs.existsSync(safePath)) {
        res.download(safePath, doc.originalFileName);
        return;
      }
    }

    // For seeded / text-indexed documents, stream the indexed content cleanly
    const chunks = await db
      .select()
      .from(documentChunks)
      .where(eq(documentChunks.documentId, docId))
      .orderBy(asc(documentChunks.chunkIndex));
    const combined = `${doc.title}\n${'='.repeat(doc.title.length)}\n\n${chunks
      .map((c) => `[Page ${c.pageNumber}]\n${c.content}`)
      .join('\n\n')}`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${path.basename(doc.originalFileName).replace(/"/g, '')}"`,
    );
    res.send(combined);
  } catch (error) {
    console.error('GET /api/documents/:id/download error:', error);
    res.status(500).json({ error: 'Unable to download document.' });
  }
});

app.delete('/api/documents/:id', requireAuth, requireRole('FACULTY', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const docId = String(req.params['id']);
    const [existing] = await db.select().from(documents).where(eq(documents.id, docId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (req.dbUser!.role !== 'ADMIN' && existing.uploadedBy !== req.dbUser!.id) {
      res.status(403).json({ error: 'You can only remove resources you uploaded.' });
      return;
    }
    if (existing.storedFilePath) {
      const safePath = resolveSafeUploadPath(existing.storedFilePath);
      if (safePath) removeFileQuietly(safePath);
    }
    await db.delete(documents).where(eq(documents.id, docId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/documents/:id error:', error);
    res.status(500).json({ error: 'Unable to delete document.' });
  }
});

// ---------------------------------------------------------------------------
// CAMPUSGPT — Grounded AI Chat with Live Campus Context + RAG Citations
// ---------------------------------------------------------------------------
app.get('/api/chat/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: conversations.id,
        title: conversations.title,
        documentId: conversations.documentId,
        documentTitle: documents.title,
        createdAt: conversations.createdAt,
        updatedAt: conversations.updatedAt,
      })
      .from(conversations)
      .leftJoin(documents, eq(conversations.documentId, documents.id))
      .where(eq(conversations.userId, req.dbUser!.id))
      .orderBy(desc(conversations.updatedAt));

    res.json({ conversations: rows });
  } catch (error) {
    console.error('GET /api/chat/conversations error:', error);
    res.status(500).json({ error: 'Unable to load conversations.' });
  }
});

const createConvSchema = z.object({
  title: z.string().trim().min(1).max(120).default('New Conversation'),
  documentId: z.string().uuid().nullable().optional(),
});

app.post('/api/chat/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createConvSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid conversation parameters.' });
      return;
    }
    const [created] = await db
      .insert(conversations)
      .values({
        userId: req.dbUser!.id,
        title: parsed.data.title,
        documentId: parsed.data.documentId ?? null,
      })
      .returning();

    res.status(201).json({ conversation: created });
  } catch (error) {
    console.error('POST /api/chat/conversations error:', error);
    res.status(500).json({ error: 'Could not start a new conversation.' });
  }
});

app.delete('/api/chat/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = String(req.params['id']);
    await db
      .delete(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/chat/conversations/:id error:', error);
    res.status(500).json({ error: 'Could not delete conversation.' });
  }
});

app.get('/api/chat/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = String(req.params['id']);
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, req.dbUser!.id)))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const msgs = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, convId))
      .orderBy(asc(chatMessages.createdAt));
    res.json({ messages: msgs });
  } catch (error) {
    console.error('GET /api/chat/conversations/:id/messages error:', error);
    res.status(500).json({ error: 'Unable to load conversation messages.' });
  }
});

const sendMessageSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  documentId: z.string().uuid().nullable().optional(),
});

app.post('/api/chat/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const convId = String(req.params['id']);
    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid question.' });
      return;
    }

    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, user.id)))
      .limit(1);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const question = parsed.data.content;
    const scopedDocId = parsed.data.documentId ?? conv.documentId ?? null;

    // Fetch conversation history prior to adding the new turn
    const priorMessages = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, convId))
      .orderBy(asc(chatMessages.createdAt));

    // Persist user message immediately
    const [userMsg] = await db
      .insert(chatMessages)
      .values({
        conversationId: convId,
        role: 'user',
        content: question,
        sourcesJson: [],
      })
      .returning();

    // Update conversation title on first message
    if (priorMessages.length === 0) {
      const nextTitle = question.length > 48 ? `${question.slice(0, 48)}…` : question;
      await db
        .update(conversations)
        .set({ title: nextTitle, documentId: scopedDocId, updatedAt: new Date() })
        .where(eq(conversations.id, convId));
    } else {
      await db
        .update(conversations)
        .set({ updatedAt: new Date() })
        .where(eq(conversations.id, convId));
    }

    // Build authorized live campus context from PostgreSQL
    const [deptRow, activeAnnouncements, activeAssignments, deptTimetable] = await Promise.all([
      user.departmentId
        ? db.select().from(departments).where(eq(departments.id, user.departmentId)).limit(1)
        : Promise.resolve([]),
      db
        .select({
          title: announcements.title,
          body: announcements.body,
          priority: announcements.priority,
          createdAt: announcements.createdAt,
        })
        .from(announcements)
        .where(
          user.role === 'STUDENT' && user.departmentId
            ? or(isNull(announcements.departmentId), eq(announcements.departmentId, user.departmentId))
            : undefined,
        )
        .orderBy(desc(announcements.createdAt))
        .limit(6),
      db
        .select({
          title: assignments.title,
          courseCode: courses.code,
          dueDate: assignments.dueDate,
          maxMarks: assignments.maxMarks,
        })
        .from(assignments)
        .innerJoin(courses, eq(assignments.courseId, courses.id))
        .orderBy(asc(assignments.dueDate))
        .limit(6),
      user.departmentId
        ? db
            .select({
              dayOfWeek: timetable.dayOfWeek,
              startTime: timetable.startTime,
              endTime: timetable.endTime,
              room: timetable.room,
              instructorName: timetable.instructorName,
              courseCode: courses.code,
              courseName: courses.name,
              section: timetable.section,
            })
            .from(timetable)
            .innerJoin(courses, eq(timetable.courseId, courses.id))
            .where(
              and(
                eq(timetable.departmentId, user.departmentId),
                ...(user.role === 'STUDENT'
                  ? [
                      eq(timetable.semester, user.semester),
                      eq(timetable.section, (user.section || 'A').toUpperCase()),
                    ]
                  : []),
              ),
            )
            .orderBy(asc(timetable.dayOfWeek), asc(timetable.startTime))
            .limit(24)
        : Promise.resolve([]),
    ]);

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const todayName = dayNames[new Date().getDay()];

    const campusContext = [
      `Current User: ${user.fullName} | Role: ${user.role} | Department: ${deptRow[0]?.name || 'Unassigned'} | Semester: ${user.semester} | Section: ${user.section || 'A'} | Today is ${todayName}.`,
      '',
      'Timetable:',
      deptTimetable.length > 0
        ? deptTimetable
            .map(
              (t) =>
                `- ${dayNames[t.dayOfWeek]} ${t.startTime}–${t.endTime}: ${t.courseCode} (${t.courseName}) [Sec ${t.section}] in ${t.room}, Instructor: ${t.instructorName}`,
            )
            .join('\n')
        : '- No timetable entries assigned yet.',
      '',
      'Upcoming Assignments:',
      activeAssignments.length > 0
        ? activeAssignments
            .map(
              (a) =>
                `- [${a.courseCode}] ${a.title} (Due: ${new Date(a.dueDate).toDateString()}, Max Marks: ${a.maxMarks})`,
            )
            .join('\n')
        : '- No assignments currently available.',
      '',
      'Recent Announcements:',
      activeAnnouncements.length > 0
        ? activeAnnouncements
            .map((a) => `- [${a.priority}] ${a.title}: ${a.body}`)
            .join('\n')
        : '- No recent announcements.',
    ].join('\n');

    // Retrieve authorized RAG document chunks
    const authorizedChunks = await db
      .select({
        id: documentChunks.id,
        documentId: documentChunks.documentId,
        documentTitle: documents.title,
        pageNumber: documentChunks.pageNumber,
        chunkIndex: documentChunks.chunkIndex,
        content: documentChunks.content,
      })
      .from(documentChunks)
      .innerJoin(documents, eq(documentChunks.documentId, documents.id))
      .where(
        and(
          eq(documents.isApproved, true),
          scopedDocId ? eq(documents.id, scopedDocId) : undefined,
          user.role === 'STUDENT' && user.departmentId
            ? or(isNull(documents.departmentId), eq(documents.departmentId, user.departmentId))
            : undefined,
        ),
      );

    const topChunks = rankChunksByRelevance(question, authorizedChunks, 6);
    const documentContext = topChunks
      .map(
        (c, i) =>
          `[Excerpt ${i + 1}] Document: "${c.documentTitle}" | Page ${c.pageNumber}\n${c.content}`,
      )
      .join('\n\n');

    const answer = await generateCampusAnswer({
      question,
      history: priorMessages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
      campusContext,
      documentContext,
      userRole: user.role,
      userName: user.fullName || 'Campus User',
    });

    const citations: ChatSourceCitation[] = topChunks
      .filter((c) => c.score > 0)
      .slice(0, 4)
      .map((c) => ({
        documentId: c.documentId,
        documentTitle: c.documentTitle,
        pageNumber: c.pageNumber,
        excerpt: c.content.slice(0, 180) + (c.content.length > 180 ? '…' : ''),
        sourceType: 'document',
      }));

    const [assistantMsg] = await db
      .insert(chatMessages)
      .values({
        conversationId: convId,
        role: 'assistant',
        content: answer,
        sourcesJson: citations,
      })
      .returning();

    res.status(201).json({ userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (error) {
    console.error('POST /api/chat/conversations/:id/messages error:', error);
    const msg =
      error instanceof Error
        ? error.message
        : 'CAMPUSGPT could not generate a response. Please try again.';
    res.status(502).json({ error: msg });
  }
});

// ---------------------------------------------------------------------------
// Campus Issue Reporting
// ---------------------------------------------------------------------------
app.get('/api/issues', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select({
        id: issueReports.id,
        studentId: issueReports.studentId,
        studentName: users.fullName,
        studentEmail: users.email,
        title: issueReports.title,
        category: issueReports.category,
        location: issueReports.location,
        description: issueReports.description,
        attachmentName: issueReports.attachmentName,
        storedAttachmentPath: issueReports.storedAttachmentPath,
        status: issueReports.status,
        adminResponse: issueReports.adminResponse,
        createdAt: issueReports.createdAt,
        updatedAt: issueReports.updatedAt,
      })
      .from(issueReports)
      .innerJoin(users, eq(issueReports.studentId, users.id))
      .where(user.role === 'STUDENT' ? eq(issueReports.studentId, user.id) : undefined)
      .orderBy(desc(issueReports.createdAt));

    res.json({
      issues: rows.map((r) => ({
        ...r,
        hasAttachment: Boolean(r.storedAttachmentPath),
        storedAttachmentPath: undefined,
      })),
    });
  } catch (error) {
    console.error('GET /api/issues error:', error);
    res.status(500).json({ error: 'Unable to load campus issue reports.' });
  }
});

app.post('/api/issues', requireAuth, upload.single('attachment'), async (req: AuthRequest, res) => {
  try {
    const title = String(req.body['title'] || '').trim();
    const category = String(req.body['category'] || 'Other').trim();
    const location = String(req.body['location'] || '').trim().slice(0, 120);
    const description = String(req.body['description'] || '').trim();

    if (title.length < 3 || description.length < 10) {
      removeFileQuietly(req.file?.path);
      res.status(400).json({ error: 'Provide an issue title and detailed description.' });
      return;
    }

    const [created] = await db
      .insert(issueReports)
      .values({
        studentId: req.dbUser!.id,
        title,
        category,
        location,
        description,
        attachmentName: req.file?.originalname || '',
        storedAttachmentPath: req.file ? path.basename(req.file.path) : '',
        status: 'SUBMITTED',
      })
      .returning();

    const admins = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.role, 'ADMIN'), eq(users.role, 'FACULTY')));
    await createNotificationsForUsers(
      admins.map((a) => a.id),
      `Issue Reported: ${created.title}`,
      `${category}${location ? ` · ${location}` : ''} — submitted by ${req.dbUser!.fullName}.`,
      'ISSUE',
      '/app/issues',
    );
    await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'REPORTED', 'ISSUE', created.title);

    res.status(201).json({ issue: created });
  } catch (error) {
    removeFileQuietly(req.file?.path);
    console.error('POST /api/issues error:', error);
    res.status(500).json({ error: 'Unable to submit issue report.' });
  }
});

const updateIssueSchema = z.object({
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS', 'RESOLVED']),
  adminResponse: z.string().trim().max(1000).default(''),
});

app.patch('/api/issues/:id', requireAuth, requireRole('ADMIN', 'FACULTY'), async (req: AuthRequest, res) => {
  try {
    const parsed = updateIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid status value.' });
      return;
    }
    const issueId = String(req.params['id']);
    const [updated] = await db
      .update(issueReports)
      .set({
        status: parsed.data.status,
        adminResponse: parsed.data.adminResponse,
        updatedBy: req.dbUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(issueReports.id, issueId))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Issue report not found.' });
      return;
    }

    await createNotificationsForUsers(
      [updated.studentId],
      `Issue Update: ${updated.title}`,
      `Status changed to ${updated.status.replace(/_/g, ' ')}.${parsed.data.adminResponse ? ` Note: ${parsed.data.adminResponse}` : ''}`,
      'ISSUE',
      '/app/issues',
    );
    await logActivity(req.dbUser!.id, req.dbUser!.fullName, 'UPDATED', 'ISSUE', `${updated.title} -> ${updated.status}`);

    res.json({ issue: updated });
  } catch (error) {
    console.error('PATCH /api/issues/:id error:', error);
    res.status(500).json({ error: 'Could not update issue report.' });
  }
});

app.get('/api/issues/:id/attachment', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [issue] = await db
      .select()
      .from(issueReports)
      .where(eq(issueReports.id, String(req.params['id'])))
      .limit(1);
    if (!issue || !issue.storedAttachmentPath) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    if (req.dbUser!.role === 'STUDENT' && issue.studentId !== req.dbUser!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const safePath = resolveSafeUploadPath(issue.storedAttachmentPath);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Attachment file unavailable.' });
      return;
    }
    res.download(safePath, issue.attachmentName || 'attachment');
  } catch (error) {
    console.error('GET /api/issues/:id/attachment error:', error);
    res.status(500).json({ error: 'Could not download attachment.' });
  }
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('GET /api/notifications error:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, String(req.params['id'])), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/:id/read error:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/read-all error:', error);
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

// ---------------------------------------------------------------------------
// Admin User Management, Faculty Approvals & Activity Log
// ---------------------------------------------------------------------------
app.get('/api/admin/users', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const roleFilter = req.query['role'] ? String(req.query['role']) : undefined;
    const statusFilter = req.query['approvalStatus']
      ? String(req.query['approvalStatus'])
      : undefined;

    const conditions = [];
    if (roleFilter && roleFilter !== 'ALL') {
      conditions.push(eq(users.role, roleFilter));
    }
    if (statusFilter && statusFilter !== 'ALL') {
      conditions.push(eq(users.approvalStatus, statusFilter));
    }

    const rows = await db
      .select({
        user: users,
        departmentName: departments.name,
        departmentCode: departments.code,
      })
      .from(users)
      .leftJoin(departments, eq(users.departmentId, departments.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(users.createdAt));

    res.json({
      users: rows.map((r) => ({
        ...r.user,
        departmentName: r.departmentName ?? null,
        departmentCode: r.departmentCode ?? null,
      })),
    });
  } catch (error) {
    console.error('GET /api/admin/users error:', error);
    res.status(500).json({ error: 'Unable to load users.' });
  }
});

const adminUpdateUserSchema = z.object({
  role: z.enum(['STUDENT', 'FACULTY', 'ADMIN']).optional(),
  approvalStatus: z.enum(['APPROVED', 'PENDING', 'REJECTED']).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  semester: z.coerce.number().int().min(1).max(8).optional(),
});

app.patch('/api/admin/users/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = adminUpdateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user update fields.' });
      return;
    }

    const targetId = String(req.params['id']);
    const [existing] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Prevent removing the last admin accidentally
    if (existing.id === req.dbUser!.id && parsed.data.role && parsed.data.role !== 'ADMIN') {
      res.status(400).json({ error: 'You cannot demote your own active admin account.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.approvalStatus ? { approvalStatus: parsed.data.approvalStatus } : {}),
        ...(parsed.data.departmentId !== undefined ? { departmentId: parsed.data.departmentId } : {}),
        ...(parsed.data.semester ? { semester: parsed.data.semester } : {}),
        ...(parsed.data.approvalStatus === 'APPROVED' && parsed.data.role === 'FACULTY'
          ? { requestedRole: null }
          : {}),
        ...(parsed.data.approvalStatus === 'REJECTED' ? { requestedRole: null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId))
      .returning();

    if (parsed.data.approvalStatus === 'APPROVED' && parsed.data.role === 'FACULTY') {
      await createNotificationsForUsers(
        [targetId],
        'Faculty Access Approved',
        'An administrator has approved your faculty account. Refresh or visit Overview to access faculty tools.',
        'SYSTEM',
        '/app',
      );
    } else if (parsed.data.approvalStatus === 'REJECTED') {
      await createNotificationsForUsers(
        [targetId],
        'Faculty Access Request Reviewed',
        'Your request for faculty privileges was declined. Contact your department administrator for details.',
        'SYSTEM',
        '/app/profile',
      );
    }

    await logActivity(
      req.dbUser!.id,
      req.dbUser!.fullName,
      'UPDATED_ROLE',
      'USER',
      `${updated.fullName} (${updated.role}, ${updated.approvalStatus})`,
    );

    const profile = await getUserWithDepartment(targetId);
    res.json({ user: profile });
  } catch (error) {
    console.error('PATCH /api/admin/users/:id error:', error);
    res.status(500).json({ error: 'Unable to update user.' });
  }
});

app.get('/api/admin/activity', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(40);
    res.json({ logs: rows });
  } catch (error) {
    console.error('GET /api/admin/activity error:', error);
    res.status(500).json({ error: 'Unable to load activity log.' });
  }
});

// Safe error handler for multer upload errors
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `File upload error: ${err.message}` });
      return;
    }
    if (err && err.message && err.message.startsWith('Unsupported file type')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  },
);

// ---------------------------------------------------------------------------
// Mount Vite dev middleware or production static assets
// ---------------------------------------------------------------------------
async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAMPUSPULSE AI server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});

// Suppress unused import lint warning for uploadsDir
void uploadsDir;
