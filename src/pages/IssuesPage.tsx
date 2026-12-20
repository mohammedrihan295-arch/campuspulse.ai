import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { IssueReport, IssueStatus } from '../types';
import { formatDateTime, formatIssueStatus } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

const CATEGORIES = [
  'Classroom Maintenance',
  'Laboratory Equipment',
  'Library Facilities',
  'Internet Connectivity',
  'Cleanliness',
  'Other',
];

const STATUS_ORDER: IssueStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'IN_PROGRESS',
  'RESOLVED',
];

export const IssuesPage: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<IssueReport | null>(null);
  const [nextStatus, setNextStatus] = useState<IssueStatus>('UNDER_REVIEW');
  const [adminResponse, setAdminResponse] = useState('');

  const canReview = profile?.role === 'ADMIN' || profile?.role === 'FACULTY';

  const loadIssues = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/issues');
      if (!res.ok) throw new Error('Unable to load issue reports.');
      const data = await res.json();
      setIssues(data.issues ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error loading issues.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const handleSubmitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('category', category);
      formData.append('location', location);
      formData.append('description', description);
      if (attachment) formData.append('attachment', attachment);

      const res = await authFetch('/api/issues', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not report issue.');
      setCreateOpen(false);
      setTitle('');
      setLocation('');
      setDescription('');
      setAttachment(null);
      showToast('Issue report submitted successfully.', 'success');
      await loadIssues();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/issues/${reviewTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, adminResponse }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update issue.');
      setReviewTarget(null);
      showToast('Issue status updated and student notified.', 'success');
      await loadIssues();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadAttachment = async (issue: IssueReport) => {
    try {
      const res = await authFetch(`/api/issues/${issue.id}/attachment`);
      if (!res.ok) throw new Error('File unavailable.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = issue.attachmentName || 'attachment';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Could not download attachment.', 'error');
    }
  };

  const filtered =
    statusFilter === 'ALL' ? issues : issues.filter((i) => i.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            {canReview ? 'Campus Issue Reports' : 'Report an Issue'}
          </h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            {canReview
              ? 'Review maintenance, lab, library, and connectivity concerns reported across campus.'
              : 'Submit campus maintenance or facility concerns and track resolution progress.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Issue Report</span>
        </button>
      </div>

      {/* Status filter bar */}
      <div className="flex items-center gap-1 p-1 bg-[#0D121C] border border-[#1E293B] rounded-lg w-fit overflow-x-auto max-w-full">
        {['ALL', ...STATUS_ORDER].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              statusFilter === s ? 'bg-[#1E293B] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {s === 'ALL' ? 'All' : formatIssueStatus(s)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={4} />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="w-5 h-5" />}
          title="No issue reports"
          description="Submitted maintenance or facility concerns will appear here with real-time status tracking."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((issue) => (
            <article key={issue.id} className="surface-panel rounded-xl p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-white font-medium">{issue.category}</span>
                  {issue.location && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{issue.location}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{issue.studentName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateTime(issue.createdAt)}</span>
                </div>

                <span
                  className={`font-medium ${
                    issue.status === 'RESOLVED'
                      ? 'text-emerald-400'
                      : issue.status === 'IN_PROGRESS'
                        ? 'text-[#38BDF8]'
                        : issue.status === 'UNDER_REVIEW'
                          ? 'text-amber-400'
                          : 'text-[#CBD5E1]'
                  }`}
                >
                  {formatIssueStatus(issue.status)}
                </span>
              </div>

              <h3 className="font-display text-lg font-semibold text-white">{issue.title}</h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">{issue.description}</p>

              {/* Progress line */}
              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {STATUS_ORDER.map((step, idx) => {
                  const activeIdx = STATUS_ORDER.indexOf(issue.status);
                  const reached = idx <= activeIdx;
                  return (
                    <span
                      key={step}
                      className={reached ? 'text-[#38BDF8] font-medium' : 'text-[#475569]'}
                    >
                      {formatIssueStatus(step)}
                      {idx < STATUS_ORDER.length - 1 ? ' →' : ''}
                    </span>
                  );
                })}
              </div>

              {issue.adminResponse && (
                <div className="rounded-lg bg-[#080B11] border border-[#1E293B] p-3 text-xs text-[#CBD5E1]">
                  <span className="text-white font-medium">Admin response:</span>{' '}
                  {issue.adminResponse}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <div>
                  {issue.hasAttachment && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(issue)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#38BDF8] hover:text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{issue.attachmentName}</span>
                    </button>
                  )}
                </div>
                {canReview && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewTarget(issue);
                      setNextStatus(issue.status);
                      setAdminResponse(issue.adminResponse || '');
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-[#2C3A52] text-xs font-medium text-white hover:bg-[#182032] transition-colors"
                  >
                    Update Status
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Issue Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Report a Campus Issue"
        description="Describe the issue clearly so maintenance or IT teams can resolve it faster."
      >
        <form onSubmit={handleSubmitIssue} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Issue Title</span>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Projector HDMI port faulty in Room 204"
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Location</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Block A · Room 204"
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Description</span>
            <textarea
              required
              minLength={10}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Photo Attachment (optional)</span>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setAttachment(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#94A3B8] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-[#1E293B] file:text-white"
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
              {submitting ? 'Submitting…' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Update Status Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Update Issue: ${reviewTarget?.title}`}
      >
        <form onSubmit={handleUpdateIssue} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Status</span>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as IssueStatus)}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            >
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {formatIssueStatus(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Response Note</span>
            <textarea
              rows={3}
              value={adminResponse}
              onChange={(e) => setAdminResponse(e.target.value)}
              placeholder="Share maintenance schedule or resolution details."
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Save Update'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
