import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { NotificationItem } from '../types';
import { formatRelativeTime } from '../utils/format';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export const NotificationsPage: React.FC = () => {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await authFetch('/api/notifications');
      if (!res.ok) throw new Error('Unable to load notifications.');
      const data = await res.json();
      setItems(data.notifications ?? []);
    } catch {
      showToast('Could not load notifications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (id: string) => {
    try {
      await authFetch(`/api/notifications/${id}/read`, { method: 'POST' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await authFetch('/api/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      showToast('All notifications marked as read.', 'success');
    } catch {
      showToast('Unable to update notifications.', 'error');
    }
  };

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Notifications</h2>
          <p className="text-sm text-[#94A3B8] mt-1 tabular-nums">
            {unreadCount} unread updates across announcements, assignments, resources, and issues.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#2C3A52] text-sm text-[#CBD5E1] hover:text-white hover:bg-[#121826] transition-colors"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={5} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" />}
          title="All caught up"
          description="Updates about new circulars, assignment deadlines, uploaded notes, and issue status changes will arrive here."
        />
      ) : (
        <div className="surface-panel rounded-xl divide-y divide-[#1E293B]">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex items-start justify-between gap-4 ${
                n.isRead ? 'opacity-75' : 'bg-[#151E30]/60'
              }`}
            >
              <Link
                to={n.linkPath || '/app'}
                onClick={() => {
                  if (!n.isRead) markRead(n.id);
                }}
                className="min-w-0 flex-1 space-y-1"
              >
                <div className="flex items-center gap-2 text-xs text-[#64748B]">
                  <span className={n.isRead ? 'text-[#94A3B8]' : 'text-[#38BDF8] font-medium'}>
                    {n.type}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatRelativeTime(n.createdAt)}</span>
                </div>
                <p className="text-sm font-semibold text-white">{n.title}</p>
                <p className="text-sm text-[#94A3B8]">{n.body}</p>
              </Link>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="text-xs text-[#38BDF8] hover:text-white shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
