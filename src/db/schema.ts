import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const departments = pgTable('departments', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  headName: text('head_name').notNull().default(''),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    role: text('role').notNull().default('STUDENT'), // STUDENT | FACULTY | ADMIN
    approvalStatus: text('approval_status').notNull().default('APPROVED'), // APPROVED | PENDING | REJECTED
    requestedRole: text('requested_role'), // null | FACULTY
    departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
    semester: integer('semester').notNull().default(1),
    section: text('section').notNull().default('A'),
    rollNumber: text('roll_number').notNull().default(''),
    employeeId: text('employee_id').notNull().default(''),
    phone: text('phone').notNull().default(''),
    bio: text('bio').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_role').on(table.role),
    index('idx_users_dept').on(table.departmentId),
  ],
);

export const courses = pgTable(
  'courses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    departmentId: uuid('department_id')
      .notNull()
      .references(() => departments.id, { onDelete: 'cascade' }),
    semester: integer('semester').notNull().default(1),
    facultyId: uuid('faculty_id').references(() => users.id, { onDelete: 'set null' }),
    credits: integer('credits').notNull().default(3),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_courses_dept_sem').on(table.departmentId, table.semester)],
);

export const timetable = pgTable(
  'timetable',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    departmentId: uuid('department_id')
      .notNull()
      .references(() => departments.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    semester: integer('semester').notNull().default(1),
    section: text('section').notNull().default('A'),
    dayOfWeek: integer('day_of_week').notNull(), // 0 = Sun, 1 = Mon ... 6 = Sat
    startTime: text('start_time').notNull(), // "09:00"
    endTime: text('end_time').notNull(), // "10:00"
    room: text('room').notNull(),
    instructorName: text('instructor_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_timetable_dept_sem_day').on(table.departmentId, table.semester, table.dayOfWeek)],
);

export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
    semester: integer('semester'),
    priority: text('priority').notNull().default('NORMAL'), // NORMAL | IMPORTANT | URGENT
    attachmentName: text('attachment_name').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_announcements_created').on(table.createdAt)],
);

export const announcementReads = pgTable(
  'announcement_reads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    announcementId: uuid('announcement_id')
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_announcement_read_user').on(table.announcementId, table.userId),
  ],
);

export const assignments = pgTable(
  'assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    instructions: text('instructions').notNull(),
    dueDate: timestamp('due_date').notNull(),
    maxMarks: integer('max_marks').notNull().default(100),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_assignments_course_due').on(table.courseId, table.dueDate)],
);

export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notes: text('notes').notNull().default(''),
    fileName: text('file_name').notNull().default(''),
    storedFilePath: text('stored_file_path').notNull().default(''),
    mimeType: text('mime_type').notNull().default(''),
    fileSize: integer('file_size').notNull().default(0),
    status: text('status').notNull().default('SUBMITTED'), // SUBMITTED | GRADED | LATE
    marks: integer('marks'),
    feedback: text('feedback').notNull().default(''),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_submission_assignment_student').on(table.assignmentId, table.studentId),
  ],
);

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'set null' }),
    departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
    semester: integer('semester').notNull().default(1),
    subject: text('subject').notNull().default('General'),
    originalFileName: text('original_file_name').notNull(),
    storedFilePath: text('stored_file_path').notNull().default(''),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    fileSize: integer('file_size').notNull().default(0),
    pageCount: integer('page_count').notNull().default(1),
    chunkCount: integer('chunk_count').notNull().default(0),
    uploadedBy: uuid('uploaded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isApproved: boolean('is_approved').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_documents_dept_sem').on(table.departmentId, table.semester)],
);

export const documentChunks = pgTable(
  'document_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    pageNumber: integer('page_number').notNull().default(1),
    chunkIndex: integer('chunk_index').notNull().default(0),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_doc_chunks_document').on(table.documentId)],
);

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('New Conversation'),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_conversations_user').on(table.userId)],
);

export interface ChatSourceCitation {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  excerpt: string;
  sourceType: 'document' | 'campus_data';
}

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // user | assistant
    content: text('content').notNull(),
    sourcesJson: jsonb('sources_json').$type<ChatSourceCitation[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_chat_messages_conv').on(table.conversationId)],
);

export const issueReports = pgTable(
  'issue_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    location: text('location').notNull().default(''),
    description: text('description').notNull(),
    attachmentName: text('attachment_name').notNull().default(''),
    storedAttachmentPath: text('stored_attachment_path').notNull().default(''),
    status: text('status').notNull().default('SUBMITTED'), // SUBMITTED | UNDER_REVIEW | IN_PROGRESS | RESOLVED
    adminResponse: text('admin_response').notNull().default(''),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_issues_student_status').on(table.studentId, table.status)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    type: text('type').notNull().default('INFO'), // ANNOUNCEMENT | ASSIGNMENT | RESOURCE | ISSUE | SYSTEM
    linkPath: text('link_path').notNull().default('/app'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user_read').on(table.userId, table.isRead)],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull().default('System'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetSummary: text('target_summary').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_activity_created').on(table.createdAt)],
);
