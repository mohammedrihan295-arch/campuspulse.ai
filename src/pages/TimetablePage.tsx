import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { Course, TimetableEntry } from '../types';
import { DAY_NAMES } from '../utils/format';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

const SAMPLE_CSV = `departmentCode,semester,section,day,startTime,endTime,courseCode,courseName,room,instructorName
CSE-AI,1,A,Monday,09:00,10:00,AI101,Programming & Problem Solving in Python,Block A · 204,Prof. Vikram Desai
CSE-AI,1,A,Monday,10:15,11:15,AI102,Linear Algebra & Calculus for AI,Block A · 208,Dr. Ananya Sharma
CSE-AI,1,B,Monday,09:00,10:00,AI102,Linear Algebra & Calculus for AI,Block A · 206,Dr. Ananya Sharma
CSE-AI,1,B,Monday,10:15,11:15,AI101,Programming & Problem Solving in Python,Block A · 204,Prof. Vikram Desai
ECE,3,A,Tuesday,09:00,10:00,EC301,Signals & Systems,Block C · 102,Dr. Priya Nair`;

interface ParsedCsvRow {
  departmentCode: string;
  semester: number;
  section: string;
  day: string;
  startTime: string;
  endTime: string;
  courseCode: string;
  courseName: string;
  room: string;
  instructorName: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseTimetableCsv(raw: string): ParsedCsvRow[] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstLower = lines[0].toLowerCase();
  const dataLines =
    firstLower.includes('departmentcode') || firstLower.includes('coursecode')
      ? lines.slice(1)
      : lines;

  return dataLines
    .map((line) => parseCsvLine(line))
    .filter((cols) => cols.length >= 10)
    .map((cols) => ({
      departmentCode: cols[0],
      semester: Number(cols[1]) || 1,
      section: cols[2] || 'A',
      day: cols[3],
      startTime: cols[4],
      endTime: cols[5],
      courseCode: cols[6],
      courseName: cols[7],
      room: cols[8],
      instructorName: cols[9],
    }));
}

