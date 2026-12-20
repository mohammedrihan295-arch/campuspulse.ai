import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertCircle, ShieldCheck, GraduationCap, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const LoginPage: React.FC = () => {
  const { profile, loading, signIn, authError, clearError } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  if (!loading && profile) {
    return <Navigate to="/app" replace />;
  }

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    clearError();
    const ok = await signIn();
    setSubmitting(false);
    if (ok) {
      navigate('/app');
    }
  };

  return (
    <div className="min-h-screen bg-[#080B11] text-[#F8FAFC] grid lg:grid-cols-12">
      {/* Left visual panel */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden border-r border-[#1E293B] bg-[#0D121C]">
        <img
          src="/src/assets/images/campusgpt_knowledge_hub_1797794506181.jpg"
          alt="CAMPUSPULSE AI digital research hub"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#080B11] via-[#080B11]/60 to-[#080B11]/30"
          aria-hidden="true"
        />
        <div className="relative z-10 p-12 flex flex-col justify-between w-full">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-white w-fit"
          >
            CAMPUSPULSE AI
          </Link>

          <div className="space-y-6 max-w-md">
            <h1 className="font-display text-3xl font-bold leading-tight text-white">
              One campus identity for classes, resources, and CAMPUSGPT.
            </h1>
            <div className="space-y-4 text-sm text-[#CBD5E1]">
              <div className="flex items-start gap-3">
                <GraduationCap className="w-4 h-4 text-[#38BDF8] mt-1 shrink-0" />
                <span>Students get instant access to timetables, assignments, and PDF notes.</span>
              </div>
              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-[#38BDF8] mt-1 shrink-0" />
                <span>Faculty can request verification to upload notes, grade work, and post notices.</span>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#38BDF8] mt-1 shrink-0" />
                <span>Server-verified Google authentication with role-based PostgreSQL access.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right sign-in card */}
      <div className="lg:col-span-6 flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="max-w-md w-full mx-auto">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-[#94A3B8] hover:text-white transition-colors mb-10"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to home</span>
          </Link>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Sign in to your campus workspace
          </h2>
          <p className="mt-2.5 text-sm text-[#94A3B8] leading-relaxed">
            Use your Google account to access CAMPUSPULSE AI. New accounts start as Student
            automatically—the first administrator is assigned securely on the server.
          </p>

          {authError && (
            <div className="mt-6 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <div className="mt-8 space-y-4">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting || loading}
              className="w-full h-12 px-5 flex items-center justify-center gap-3 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <span>{submitting ? 'Opening Google Sign-In…' : 'Continue with Google'}</span>
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-[#1E293B] space-y-3 text-xs text-[#94A3B8] leading-relaxed">
            <p>
              <strong className="text-[#CBD5E1] font-medium">Role security:</strong> Users cannot
              self-assign Administrator privileges. Once signed in, faculty members may submit an
              Employee ID from <span className="text-[#CBD5E1]">My Profile</span> for admin
              approval.
            </p>
            <p>
              <strong className="text-[#CBD5E1] font-medium">Session privacy:</strong> Fresh
              short-lived ID tokens are verified on every request and are never stored in
              localStorage.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
