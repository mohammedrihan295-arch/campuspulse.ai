import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  FileText,
  Megaphone,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { authFetch } from '../lib/firebase';
import type {
  ActivityLogItem,
  AnnouncementItem,
  AssignmentItem,
  OverviewStats,
  TimetableEntry,
} from '../types';
import { DAY_NAMES, formatRelativeTime, formatShortDate } from '../utils/format';
import { SkeletonBlock } from '../components/ui/Skeleton';

export const OverviewPage: React.FC = () => {
  const { profile } = useAuth();
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [todayClasses, setTodayClasses] = useState<TimetableEntry[]>([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState<AnnouncementItem[]>([]);
  const [upcomingAssignments, setUpcomingAssignments] = useState<AssignmentItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let mounted = true;

    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const day = new Date().getDay();
        const requests: Promise<Response>[] = [
          authFetch('/api/overview'),
          authFetch(`/api/timetable?dayOfWeek=${day}`),
          authFetch('/api/announcements'),
          authFetch('/api/assignments'),
        ];
        if (profile.role === 'ADMIN') {
          requests.push(authFetch('/api/admin/activity'));
        }

        const results = await Promise.all(requests);
        const [ovRes, ttRes, anRes, asRes, actRes] = results;

        if (!ovRes.ok) throw new Error('Could not load dashboard metrics.');
        const ovData = await ovRes.json();
        const ttData = ttRes.ok ? await ttRes.json() : { timetable: [] };
        const anData = anRes.ok ? await anRes.json() : { announcements: [] };
        const asData = asRes.ok ? await asRes.json() : { assignments: [] };
        const actData = actRes && actRes.ok ? await actRes.json() : { logs: [] };

        if (mounted) {
          setStats(ovData.stats);
          setTodayClasses(ttData.timetable ?? []);
          setRecentAnnouncements((anData.announcements ?? []).slice(0, 4));
          setUpcomingAssignments((asData.assignments ?? []).slice(0, 4));
          setActivityLogs((actData.logs ?? []).slice(0, 6));
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unable to load overview.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadAll();
    return () => {
      mounted = false;
    };
  }, [profile]);

  if (!profile) return null;

  const isAdmin = profile.role === 'ADMIN';
  const isFaculty = profile.role === 'FACULTY';
  const todayName = DAY_NAMES[new Date().getDay()];

  const metrics = isAdmin
    ? [
        { label: 'Total Students', value: stats?.totalStudents ?? 0, to: '/app/users' },
        { label: 'Approved Faculty', value: stats?.totalFaculty ?? 0, to: '/app/users' },
        {
          label: 'Pending Approvals',
          value: stats?.pendingFacultyApprovals ?? 0,
          to: '/app/approvals',
        },
        { label: 'Open Issue Reports', value: stats?.openIssues ?? 0, to: '/app/issues' },
      ]
    : isFaculty
      ? [
          {
            label: 'Published Notices',
            value: stats?.totalAnnouncements ?? 0,
            to: '/app/announcements',
          },
          { label: 'Active Assignments', value: stats?.totalAssignments ?? 0, to: '/app/assignments' },
          { label: 'Indexed Documents', value: stats?.totalDocuments ?? 0, to: '/app/resources' },
          { label: 'Open Issue Reports', value: stats?.openIssues ?? 0, to: '/app/issues' },
        ]
      : [
          { label: 'Unread Notices', value: stats?.unreadAnnouncements ?? 0, to: '/app/announcements' },
          { label: 'Pending Assignments', value: stats?.pendingAssignments ?? 0, to: '/app/assignments' },
          { label: 'Academic Resources', value: stats?.totalDocuments ?? 0, to: '/app/resources' },
          { label: 'Unread Notifications', value: stats?.unreadNotifications ?? 0, to: '/app/notifications' },
        ];

  return (
    <div className="space-y-8">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <p className="text-sm text-[#94A3B8]">
            {todayName}
            <span className="mx-2 text-[#475569]">·</span>
            <span>{profile.departmentName || 'Department Unassigned'}</span>
            {profile.role === 'STUDENT' && (
              <>
                <span className="mx-2 text-[#475569]">·</span>
                <span className="tabular-nums">
                  Semester {profile.semester} · Section {profile.section || 'A'}
                </span>
              </>
            )}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1.5">
            Welcome back, {(profile.fullName || 'User').split(' ')[0]}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/app/campusgpt"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Open CAMPUSGPT</span>
          </Link>
          {isFaculty || isAdmin ? (
            <>
              <Link
                to="/app/timetable"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#2C3A52] text-[#E2E8F0] hover:bg-[#121826] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Calendar className="w-4 h-4" />
                <span>Manage Timetables</span>
              </Link>
              <Link
                to="/app/resources"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#2C3A52] text-[#E2E8F0] hover:bg-[#121826] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4" />
                <span>Upload Notes</span>
              </Link>
            </>
          ) : (
            <Link
              to="/app/issues"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#2C3A52] text-[#E2E8F0] hover:bg-[#121826] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Report an Issue</span>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <Link
            key={m.label}
            to={m.to}
            className="surface-panel rounded-xl p-5 hover:border-[#2C3A52] transition-colors block"
          >
            <p className="text-xs font-medium text-[#94A3B8]">{m.label}</p>
            {loading ? (
              <SkeletonBlock className="h-8 w-16 mt-3" />
            ) : (
              <p className="font-mono text-3xl font-medium text-white tabular-nums mt-2">
                {m.value}
              </p>
            )}
          </Link>
        ))}
      </div>

      {/* Main Content Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Recent Announcements */}
          <section className="surface-panel rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
              <div className="flex items-center gap-2.5">
                <Megaphone className="w-4 h-4 text-[#38BDF8]" />
                <h3 className="font-display text-base font-semibold text-white">
                  Recent Announcements
                </h3>
              </div>
              <Link
                to="/app/announcements"
                className="text-xs font-medium text-[#38BDF8] hover:text-white transition-colors whitespace-nowrap"
              >
                View all
              </Link>
            </div>

            {loading ? (
              <div className="space-y-4 pt-4">
                <SkeletonBlock className="h-14" />
                <SkeletonBlock className="h-14" />
              </div>
            ) : recentAnnouncements.length === 0 ? (
              <p className="text-sm text-[#94A3B8] py-8 text-center">
                No announcements published yet.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]">
                {recentAnnouncements.map((ann) => (
                  <Link
                    key={ann.id}
                    to="/app/announcements"
                    className="block py-4 hover:bg-[#182032]/40 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#64748B] mb-1">
                      <span
                        className={
                          ann.priority === 'URGENT'
                            ? 'text-red-400 font-medium'
                            : ann.priority === 'IMPORTANT'
                              ? 'text-amber-400 font-medium'
                              : 'text-[#94A3B8]'
                        }
                      >
                        {ann.priority === 'URGENT'
                          ? 'Urgent'
                          : ann.priority === 'IMPORTANT'
                            ? 'Important'
                            : 'Notice'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ann.departmentName || 'Campus-wide'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeTime(ann.createdAt)}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-white">{ann.title}</h4>
                    <p className="text-sm text-[#94A3B8] line-clamp-2 mt-1">{ann.body}</p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Assignments */}
          <section className="surface-panel rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-[#38BDF8]" />
                <h3 className="font-display text-base font-semibold text-white">
                  Upcoming Assignments
                </h3>
              </div>
              <Link
                to="/app/assignments"
                className="text-xs font-medium text-[#38BDF8] hover:text-white transition-colors whitespace-nowrap"
              >
                Manage
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3 pt-4">
                <SkeletonBlock className="h-12" />
                <SkeletonBlock className="h-12" />
              </div>
            ) : upcomingAssignments.length === 0 ? (
              <p className="text-sm text-[#94A3B8] py-8 text-center">
                No active assignments at the moment.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]">
                {upcomingAssignments.map((a) => (
                  <Link
                    key={a.id}
                    to="/app/assignments"
                    className="flex items-center justify-between gap-4 py-3.5 hover:bg-[#182032]/40 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{a.title}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5 tabular-nums">
                        {a.courseCode} · Due {formatShortDate(a.dueDate)} · {a.maxMarks} marks
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#94A3B8] shrink-0">
                      {profile.role === 'STUDENT'
                        ? a.mySubmission
                          ? a.mySubmission.status === 'GRADED'
                            ? `Graded (${a.mySubmission.marks}/${a.maxMarks})`
                            : 'Submitted'
                          : 'Pending'
                        : `${a.submissionCount ?? 0} submitted`}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Today's Timetable or Admin Activity */}
          {isAdmin ? (
            <section className="surface-panel rounded-xl p-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
                <h3 className="font-display text-base font-semibold text-white">
                  Recent Activity
                </h3>
                <Link
                  to="/app/activity"
                  className="text-xs font-medium text-[#38BDF8] hover:text-white transition-colors"
                >
                  Full log
                </Link>
              </div>
              {loading ? (
                <div className="space-y-3 pt-4">
                  <SkeletonBlock className="h-10" />
                  <SkeletonBlock className="h-10" />
                </div>
              ) : activityLogs.length === 0 ? (
                <p className="text-sm text-[#94A3B8] py-8 text-center">No recent events logged.</p>
              ) : (
                <div className="divide-y divide-[#1E293B]">
                  {activityLogs.map((log) => (
                    <div key={log.id} className="py-3">
                      <p className="text-sm text-[#E2E8F0] leading-snug">{log.targetSummary}</p>
                      <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                        {log.actorName} · {formatRelativeTime(log.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section className="surface-panel rounded-xl p-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-[#38BDF8]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Today’s Timetable ({todayName})
                  </h3>
                </div>
                <Link
                  to="/app/timetable"
                  className="text-xs font-medium text-[#38BDF8] hover:text-white transition-colors"
                >
                  Full week
                </Link>
              </div>

              {loading ? (
                <div className="space-y-3 pt-4">
                  <SkeletonBlock className="h-12" />
                  <SkeletonBlock className="h-12" />
                </div>
              ) : todayClasses.length === 0 ? (
                <p className="text-sm text-[#94A3B8] py-8 text-center">
                  No classes scheduled for {todayName}.
                </p>
              ) : (
                <div className="divide-y divide-[#1E293B]">
                  {todayClasses.map((slot) => (
                    <div key={slot.id} className="py-3.5 flex items-start gap-4">
                      <div className="font-mono text-xs text-[#38BDF8] tabular-nums shrink-0 pt-0.5 w-24">
                        {slot.startTime}–{slot.endTime}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {slot.courseCode} · {slot.courseName}
                        </p>
                        <p className="text-xs text-[#94A3B8] mt-0.5">
                          {slot.room} · {slot.instructorName}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* CAMPUSGPT Quick Launch Panel */}
          <section className="rounded-xl border border-[#2C3A52] bg-gradient-to-br from-[#121A2E] via-[#101626] to-[#0D121C] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#8B5CF6]">
              <MessageSquare className="w-4 h-4" />
              <span className="text-xs font-medium">CAMPUSGPT Assistant</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-white">
              Ask questions across your timetable and uploaded PDFs
            </h3>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Get cited answers drawn directly from approved course notes, attendance
              guidelines, announcements, and assignments.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              {[
                'What assignments are due soon?',
                'What is the minimum attendance requirement?',
                'Summarize Unit 1 Python notes.',
              ].map((q) => (
                <Link
                  key={q}
                  to={`/app/campusgpt?q=${encodeURIComponent(q)}`}
                  className="flex items-center justify-between gap-2 text-left text-xs text-[#CBD5E1] hover:text-white py-2.5 px-3 rounded-lg bg-[#080B11]/60 border border-[#1E293B] hover:border-[#3B82F6]/50 transition-colors"
                >
                  <span className="truncate">{q}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#64748B]" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