export const TimetablePage: React.FC = () => {
  const { profile, departments } = useAuth();
  const { showToast } = useToast();

  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [deptFilter, setDeptFilter] = useState(profile?.departmentId || 'ALL');
  const [semFilter, setSemFilter] = useState(String(profile?.semester || 1));
  const [sectionFilter, setSectionFilter] = useState(profile?.section || 'A');
  const [selectedDay, setSelectedDay] = useState<number | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);

  // Single slot form
  const [courseId, setCourseId] = useState('');
  const [section, setSection] = useState('A');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [room, setRoom] = useState('Block A · 204');
  const [instructorName, setInstructorName] = useState('');
  const [saving, setSaving] = useState(false);

  // Bulk CSV form
  const [csvText, setCsvText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [importing, setImporting] = useState(false);

  const canManage = profile?.role === 'ADMIN' || profile?.role === 'FACULTY';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (deptFilter) params.set('departmentId', deptFilter);
      if (semFilter !== 'ALL') params.set('semester', semFilter);
      if (sectionFilter !== 'ALL') params.set('section', sectionFilter);

      const [ttRes, cRes] = await Promise.all([
        authFetch(`/api/timetable?${params.toString()}`),
        authFetch('/api/courses'),
      ]);
      const ttData = await ttRes.json();
      const cData = await cRes.json();
      setEntries(ttData.timetable ?? []);
      setCourses(cData.courses ?? []);
      if (!courseId && (cData.courses ?? []).length > 0) {
        setCourseId(cData.courses[0].id);
      }
    } catch {
      showToast('Could not load timetable.', 'error');
    } finally {
      setLoading(false);
    }
  }, [deptFilter, semFilter, sectionFilter, courseId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === courseId);
    if (!course) {
      showToast('Select a valid course.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/timetable', {
        method: 'POST',
        body: JSON.stringify({
          departmentId: course.departmentId,
          courseId,
          semester: course.semester,
          section,
          dayOfWeek: Number(dayOfWeek),
          startTime,
          endTime,
          room,
          instructorName: instructorName || profile?.fullName || 'Faculty',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add class slot.');
      setModalOpen(false);
      showToast('Timetable slot added.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error adding slot.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'campuspulse_timetable_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (file?: File | null) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const parsedPreview = parseTimetableCsv(csvText);

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedPreview.length === 0) {
      showToast('Paste CSV rows or select a valid CSV file with 10 columns.', 'error');
      return;
    }
    setImporting(true);
    try {
      const res = await authFetch('/api/timetable/bulk', {
        method: 'POST',
        body: JSON.stringify({ rows: parsedPreview, replaceExisting }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk import failed.');
      showToast(
        `Imported ${data.importedCount} slots${data.errorCount ? ` (${data.errorCount} skipped)` : ''}.`,
        'success',
      );
      setBulkOpen(false);
      setCsvText('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await authFetch(`/api/timetable/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      showToast('Timetable slot removed.', 'info');
      await loadData();
    } catch {
      showToast('Could not remove slot.', 'error');
    }
  };

  const filtered =
    selectedDay === 'ALL' ? entries : entries.filter((e) => e.dayOfWeek === selectedDay);

  const groupedDays = [1, 2, 3, 4, 5, 6, 0].filter((d) =>
    selectedDay === 'ALL' ? filtered.some((e) => e.dayOfWeek === d) : d === selectedDay,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1E293B]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Timetable</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Weekly schedule by B.Tech department, semester, and class section—synced with CAMPUSGPT.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#2C3A52] text-sm font-medium text-[#E2E8F0] hover:bg-[#121826] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Class Slot</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-9 px-3 rounded-lg bg-[#121826] border border-[#2C3A52] text-sm text-white"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          value={semFilter}
          onChange={(e) => setSemFilter(e.target.value)}
          className="h-9 px-3 rounded-lg bg-[#121826] border border-[#2C3A52] text-sm text-white"
        >
          <option value="ALL">All Semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
            <option key={s} value={s}>
              Semester {s}
            </option>
          ))}
        </select>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="h-9 px-3 rounded-lg bg-[#121826] border border-[#2C3A52] text-sm text-white"
        >
          <option value="ALL">All Sections</option>
          {['A', 'B', 'C', 'D', 'E'].map((sec) => (
            <option key={sec} value={sec}>
              Section {sec}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-[#0D121C] border border-[#1E293B] rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedDay('ALL')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              selectedDay === 'ALL' ? 'bg-[#1E293B] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            All Week
          </button>
          {[1, 2, 3, 4, 5, 6].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDay(d)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedDay === d ? 'bg-[#1E293B] text-white' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {DAY_NAMES[d].slice(0, 3)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="surface-panel rounded-xl p-6">
          <TableSkeleton rows={6} />
        </div>
      ) : groupedDays.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-5 h-5" />}
          title="No classes scheduled for this filter"
          description="Switch department, semester, or section—or use Import CSV to upload a full semester schedule in seconds."
          action={
            canManage ? (
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-medium text-white"
              >
                <Upload className="w-4 h-4" />
                <span>Import CSV Timetable</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedDays.map((dayIdx) => {
            const slots = filtered.filter((s) => s.dayOfWeek === dayIdx);
            return (
              <section key={dayIdx} className="surface-panel rounded-xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-[#1E293B] bg-[#0D121C] flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-white">
                    {DAY_NAMES[dayIdx]}
                  </h3>
                  <span className="font-mono text-xs text-[#64748B] tabular-nums">
                    {slots.length} {slots.length === 1 ? 'session' : 'sessions'}
                  </span>
                </div>
                <div className="divide-y divide-[#1E293B]">
                  {slots.map((slot) => (
                    <div
                      key={slot.id}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                        <span className="font-mono text-xs text-[#38BDF8] tabular-nums w-28 shrink-0">
                          {slot.startTime} – {slot.endTime}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {slot.courseCode} · {slot.courseName}
                          </p>
                          <p className="text-xs text-[#94A3B8] mt-0.5">
                            {slot.room} · {slot.instructorName} · Sem {slot.semester} · Sec{' '}
                            {slot.section}
                          </p>
                        </div>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDelete(slot.id)}
                          className="p-1.5 rounded-md text-[#64748B] hover:text-red-400 hover:bg-red-500/10 transition-colors self-end sm:self-center"
                          aria-label="Remove timetable slot"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Single Slot Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Class Slot">
        <form onSubmit={handleAddSlot} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block sm:col-span-2 space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Course</span>
              <select
                required
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} (Sem {c.semester})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Section</span>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                {['A', 'B', 'C', 'D', 'E'].map((sec) => (
                  <option key={sec} value={sec}>
                    Section {sec}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Day</span>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              >
                {DAY_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Start</span>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">End</span>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Room / Lab</span>
              <input
                type="text"
                required
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Instructor</span>
              <input
                type="text"
                required
                value={instructorName}
                onChange={(e) => setInstructorName(e.target.value)}
                placeholder="e.g., Prof. Vikram Desai"
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B]"
              />
            </label>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52] hover:bg-[#182032]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {saving ? 'Adding…' : 'Save Slot'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Import Timetables (CSV)"
        description="Upload schedules for multiple B.Tech departments, semesters, and sections in one file. Missing subjects are created automatically."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleBulkImport} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E293B] bg-[#080B11] p-3.5 text-xs text-[#94A3B8]">
            <span>Columns: dept, semester, section, day, start, end, courseCode, courseName, room, instructor</span>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 font-medium text-[#38BDF8] hover:text-white whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Sample CSV</span>
            </button>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Choose CSV File</span>
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={(e) => handleCsvFile(e.target.files?.[0])}
              className="block w-full text-xs text-[#94A3B8] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-[#1E293B] file:text-white hover:file:bg-[#2C3A52]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Or paste CSV rows directly</span>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={SAMPLE_CSV}
              className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] font-mono text-xs text-white placeholder-[#475569]"
            />
          </label>

          <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="rounded border-[#2C3A52] bg-[#080B11]"
            />
            <span>Replace existing slots for each department, semester, and section included in this CSV</span>
          </label>

          {csvText.trim() && (
            <p className="text-xs text-[#94A3B8] tabular-nums">
              Detected <strong className="text-white">{parsedPreview.length}</strong> ready-to-import
              class slots.
            </p>
          )}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-4 py-2 text-sm text-[#CBD5E1] rounded-lg border border-[#2C3A52] hover:bg-[#182032]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing || parsedPreview.length === 0}
              className="px-4 py-2 text-sm font-medium bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg disabled:opacity-60"
            >
              {importing ? 'Importing…' : `Import ${parsedPreview.length || ''} Slots`}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
