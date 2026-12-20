import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Download,
  FileText,
  MessageSquare,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { CampusDocument } from '../types';
import { formatFileSize, formatShortDate } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export const ResourcesPage: React.FC = () => {
  const { profile, departments } = useAuth();
  const { showToast } = useToast();

  const [docs, setDocs] = useState<CampusDocument[]>([]);
  const [search, setSearch] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState('ALL');
  const [semester, setSemester] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [textContent, setTextContent] = useState('');
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CampusDocument | null>(null);

  const canUpload = profile?.role === 'FACULTY' || profile?.role === 'ADMIN';

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (semesterFilter !== 'ALL') params.set('semester', semesterFilter);
      const res = await authFetch(`/api/documents?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to load resources.');
      const data = await res.json();
      setDocs(data.documents ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error loading documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, semesterFilter, showToast]);

  useEffect(() => {
    const t = window.setTimeout(loadDocs, 200);
    return () => window.clearTimeout(t);
  }, [loadDocs]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && !textContent.trim()) {
      showToast('Attach a PDF/text file or paste note text for indexing.', 'error');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('subject', subject || 'General');
      formData.append('description', description);
      formData.append('semester', String(semester));
      if (departmentId !== 'ALL') formData.append('departmentId', departmentId);
      if (file) formData.append('file', file);
      if (textContent.trim()) formData.append('textContent', textContent.trim());

      const res = await authFetch('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');

      setUploadOpen(false);
      setTitle('');
      setSubject('');
      setDescription('');
      setFile(null);
      setTextContent('');
      showToast(
        `Resource uploaded and indexed (${data.chunksIndexed ?? 0} RAG chunks ready for CAMPUSGPT).`,
        'success',
      );
      await loadDocs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: CampusDocument) => {
    try {
      const res = await authFetch(`/api/documents/${doc.id}/download`);
      if (!res.ok) throw new Error('Unable to download file.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalFileName || `${doc.title}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Could not download document.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setUploading(true);
    try {
      const res = await authFetch(`/api/documents/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed.');
      setDeleteTarget(null);
      showToast('Resource removed from library and RAG index.', 'info');
      await loadDocs();
    } catch {
      showToast('Could not delete document.', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Academic Resources</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Approved lecture notes, PDFs, and policy documents automatically indexed for CAMPUSGPT.
          </p>
        </div>
        {canUpload && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Resource</span>
          </button>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes by title, subject, or topic…"
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#121826] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
          />
        </div>
        <select
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
          className="h-10 px-3 rounded-lg bg-[#121826] border border-[#2C3A52] text-sm text-white"
        >
          <option value="ALL">All Semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
            <option key={s} value={s}>
              Semester {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={5} />
        </div>
      ) : docs.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="No matching resources found"
          description="Try clearing your search filter, or upload approved PDFs and lecture notes to share with students."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {docs.map((doc) => {
            const canDelete =
              profile?.role === 'ADMIN' || doc.uploadedBy === profile?.id;
            return (
              <article
                key={doc.id}
                className="surface-panel rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-[#38BDF8] font-medium truncate">{doc.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Sem {doc.semester}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.departmentName || 'Campus-wide'}</span>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(doc)}
                        className="text-[#64748B] hover:text-red-400 transition-colors shrink-0"
                        aria-label="Delete document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-start gap-3">
                    <FileText className="w-5 h-5 text-[#64748B] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-white leading-snug">
                        {doc.title}
                      </h3>
                      {doc.description && (
                        <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed line-clamp-2">
                          {doc.description}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-mono text-[#64748B] tabular-nums">
                    {formatFileSize(doc.fileSize)} · {doc.pageCount}p · {doc.chunkCount} chunks ·{' '}
                    {formatShortDate(doc.createdAt)}
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/app/campusgpt?doc=${doc.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B5CF6] hover:text-white transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Ask AI</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-white transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upload Resource Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Academic Resource"
        description="PDF, TXT, and Markdown files are automatically extracted into searchable chunks for CAMPUSGPT."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Linear Algebra Unit 2 Lecture Notes"
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>

          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Subject</span>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Python"
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Department</span>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Semester</span>
              <select
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of what this resource covers."
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Upload PDF / Text / Markdown</span>
            <input
              type="file"
              accept=".pdf,.txt,.md"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#94A3B8] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-[#1E293B] file:text-white hover:file:bg-[#2C3A52]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">
              Or paste study note text directly (fallback for scanned PDFs)
            </span>
            <textarea
              rows={4}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Optional: paste lecture notes so CAMPUSGPT can index them immediately."
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
            />
          </label>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {uploading ? 'Indexing…' : 'Upload & Index'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Remove academic resource?"
        message={`This removes "${deleteTarget?.title}" and all indexed RAG chunks from CAMPUSGPT.`}
        confirmLabel="Remove"
        destructive
        loading={uploading}
      />
    </div>
  );
};
