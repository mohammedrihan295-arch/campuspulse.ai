import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardLayout } from './layouts/DashboardLayout';
import { OverviewPage } from './pages/OverviewPage';
import { ProfilePage } from './pages/ProfilePage';
import { TimetablePage } from './pages/TimetablePage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { AssignmentsPage } from './pages/AssignmentsPage';
import { SubmissionsPage } from './pages/SubmissionsPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { CampusGptPage } from './pages/CampusGptPage';
import { IssuesPage } from './pages/IssuesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import {
  ActivityAdminPage,
  ApprovalsAdminPage,
  DepartmentsAdminPage,
  SettingsPage,
  UsersAdminPage,
} from './pages/AdminPages';
import type { UserRole } from './types';

const FullScreenLoader: React.FC = () => (
  <div className="min-h-screen bg-[#080B11] flex items-center justify-center">
    <div className="text-center space-y-3">
      <p className="font-display text-lg font-bold tracking-tight text-white">CAMPUSPULSE AI</p>
      <p className="text-sm text-[#94A3B8]">Loading your workspace…</p>
    </div>
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode; allowedRoles?: UserRole[] }> = ({
  children,
  allowedRoles,
}) => {
  const { profile, loading } = useAuth();

  if (loading) return <FullScreenLoader />;
  if (!profile) return <Navigate to="/login" replace />;

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<OverviewPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="timetable" element={<TimetablePage />} />
              <Route path="announcements" element={<AnnouncementsPage />} />
              <Route path="assignments" element={<AssignmentsPage />} />
              <Route path="resources" element={<ResourcesPage />} />
              <Route path="campusgpt" element={<CampusGptPage />} />
              <Route path="issues" element={<IssuesPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<SettingsPage />} />

              {/* Faculty & Admin routes */}
              <Route
                path="submissions"
                element={
                  <ProtectedRoute allowedRoles={['FACULTY', 'ADMIN']}>
                    <SubmissionsPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin-only routes */}
              <Route
                path="users"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <UsersAdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="approvals"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <ApprovalsAdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="departments"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <DepartmentsAdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="activity"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <ActivityAdminPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
