export type UserRole = 'STUDENT' | 'FACULTY' | 'ADMIN';
export type ApprovalStatus = 'APPROVED' | 'PENDING' | 'REJECTED';
export type IssueStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'IN_PROGRESS' | 'RESOLVED';
export type AnnouncementPriority = 'NORMAL' | 'IMPORTANT' | 'URGENT';

export interface Department {
  id: string;
  code: string;
  name: string;
  headName: string;
  description: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  requestedRole: string | null;
  departmentId: string | null;
  departmentName?: string | null;
  departmentCode?: string | null;
  semester: number;
  section: string;
  rollNumber: string;
  employeeId: string;
  phone: string;
  bio: string;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  departmentId: string;
  departmentName?: string;
  departmentCode?: string;
  semester: number;
  facultyId: string | null;
  facultyName?: string | null;
  credits: number;
}

export interface TimetableEntry {
  id: string;
  departmentId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  semester: number;
  section: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  instructorName: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  departmentId: string | null;
  departmentName?: string | null;
  semester: number | null;
  priority: AnnouncementPriority;
  attachmentName: string;
  isRead: boolean;
  createdAt: string;
}

export interface AssignmentItem {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  departmentId: string;
  semester: number;
  title: string;
  instructions: string;
  dueDate: string;
  maxMarks: number;
  createdBy: string;
  creatorName: string;
  submissionCount?: number;
  mySubmission?: SubmissionItem | null;
  createdAt: string;
}

export interface SubmissionItem {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  rollNumber?: string;
  notes: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  status: string;
  marks: number | null;
  feedback: string;
  submittedAt: string;
}

export interface CampusDocument {
  id: string;
  title: string;
  description: string;
  courseId: string | null;
  courseCode?: string | null;
  departmentId: string | null;
  departmentName?: string | null;
  semester: number;
  subject: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  pageCount: number;
  chunkCount: number;
  uploadedBy: string;
  uploaderName: string;
  hasFile: boolean;
  isApproved: boolean;
  createdAt: string;
}

export interface ChatCitation {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  excerpt: string;
  sourceType: 'document' | 'campus_data';
}

export interface ChatConversation {
  id: string;
  title: string;
  documentId: string | null;
  documentTitle?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  sourcesJson: ChatCitation[];
  createdAt: string;
}

export interface IssueReport {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  title: string;
  category: string;
  location: string;
  description: string;
  attachmentName: string;
  hasAttachment: boolean;
  status: IssueStatus;
  adminResponse: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  linkPath: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetSummary: string;
  createdAt: string;
}

export interface OverviewStats {
  totalStudents: number;
  totalFaculty: number;
  pendingFacultyApprovals: number;
  totalAnnouncements: number;
  unreadAnnouncements: number;
  totalAssignments: number;
  pendingAssignments: number;
  totalDocuments: number;
  openIssues: number;
  unreadNotifications: number;
}
