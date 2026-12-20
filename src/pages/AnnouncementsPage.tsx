import React, { useCallback, useEffect, useState } from 'react';
import { Check, Megaphone, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { AnnouncementItem, AnnouncementPriority } from '../types';
import { formatDateTime } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export const AnnouncementsPage: React.FC = () => {
  const { profile, departments } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementItem | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('NORMAL');
  const [submitting, setSubmitting] = useState(false);

  const canPublish = profile?.role === 'FACULTY' || profile?.role === 'ADMIN';

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await authFetch('/api/announcements');
      if (!res.ok) throw new Error('Failed to load announcements.');
      const data = await res.json();
      setItems(data.announcements ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load notices.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAnnouncements();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadAnnouncements();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadAnnouncements]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await authFetch('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          body,
          departmentId: departmentId || null,
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not publish announcement.');
      setTitle('');
      setBody('');
      setDepartmentId('');
      setPriority('NORMAL');
      setCreateOpen(false);
      showToast('Announcement published and recipients notified.', 'success');
      await loadAnnouncements();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await authFetch(`/api/announcements/${id}/read`, { method: 'POST' });
      setItems((prev) => prev.map((a) => (a.id === id ? { ...a, isRead: true } : a)));
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/announcements/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete announcement.');
      showToast('Announcement deleted.', 'info');
      setDeleteTarget(null);
      await loadAnnouncements();
    } catch {
      showToast('Delete failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered =
    priorityFilter === 'ALL' ? items : items.filter((a) => a.priority === priorityFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Announcements</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Live campus circulars and department notices synced automatically.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadAnnouncements}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#2C3A52] text-sm text-[#CBD5E1] hover:text-white hover:bg-[#121826] transition-colors"
            aria-label="Refresh announcements"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          {canPublish && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Announcement</span>
            </button>
          )}
        </div>
      </div>

      {/* Priority segmented control */}
      <div className="flex items-center gap-1 p-1 bg-[#0D121C] border border-[#1E293B] rounded-lg w-fit">
        {['ALL', 'URGENT', 'IMPORTANT', 'NORMAL'].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPriorityFilter(p)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              priorityFilter === p ? 'bg-[#1E293B] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {p === 'ALL' ? 'All' : p[0] + p.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={4} />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="w-5 h-5" />}
          title="No announcements found"
          description="Published circulars matching your filter will appear here in real time."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const canDelete =
              profile?.role === 'ADMIN' || item.authorId === profile?.id;
            return (
              <article
                key={item.id}
                className="surface-panel rounded-xl p-6 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-[#94A3B8]">
                    <span
                      className={`font-medium ${
                        item.priority === 'URGENT'
                          ? 'text-red-400'
                          : item.priority === 'IMPORTANT'
                            ? 'text-amber-400'
                            : 'text-[#38BDF8]'
                      }`}
                    >
                      {item.priority === 'URGENT'
                        ? 'Urgent'
                        : item.priority === 'IMPORTANT'
                          ? 'Important'
                          : 'General'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.departmentName || 'All Departments'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(item.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    {!item.isRead ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-white transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark read</span>
                      </button>
                    ) : (
                      <span className="text-xs text-[#64748B]">Read</span>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="text-[#64748B] hover:text-red-400 transition-colors"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-line">
                  {item.body}
                </p>
                {item.attachmentName && (
                  <p className="text-xs font-mono text-[#64748B] pt-1">
                    Reference: {item.attachmentName}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Publish Announcement">
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Title</span>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Lab Viva Schedule for Semester 1"
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Audience</span>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                <option value="">All Departments (Campus-wide)</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                <option value="NORMAL">Normal</option>
                <option value="IMPORTANT">Important</option>
                <option value="URGENT">Urgent</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Message</span>
            <textarea
              required
              minLength={10}
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the announcement details clearly with dates, venue, or instructions."
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete announcement?"
        message={`This will permanently remove "${deleteTarget?.title}".`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
      />
    </div>
  );
};
