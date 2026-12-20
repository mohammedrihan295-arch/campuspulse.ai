import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Lock,
  Menu,
  MessageSquare,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const HERO_IMG = '/src/assets/images/hero_campus_architecture_1797794506447.jpg';
const CAMPUSGPT_IMG = '/src/assets/images/campusgpt_knowledge_hub_1797794506181.jpg';
const STUDENT_IMG = '/src/assets/images/student_library_desk_1797794506038.jpg';
const FACULTY_IMG = '/src/assets/images/faculty_ai_lab_1797794508081.jpg';
const ADMIN_IMG = '/src/assets/images/campus_aerial_twilight_1797794508010.jpg';

const ImageFrame: React.FC<{
  src: string;
  alt: string;
  aspectClass: string;
  overlayClass?: string;
}> = ({ src, alt, aspectClass, overlayClass = '' }) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[#1E293B] bg-gradient-to-br from-[#0D121C] via-[#121A2B] to-[#080B11] ${aspectClass}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center p-8 text-center">
          <div className="space-y-2">
            <BookOpen className="w-7 h-7 text-[#3B82F6] mx-auto" />
            <p className="text-sm text-[#94A3B8]">{alt}</p>
          </div>
        </div>
      )}
      {overlayClass && <div className={overlayClass} aria-hidden="true" />}
    </div>
  );
};

