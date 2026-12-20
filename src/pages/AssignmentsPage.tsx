import React, { useCallback, useEffect, useState } from 'react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { AssignmentItem, Course } from '../types';
import { formatShortDate } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export const AssignmentsPage: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxMarks, setMaxMarks] = useState(25);
  const [saving, setSaving] = useState(false);

  const [submitTarget, setSubmitTarget] = useState<AssignmentItem | null>(null);
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AssignmentItem | null>(null);

  const canManage = profile?.role === 'FACULTY' || profile?.role === 'ADMIN';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, cRes] = await Promise.all([
        authFetch('/api/assignments'),
        authFetch('/api/courses'),
      ]);
      const aData = await aRes.json();
      const cData = await cRes.json();
      setItems(aData.assignments ?? []);
      setCourses(cData.courses ?? []);
      if (!courseId && (cData.courses ?? []).length > 0) {
        setCourseId(cData.courses[0].id);
      }
    } catch {
      showToast('Could not load assignments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [courseId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/assignments', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          title,
          instructions,
          dueDate,
          maxMarks: Number(maxMarks),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create assignment.');
      setCreateOpen(false);
      setTitle('');
      setInstructions('');
      setDueDate('');
      showToast('Assignment created and students notified.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Creation failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('notes', notes);
      if (file) formData.append('file', file);

      const res = await authFetch(`/api/assignments/${submitTarget.id}/submit`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');
      setSubmitTarget(null);
      setNotes('');
      setFile(null);
      showToast('Assignment submitted successfully.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit work.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/assignments/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      setDeleteTarget(null);
      showToast('Assignment removed.', 'info');
      await loadData();
    } catch {
      showToast('Could not remove assignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Assignments</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            {canManage
              ? 'Create coursework deadlines and track incoming student submissions.'
              : 'View upcoming deadlines, upload your work, and check grading feedback.'}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Assignment</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={4} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No assignments posted"
          description="Assignments created by faculty will appear here with due dates and submission upload controls."
        />
      ) : (
        <div className="space-y-4">
          {items.map((a) => {
            const sub = a.mySubmission;
            const overdue = new Date(a.dueDate).getTime() < Date.now() && !sub;
            return (
              <article key={a.id} className="surface-panel rounded-xl p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[#38BDF8]">{a.courseCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{a.courseName}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`tabular-nums ${overdue ? 'text-red-400 font-medium' : ''}`}>
                      Due {formatShortDate(a.dueDate)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{a.maxMarks} marks</span>
                  </div>

                  {canManage ? (
                    <div className="flex items-center gap-4">
                      <span className="tabular-nums text-[#CBD5E1]">
                        {a.submissionCount ?? 0} submitted
                      </span>
                      {(profile?.role === 'ADMIN' || a.createdBy === profile?.id) && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(a)}
                          className="text-[#64748B] hover:text-red-400 transition-colors"
                          aria-label="Delete assignment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <span
                      className={`font-medium ${
                        sub?.status === 'GRADED'
                          ? 'text-emerald-400'
                          : sub
                            ? 'text-[#38BDF8]'
                            : overdue
                              ? 'text-red-400'
                              : 'text-amber-400'
                      }`}
                    >
                      {sub?.status === 'GRADED'
                        ? `Graded · ${sub.marks}/${a.maxMarks}`
                        : sub
                          ? sub.status === 'LATE'
                            ? 'Submitted Late'
                            : 'Submitted'
                          : overdue
                            ? 'Overdue'
                            : 'Not Submitted'}
                    </span>
                  )}
                </div>

                <h3 className="font-display text-lg font-semibold text-white">{a.title}</h3>
                <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-line">
                  {a.instructions}
                </p>

                {sub?.feedback && (
                  <p className="text-xs text-[#94A3B8] pt-2 border-t border-[#1E293B]">
                    <span className="text-white font-medium">Faculty feedback:</span> {sub.feedback}
                  </p>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#64748B]">Posted by {a.creatorName}</span>
                  {!canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitTarget(a);
                        setNotes(sub?.notes || '');
                        setFile(null);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#3B82F6]/50 bg-[#3B82F6]/10 hover:bg-[#3B82F6]/20 text-[#93C5FD] transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{sub ? 'Update Submission' : 'Submit Work'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Assignment Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Assignment">
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Course</span>
            <select
              required
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Due Date</span>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Max Marks</span>
              <input
                type="number"
                required
                min={1}
                max={500}
                value={maxMarks}
                onChange={(e) => setMaxMarks(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Instructions</span>
            <textarea
              required
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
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
              disabled={saving}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {saving ? 'Creating…' : 'Publish Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Submit Assignment Modal */}
      <Modal
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title={submitTarget?.title || 'Submit Work'}
        description="Attach a PDF, Python file, DOCX, or image (max 12 MB) and/or add submission notes."
      >
        <form onSubmit={handleSubmitWork} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Notes / Answer Summary</span>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Include your repository link, brief notes, or answer text."
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Attachment (optional)</span>
            <input
              type="file"
              accept=".pdf,.txt,.md,.py,.csv,.docx,.png,.jpg,.jpeg"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#94A3B8] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-[#1E293B] file:text-white hover:file:bg-[#2C3A52]"
            />
          </label>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setSubmitTarget(null)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Uploading…' : 'Submit Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete assignment?"
        message={`This removes "${deleteTarget?.title}" and all attached student submissions.`}
        confirmLabel="Delete"
        destructive
        loading={saving}
      />
    </div>
  );
};
