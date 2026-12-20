import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Download } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { SubmissionItem } from '../types';
import { formatDateTime, formatFileSize } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export const SubmissionsPage: React.FC = () => {
  const { showToast } = useToast();
  const [items, setItems] = useState<SubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [gradeTarget, setGradeTarget] = useState<SubmissionItem | null>(null);
  const [marks, setMarks] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/submissions');
      if (!res.ok) throw new Error('Unable to load submissions.');
      const data = await res.json();
      setItems(data.submissions ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error loading submissions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const handleDownload = async (sub: SubmissionItem) => {
    try {
      const res = await authFetch(`/api/submissions/${sub.id}/download`);
      if (!res.ok) throw new Error('File unavailable.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = sub.fileName || 'submission';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Could not download submission file.', 'error');
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeTarget) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/submissions/${gradeTarget.id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ marks: Number(marks), feedback }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save grade.');
      setGradeTarget(null);
      showToast('Grade saved and student notified.', 'success');
      await loadSubmissions();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grading failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-6 border-b border-[#1E293B]">
        <h2 className="font-display text-2xl font-bold text-white">Student Submissions</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          Review uploaded coursework, download files, and publish marks with feedback.
        </p>
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={5} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="w-5 h-5" />}
          title="No submissions received yet"
          description="Student submissions for your assignments will appear in this review table."
        />
      ) : (
        <div className="surface-panel rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#0D121C] text-xs font-medium text-[#94A3B8]">
                <th className="px-5 py-3.5">Student</th>
                <th className="px-5 py-3.5">Assignment</th>
                <th className="px-5 py-3.5">Submitted</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {items.map((sub) => (
                <tr key={sub.id} className="hover:bg-[#182032]/40">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-white">{sub.studentName}</p>
                    <p className="text-xs text-[#64748B]">{sub.rollNumber || sub.studentEmail}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="text-[#E2E8F0]">{sub.assignmentTitle}</p>
                    {sub.fileName && (
                      <p className="text-xs font-mono text-[#64748B]">
                        {sub.fileName} ({formatFileSize(sub.fileSize)})
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                    {formatDateTime(sub.submittedAt)}
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    <span
                      className={
                        sub.status === 'GRADED'
                          ? 'text-emerald-400 font-medium'
                          : sub.status === 'LATE'
                            ? 'text-amber-400 font-medium'
                            : 'text-[#38BDF8]'
                      }
                    >
                      {sub.status === 'GRADED' ? `Graded (${sub.marks})` : sub.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-3">
                      {sub.fileName && (
                        <button
                          type="button"
                          onClick={() => handleDownload(sub)}
                          className="inline-flex items-center gap-1 text-xs text-[#CBD5E1] hover:text-white"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>File</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setGradeTarget(sub);
                          setMarks(sub.marks ?? 0);
                          setFeedback(sub.feedback || '');
                        }}
                        className="text-xs font-medium text-[#38BDF8] hover:text-white"
                      >
                        {sub.status === 'GRADED' ? 'Edit Grade' : 'Grade'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(gradeTarget)}
        onClose={() => setGradeTarget(null)}
        title={`Grade: ${gradeTarget?.studentName}`}
        description={gradeTarget?.assignmentTitle}
      >
        <form onSubmit={handleSaveGrade} className="space-y-4">
          {gradeTarget?.notes && (
            <div className="rounded-lg bg-[#080B11] border border-[#1E293B] p-3 text-xs text-[#CBD5E1]">
              <p className="font-medium text-[#94A3B8] mb-1">Student notes</p>
              <p>{gradeTarget.notes}</p>
            </div>
          )}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Marks</span>
            <input
              type="number"
              required
              min={0}
              max={500}
              value={marks}
              onChange={(e) => setMarks(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Feedback</span>
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Write constructive feedback for the student."
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setGradeTarget(null)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Grade'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
