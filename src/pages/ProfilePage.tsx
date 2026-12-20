import React, { useEffect, useState } from 'react';
import { ShieldCheck, Save, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';

export const ProfilePage: React.FC = () => {
  const { profile, departments, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [semester, setSemester] = useState(1);
  const [section, setSection] = useState('A');
  const [rollNumber, setRollNumber] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);

  const [requestEmpId, setRequestEmpId] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName || '');
    setDepartmentId(profile.departmentId || '');
    setSemester(profile.semester || 1);
    setSection(profile.section || 'A');
    setRollNumber(profile.rollNumber || '');
    setEmployeeId(profile.employeeId || '');
    setPhone(profile.phone || '');
    setBio(profile.bio || '');
  }, [profile]);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          departmentId: departmentId || null,
          semester: Number(semester),
          section,
          rollNumber,
          employeeId,
          phone,
          bio,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile.');
      await refreshProfile();
      showToast('Profile saved successfully.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestEmpId.trim()) {
      showToast('Please enter your Faculty / Employee ID.', 'error');
      return;
    }
    setRequesting(true);
    try {
      const res = await authFetch('/api/me/request-faculty', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: requestEmpId.trim(),
          departmentId: departmentId || null,
          note: requestNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit request.');
      await refreshProfile();
      setRequestEmpId('');
      setRequestNote('');
      showToast('Faculty verification request sent to administrators.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed.', 'error');
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div className="pb-6 border-b border-[#1E293B]">
        <h2 className="font-display text-2xl font-bold text-white">My Profile</h2>
        <p className="text-sm text-[#94A3B8] mt-1">
          Manage your academic details used to personalize timetables, announcements, and
          CAMPUSGPT context.
        </p>
      </div>

      <form onSubmit={handleSave} className="surface-panel rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#1E293B]">
          <div>
            <p className="text-sm font-semibold text-white">{profile.email}</p>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Role: <span className="text-[#38BDF8] font-medium">{profile.role}</span>
              <span className="mx-2 text-[#475569]">·</span>
              <span>Status: {profile.approvalStatus}</span>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <ShieldCheck className="w-4 h-4 text-[#34D399]" />
            Verified Google Account
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Full Name</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white focus:border-[#3B82F6] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Department</span>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white focus:border-[#3B82F6] focus:outline-none"
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </label>

          {profile.role === 'STUDENT' && (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#CBD5E1]">Semester</span>
                <select
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#CBD5E1]">Class Section</span>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {['A', 'B', 'C', 'D', 'E'].map((sec) => (
                    <option key={sec} value={sec}>
                      Section {sec}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#CBD5E1]">Roll Number / USN</span>
                <input
                  type="text"
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="e.g., 1CS26AI042"
                  className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                />
              </label>
            </>
          )}

          {profile.role !== 'STUDENT' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#CBD5E1]">Employee / Faculty ID</span>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white focus:border-[#3B82F6] focus:outline-none"
              />
            </label>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1]">Phone (optional)</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#CBD5E1]">Academic Bio</span>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your subjects, research interests, or office hours."
            className="w-full p-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-lg transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : 'Save Changes'}</span>
          </button>
        </div>
      </form>

      {/* Faculty Verification Workflow for Students */}
      {profile.role === 'STUDENT' && (
        <section className="surface-panel rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <UserCheck className="w-5 h-5 text-[#38BDF8] mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Are you a faculty member?
              </h3>
              <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
                Faculty privileges are never self-assigned. Submit your Employee ID below and
                an administrator will review and approve your request.
              </p>
            </div>
          </div>

          {profile.approvalStatus === 'PENDING' && profile.requestedRole === 'FACULTY' ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              Your faculty access request (ID: {profile.employeeId || 'pending'}) is currently{' '}
              <strong>Pending Review</strong> by an administrator.
            </div>
          ) : (
            <form onSubmit={handleRequestFaculty} className="grid sm:grid-cols-3 gap-3 pt-2">
              <input
                type="text"
                required
                value={requestEmpId}
                onChange={(e) => setRequestEmpId(e.target.value)}
                placeholder="Employee / Faculty ID"
                className="h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
              />
              <input
                type="text"
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                placeholder="Department note (optional)"
                className="h-10 px-3 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
              />
              <button
                type="submit"
                disabled={requesting}
                className="h-10 px-4 rounded-lg border border-[#3B82F6]/60 bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-sm font-medium text-[#93C5FD] transition-colors disabled:opacity-60"
              >
                {requesting ? 'Submitting…' : 'Request Approval'}
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
};
