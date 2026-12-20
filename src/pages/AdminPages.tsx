import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Building2, Check, Plus, Trash2, UserCheck, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { ActivityLogItem, UserProfile, UserRole } from '../types';
import { formatDateTime, formatShortDate } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

// ---------------------------------------------------------------------------
// Admin: Manage Users
// ---------------------------------------------------------------------------
export const UsersAdminPage: React.FC = () => {
  const { showToast } = useToast();
  const { profile: me, departments } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = roleFilter !== 'ALL' ? `?role=${roleFilter}` : '';
      const res = await authFetch(`/api/admin/users${qs}`);
      if (!res.ok) throw new Error('Unable to load users.');
      const data = await res.json();
      setUsers(data.users ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error loading users.', 'error');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const updateUser = async (id: string, patch: Record<string, unknown>) => {
    try {
      const res = await authFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update user.');
      showToast('User account updated.', 'success');
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Manage Users</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Assign departments and manage Student, Faculty, and Administrator permissions.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0D121C] border border-[#1E293B] rounded-lg">
          {['ALL', 'STUDENT', 'FACULTY', 'ADMIN'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                roleFilter === r ? 'bg-[#1E293B] text-white' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {r === 'ALL' ? 'All' : r[0] + r.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={5} />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No matching users"
          description="Registered users matching this role filter will appear here."
        />
      ) : (
        <div className="surface-panel rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#0D121C] text-xs font-medium text-[#94A3B8]">
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">Department</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#182032]/40">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-white">{u.fullName}</p>
                    <p className="text-xs text-[#64748B]">{u.email}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <select
                      value={u.departmentId || ''}
                      onChange={(e) =>
                        updateUser(u.id, { departmentId: e.target.value || null })
                      }
                      className="h-8 px-2.5 rounded-md bg-[#080B11] border border-[#2C3A52] text-xs text-white"
                    >
                      <option value="">Unassigned</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-5 py-3.5">
                    <select
                      disabled={u.id === me?.id}
                      value={u.role}
                      onChange={(e) =>
                        updateUser(u.id, {
                          role: e.target.value as UserRole,
                          approvalStatus: 'APPROVED',
                        })
                      }
                      className="h-8 px-2.5 rounded-md bg-[#080B11] border border-[#2C3A52] text-xs text-white disabled:opacity-50"
                    >
                      <option value="STUDENT">Student</option>
                      <option value="FACULTY">Faculty</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                    {formatShortDate(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Admin: Faculty Approvals Queue
// ---------------------------------------------------------------------------
export const ApprovalsAdminPage: React.FC = () => {
  const { showToast } = useToast();
  const [pending, setPending] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/users?approvalStatus=PENDING');
      if (!res.ok) throw new Error('Unable to load pending requests.');
      const data = await res.json();
      setPending(data.users ?? []);
    } catch {
      showToast('Could not load approval requests.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleDecision = async (userId: string, approve: boolean) => {
    try {
      const res = await authFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: approve ? 'FACULTY' : 'STUDENT',
          approvalStatus: approve ? 'APPROVED' : 'REJECTED',
        }),
      });
      if (!res.ok) throw new Error('Action failed.');
      showToast(approve ? 'Faculty access approved.' : 'Request declined.', 'success');
      await loadPending();
    } catch {
      showToast('Could not update request.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-6 border-b border-[#1E293B]">
        <h2 className="font-display text-2xl font-bold text-white">Faculty Approvals</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          Verify Employee IDs before granting faculty uploading, grading, and announcement
          permissions.
        </p>
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={3} />
        </div>
      ) : pending.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="w-5 h-5" />}
          title="No pending faculty requests"
          description="When a user submits a faculty verification request from My Profile, it will appear here for review."
        />
      ) : (
        <div className="space-y-4">
          {pending.map((u) => (
            <div
              key={u.id}
              className="surface-panel rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="font-display text-base font-semibold text-white">{u.fullName}</p>
                <p className="text-sm text-[#94A3B8]">
                  {u.email} · Employee ID: <span className="font-mono text-white">{u.employeeId || 'N/A'}</span>
                </p>
                {u.bio && <p className="text-xs text-[#64748B] pt-1">{u.bio}</p>}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDecision(u.id, false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2C3A52] text-xs font-medium text-[#CBD5E1] hover:text-red-300 hover:border-red-500/40"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision(u.id, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-xs font-medium text-white"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve Faculty</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Admin: Departments Management
// ---------------------------------------------------------------------------
export const DepartmentsAdminPage: React.FC = () => {
  const { departments, refreshDepartments } = useAuth();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [headName, setHeadName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/departments', {
        method: 'POST',
        body: JSON.stringify({ code, name, headName, description }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create department.');
      setOpen(false);
      setCode('');
      setName('');
      setHeadName('');
      setDescription('');
      await refreshDepartments();
      showToast('Department added.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Creation failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await authFetch(`/api/departments/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      await refreshDepartments();
      showToast('Department removed.', 'info');
    } catch {
      showToast('Could not remove department.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Departments</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Organize academic departments powering timetables, announcements, and RAG access rules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Department</span>
        </button>
      </div>

      {departments.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-5 h-5" />}
          title="No departments configured"
          description="Create your first academic department to group courses and resources."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {departments.map((d) => (
            <div key={d.id} className="surface-panel rounded-xl p-6 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs text-[#38BDF8]">{d.code}</span>
                <button
                  type="button"
                  onClick={() => handleDelete(d.id)}
                  className="text-[#64748B] hover:text-red-400 transition-colors"
                  aria-label="Delete department"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <h3 className="font-display text-base font-semibold text-white">{d.name}</h3>
              {d.headName && <p className="text-xs text-[#CBD5E1]">Head: {d.headName}</p>}
              {d.description && <p className="text-sm text-[#94A3B8]">{d.description}</p>}
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Department">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Code</span>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ISE"
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white uppercase"
              />
            </label>
            <label className="block col-span-2 space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Department Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Information Science & Engineering"
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Head of Department</span>
            <input
              type="text"
              value={headName}
              onChange={(e) => setHeadName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Description</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            />
          </label>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {saving ? 'Adding…' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Admin: Activity Log
// ---------------------------------------------------------------------------
export const ActivityAdminPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch('/api/admin/activity')
      .then((res) => res.json())
      .then((data) => setLogs(data.logs ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="pb-6 border-b border-[#1E293B]">
        <h2 className="font-display text-2xl font-bold text-white">Platform Activity</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          Chronological audit log of campus announcements, uploads, role changes, and issue updates.
        </p>
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={6} />
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-5 h-5" />}
          title="No activity recorded yet"
          description="Actions performed by students, faculty, and admins will appear here."
        />
      ) : (
        <div className="surface-panel rounded-xl divide-y divide-[#1E293B]">
          {logs.map((log) => (
            <div key={log.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm text-white">{log.targetSummary}</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {log.actorName} · {log.action} · {log.targetType}
                </p>
              </div>
              <span className="text-xs font-mono text-[#64748B] tabular-nums shrink-0">
                {formatDateTime(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Settings Page (all roles)
// ---------------------------------------------------------------------------
export const SettingsPage: React.FC = () => {
  const { profile, signOut } = useAuth();

  return (
    <div className="max-w-3xl space-y-6">
      <div className="pb-6 border-b border-[#1E293B]">
        <h2 className="font-display text-2xl font-bold text-white">Settings</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          Review your workspace account details and session security controls.
        </p>
      </div>

      <section className="surface-panel rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-white">Account & Security</h3>
        <div className="divide-y divide-[#1E293B] text-sm">
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-[#94A3B8]">Signed-in Email</span>
            <span className="text-white">{profile?.email}</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-[#94A3B8]">Assigned Role</span>
            <span className="text-[#38BDF8] font-medium">{profile?.role}</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-[#94A3B8]">Authentication Provider</span>
            <span className="text-white">Google Sign-In</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-[#94A3B8]">AI Engine Routing</span>
            <span className="text-white">Server-side verified Gemini API</span>
          </div>
        </div>

        <div className="pt-3 flex justify-end">
          <button
            type="button"
            onClick={signOut}
            className="px-4 py-2 rounded-lg border border-red-500/40 text-sm font-medium text-red-300 hover:bg-red-500/10 transition-colors"
          >
            Sign out of this device
          </button>
        </div>
      </section>
    </div>
  );
};
