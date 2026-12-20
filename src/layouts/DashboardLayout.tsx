import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Settings,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { authFetch } from '../lib/firebase';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  badge?: number;
}

export const DashboardLayout: React.FC = () => {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState(0);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Lightweight live sync every 15s while tab is visible (for realtime notifications & approvals)
  useEffect(() => {
    if (!profile) return;
    let active = true;

    const loadCounters = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await authFetch('/api/overview');
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.stats) {
          setUnreadNotifications(data.stats.unreadNotifications ?? 0);
          setPendingApprovals(data.stats.pendingFacultyApprovals ?? 0);
        }
      } catch {
        // ignore transient errors
      }
    };

    loadCounters();
    const timer = window.setInterval(loadCounters, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [profile, location.pathname]);

  if (!profile) return null;

  const role = profile.role;

  const studentNav: NavItem[] = [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/profile', label: 'My Profile', icon: User },
    { to: '/app/timetable', label: 'Timetable', icon: Calendar },
    { to: '/app/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/app/assignments', label: 'Assignments', icon: FileText },
    { to: '/app/resources', label: 'Academic Resources', icon: BookOpen },
    { to: '/app/campusgpt', label: 'CAMPUSGPT', icon: MessageSquare },
    { to: '/app/issues', label: 'Report an Issue', icon: AlertTriangle },
    {
      to: '/app/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications,
    },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ];

  const facultyNav: NavItem[] = [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/profile', label: 'My Profile', icon: User },
    { to: '/app/timetable', label: 'Timetable', icon: Calendar },
    { to: '/app/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/app/resources', label: 'Upload Resources', icon: BookOpen },
    { to: '/app/assignments', label: 'Manage Assignments', icon: FileText },
    { to: '/app/submissions', label: 'Student Submissions', icon: ClipboardCheck },
    { to: '/app/campusgpt', label: 'CAMPUSGPT', icon: MessageSquare },
    { to: '/app/issues', label: 'Issue Reports', icon: AlertTriangle },
    {
      to: '/app/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications,
    },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ];

  const adminNav: NavItem[] = [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/app/users', label: 'Manage Users', icon: Users },
    {
      to: '/app/approvals',
      label: 'Faculty Approvals',
      icon: UserCheck,
      badge: pendingApprovals,
    },
    { to: '/app/departments', label: 'Departments', icon: Building2 },
    { to: '/app/timetable', label: 'Timetable', icon: Calendar },
    { to: '/app/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/app/resources', label: 'Academic Resources', icon: BookOpen },
    { to: '/app/assignments', label: 'Assignments', icon: FileText },
    { to: '/app/issues', label: 'Issue Reports', icon: AlertTriangle },
    { to: '/app/campusgpt', label: 'CAMPUSGPT', icon: MessageSquare },
    { to: '/app/activity', label: 'Activity', icon: Activity },
    {
      to: '/app/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications,
    },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ];

  const navItems = role === 'ADMIN' ? adminNav : role === 'FACULTY' ? facultyNav : studentNav;

  const pageLabel =
    navItems.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    )?.label || 'Workspace';

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const roleLabel =
    role === 'ADMIN' ? 'Administrator' : role === 'FACULTY' ? 'Faculty' : 'Student';

  const initials = (profile.fullName || profile.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');

  return (
    <div className="min-h-screen bg-[#080B11] text-[#F8FAFC] flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0D121C] border-r border-[#1E293B] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#1E293B] flex items-center justify-between">
          <Link
            to="/app"
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            CAMPUSPULSE AI
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#94A3B8] hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#182235] text-white'
                      : 'text-[#94A3B8] hover:text-white hover:bg-[#121826]'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#38BDF8] shrink-0">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#1E293B]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[#94A3B8] hover:text-red-300 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-[#1E293B] bg-[#080B11]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#121826]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline whitespace-nowrap">{roleLabel}</span>
              <span className="text-[#475569] hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-display font-semibold text-white truncate">{pageLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <Link
              to="/app/campusgpt"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Ask CAMPUSGPT</span>
            </Link>

            <Link
              to="/app/notifications"
              className="relative p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#121826] transition-colors"
              aria-label={`Notifications (${unreadNotifications} unread)`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#38BDF8]" />
              )}
            </Link>

            <Link
              to="/app/profile"
              className="flex items-center gap-2.5 pl-2 border-l border-[#1E293B]"
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-[#2C3A52]"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#182235] border border-[#2C3A52] flex items-center justify-center text-xs font-semibold text-white">
                  {initials}
                </div>
              )}
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-medium text-white max-w-[140px] truncate">
                  {profile.fullName || 'Campus User'}
                </p>
                <p className="text-[11px] text-[#64748B] truncate max-w-[140px]">
                  {profile.departmentCode || roleLabel}
                </p>
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