export const LandingPage: React.FC = () => {
  const { profile, signIn } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handlePrimaryAction = async () => {
    if (profile) {
      navigate('/app');
      return;
    }
    navigate('/login');
  };

  const handleQuickStart = async () => {
    if (profile) {
      navigate('/app');
      return;
    }
    const ok = await signIn();
    if (ok) {
      navigate('/app');
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen bg-[#080B11] text-[#F8FAFC]">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#1E293B]/80 bg-[#080B11]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            CAMPUSPULSE AI
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#94A3B8]">
            <a
              href="#features"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#campusgpt"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              CAMPUSGPT
            </a>
            <a
              href="#security"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="px-4 py-2 text-sm font-medium text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {profile ? 'Open Dashboard' : 'Get Started'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#121826]"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#1E293B] bg-[#0D121C] px-6 py-4 flex flex-col gap-3 text-sm font-medium text-[#CBD5E1]">
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              Features
            </a>
            <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              How It Works
            </a>
            <a href="#campusgpt" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              CAMPUSGPT
            </a>
            <a href="#security" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
              Security
            </a>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-28">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-14 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#38BDF8] mb-5">
              One Campus · One Platform · One Intelligent Assistant
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.08] text-white">
              Your Campus. Connected. Intelligent.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-[#94A3B8] leading-relaxed max-w-xl">
              Centralize timetables, assignments, real-time announcements, approved academic
              PDFs, and student issue tracking inside one secure operating system powered by
              CAMPUSGPT.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleQuickStart}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <span>{profile ? 'Enter Workspace' : 'Get Started Free'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#features"
                className="px-5 py-3 text-sm font-medium text-[#CBD5E1] hover:text-white border border-[#2C3A52] hover:bg-[#121826] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
            </div>
            <div className="mt-10 pt-6 border-t border-[#1E293B] flex flex-wrap gap-x-8 gap-y-3 text-sm text-[#94A3B8]">
              <span>Role-based dashboards</span>
              <span>PostgreSQL persistence</span>
              <span>Source-cited AI answers</span>
            </div>
          </div>

          <div className="lg:col-span-7 flex">
            <ImageFrame
              src={HERO_IMG}
              alt="Modern engineering university atrium illuminated at twilight"
              aspectClass="w-full min-h-[300px] lg:min-h-[460px] lg:h-full"
              overlayClass="absolute inset-0 bg-gradient-to-t from-[#080B11]/65 via-transparent to-transparent"
            />
          </div>
        </div>

        {/* Full-width quiet metrics band below hero split */}
        <div className="mt-16 pt-8 border-t border-[#1E293B] grid grid-cols-2 md:grid-cols-4 gap-8">
          <div>
            <p className="font-mono text-2xl font-medium text-white tabular-nums">3</p>
            <p className="text-sm text-[#94A3B8] mt-1">Role-specific workspaces</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-white tabular-nums">15</p>
            <p className="text-sm text-[#94A3B8] mt-1">Normalized database tables</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-white tabular-nums">PDF + Text</p>
            <p className="text-sm text-[#94A3B8] mt-1">Indexed RAG knowledge base</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-white tabular-nums">Server-Side</p>
            <p className="text-sm text-[#94A3B8] mt-1">Verified Gemini API routing</p>
          </div>
        </div>
      </section>

      {/* Core Capabilities — Asymmetric Feature Highlights */}
      <section id="features" className="border-t border-[#1E293B] bg-[#0D121C]/50 py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-14">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Built around how colleges actually operate
            </h2>
            <p className="mt-4 text-base text-[#94A3B8] leading-relaxed">
              Every module shares a single relational database so announcements, assignments,
              notes, and support tickets stay synchronized across departments.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <article className="space-y-4">
              <div className="w-full">
                <ImageFrame
                  src={STUDENT_IMG}
                  alt="Student library desk prepared with textbooks and laptop"
                  aspectClass="aspect-[4/3]"
                />
              </div>
              <p className="text-xs font-mono text-[#38BDF8]">01. Student Workspace</p>
              <h3 className="font-display text-xl font-semibold text-white">
                Clarity on every class and deadline
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Check today’s timetable, read department announcements, submit assignments,
                download lecture PDFs, and track campus issue tickets from one responsive view.
              </p>
            </article>

            <article className="space-y-4">
              <div className="w-full">
                <ImageFrame
                  src={FACULTY_IMG}
                  alt="Contemporary university AI and computer science laboratory"
                  aspectClass="aspect-[4/3]"
                />
              </div>
              <p className="text-xs font-mono text-[#38BDF8]">02. Faculty Workspace</p>
              <h3 className="font-display text-xl font-semibold text-white">
                Publish notes and grade with zero friction
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Upload PDF notes that are automatically chunked for CAMPUSGPT, publish targeted
                announcements, create assignments, and review or grade student submissions.
              </p>
            </article>

            <article className="space-y-4">
              <div className="w-full">
                <ImageFrame
                  src={ADMIN_IMG}
                  alt="Aerial view of modern illuminated campus quadrangle at twilight"
                  aspectClass="aspect-[4/3]"
                />
              </div>
              <p className="text-xs font-mono text-[#38BDF8]">03. Administrator Workspace</p>
              <h3 className="font-display text-xl font-semibold text-white">
                Structured governance and audit history
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Approve pending faculty requests, organize departments and courses, resolve
                facility reports, and review recent platform activity from a central console.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="workflow" className="border-t border-[#1E293B] py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-14">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              From uploaded PDF to grounded answer
            </h2>
            <p className="mt-4 text-base text-[#94A3B8] leading-relaxed">
              CAMPUSPULSE AI replaces scattered WhatsApp forwards and PDF folders with a
              structured Retrieval-Augmented Generation (RAG) workflow.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-[#1E293B] pt-10">
            {[
              {
                step: '01',
                title: 'Sign in & verify role',
                body: 'Google Sign-In authenticates your identity server-side. New accounts start as Student; faculty privileges require Admin approval.',
              },
              {
                step: '02',
                title: 'Index approved notes',
                body: 'Faculty upload course PDFs or study notes. The backend safely extracts text by page and stores searchable chunks in PostgreSQL.',
              },
              {
                step: '03',
                title: 'Retrieve authorized context',
                body: 'When you ask a question, CAMPUSGPT pulls only the announcements, timetable, assignments, and PDF chunks you are allowed to see.',
              },
              {
                step: '04',
                title: 'Respond with citations',
                body: 'Gemini generates a clear, grounded answer citing document titles and page numbers—never inventing marks, dates, or policies.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-3">
                <p className="font-mono text-sm text-[#3B82F6] tabular-nums">{item.step}.</p>
                <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CAMPUSGPT Spotlight */}
      <section
        id="campusgpt"
        className="border-t border-[#1E293B] bg-[#0D121C]/60 py-20 lg:py-24"
      >
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <ImageFrame
              src={CAMPUSGPT_IMG}
              alt="Quiet modern university digital research hub with subtle blue glass reflections"
              aspectClass="aspect-[16/10]"
              overlayClass="absolute inset-0 bg-gradient-to-t from-[#080B11]/60 via-transparent to-transparent"
            />
          </div>

          <div className="lg:col-span-6 space-y-6">
            <p className="text-sm font-medium text-[#8B5CF6]">Intelligent Campus Assistant</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Meet CAMPUSGPT, grounded in your real coursework
            </h2>
            <p className="text-base text-[#94A3B8] leading-relaxed">
              Ask natural questions about your semester timetable, upcoming assignments,
              campus attendance policy, or lecture notes. Filter conversations to a single
              uploaded PDF when preparing for exams.
            </p>
            <div className="divide-y divide-[#1E293B] border-t border-b border-[#1E293B] text-sm">
              <div className="py-3.5 flex items-center gap-3 text-[#E2E8F0]">
                <MessageSquare className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>“What is my timetable for Monday and Wednesday?”</span>
              </div>
              <div className="py-3.5 flex items-center gap-3 text-[#E2E8F0]">
                <FileText className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>“What is the minimum attendance requirement in the handbook?”</span>
              </div>
              <div className="py-3.5 flex items-center gap-3 text-[#E2E8F0]">
                <BookOpen className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>“Summarize Unit 1 Python data types and recursion from my notes.”</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#3B82F6] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Try CAMPUSGPT</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Security & Privacy */}
      <section id="security" className="border-t border-[#1E293B] py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                Security built into every API route
              </h2>
              <p className="mt-4 text-base text-[#94A3B8] leading-relaxed">
                Designed following strict full-stack access principles so credentials, student
                submissions, and department records remain protected.
              </p>
            </div>
            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-8">
              <div className="space-y-2.5">
                <ShieldCheck className="w-5 h-5 text-[#3B82F6]" />
                <h3 className="font-semibold text-white">Server-verified roles</h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Frontend requests can never assign admin or faculty roles. Every protected
                  endpoint verifies your ID token and database role on the server.
                </p>
              </div>
              <div className="space-y-2.5">
                <Lock className="w-5 h-5 text-[#3B82F6]" />
                <h3 className="font-semibold text-white">Protected API secrets</h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Gemini API keys and PostgreSQL credentials stay exclusively in server
                  environment variables—never shipped in browser JavaScript.
                </p>
              </div>
              <div className="space-y-2.5">
                <FileText className="w-5 h-5 text-[#3B82F6]" />
                <h3 className="font-semibold text-white">Safe file handling</h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Uploads validate file types and size limits, store files under isolated UUID
                  names, and enforce owner and department checks before download.
                </p>
              </div>
              <div className="space-y-2.5">
                <BookOpen className="w-5 h-5 text-[#3B82F6]" />
                <h3 className="font-semibold text-white">Document-scoped RAG</h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  CAMPUSGPT filters document chunks by approval status and user department so
                  unauthorized files are never passed to the AI model.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#1E293B] bg-[#0D121C]/50 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#94A3B8]">
          <div>
            <span className="font-display font-semibold text-white">CAMPUSPULSE AI</span>
            <span className="mx-2 text-[#475569]">·</span>
            <span>Intelligent Campus Operating System</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#campusgpt" className="hover:text-white transition-colors">
              CAMPUSGPT
            </a>
            <a href="#security" className="hover:text-white transition-colors">
              Security
            </a>
            <Link to="/login" className="hover:text-white transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
