import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StudyLanguage } from '../types/estudy';

export function AuthLanding() {
  const {
    firebaseUser,
    theme,
    toggleTheme,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    sendPasswordReset,
    resendVerification,
    refreshProfile,
    logout,
  } = useAuth();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [gradeLevel, setGradeLevel] = useState(10);
  const [preferredLanguage, setPreferredLanguage] = useState<StudyLanguage>('en');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleGoogle = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      if (authMode === 'login') {
        await signInWithEmail(email.trim(), password);
      } else if (authMode === 'register') {
        await registerWithEmail({
          email: email.trim(),
          password,
          displayName: displayName.trim() || 'Student',
          gradeLevel,
          preferredLanguage,
        });
        setInfoMsg('Account created. Check your inbox for the verification link, then click "I Verified My Email".');
      } else {
        await sendPasswordReset(email.trim());
        setInfoMsg('Password recovery instructions have been sent to your email address.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg('Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In or enable Email/Password under Authentication > Sign-in method.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const scrollToAuth = () => {
    document.getElementById('auth-portal')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1528] text-slate-900 dark:text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0B1528]/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            E-STUDY
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#stages" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Curriculum
            </a>
            <a href="#disciplines" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              AI Tutor
            </a>
            <a href="#disciplines" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Examinations
            </a>
            <a href="#auth-portal" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Study Planner
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={scrollToAuth}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="max-w-7xl mx-auto px-6 py-12 space-y-16">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2 space-y-8">
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <span>Ethiopian Curriculum</span>
                <span aria-hidden="true">·</span>
                <span>Grades 1–12</span>
                <span aria-hidden="true">·</span>
                <span>English · Afaan Oromoo · አማርኛ</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
                Structured mastery for every Ethiopian student from Grade 1 to 12.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Study verified lesson notes, practice with curriculum-grounded Gemini questions, get step-by-step tutoring in three languages, and track mock exams in one calm academic workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={scrollToAuth}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Enter Study Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111D35] text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-[#111D35]">
              <img
                src="/src/assets/images/estudy_hero_campus_1796904898217.jpg"
                alt="Ethiopian student studying textbooks and geometry notes in a sunlit library"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent text-white">
                <p className="text-xs text-amber-300 font-medium mb-1">
                  Primary · Junior Secondary · Natural & Social Sciences
                </p>
                <p className="text-sm font-medium text-slate-100">
                  Verified curriculum repository paired with Gemini tutoring and timed national exam preparation.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column Grade Stage Strip */}
        <section id="stages" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              stage: 'Grades 1 – 4',
              title: 'Primary Foundation',
              meta: 'Mathematics · English · Amharic · Afaan Oromoo · Environmental Science',
              accent: 'text-emerald-700 dark:text-emerald-400',
            },
            {
              stage: 'Grades 5 – 6',
              title: 'Middle Primary',
              meta: 'General Science · Social Studies · Core Languages · Arithmetic',
              accent: 'text-amber-600 dark:text-amber-400',
            },
            {
              stage: 'Grades 7 – 8',
              title: 'Junior Secondary',
              meta: 'Regional Exam Prep · ICT · Citizenship · General Science',
              accent: 'text-emerald-700 dark:text-emerald-400',
            },
            {
              stage: 'Grades 9 – 12',
              title: 'Senior Secondary',
              meta: 'Natural & Social Streams · Physics · Chemistry · Biology · Economics',
              accent: 'text-red-600 dark:text-red-400',
            },
          ].map((item) => (
            <div
              key={item.stage}
              className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className={`text-xs font-semibold tabular-nums ${item.accent}`}>{item.stage}</div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">{item.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.meta}</p>
            </div>
          ))}
        </section>

        {/* Disciplines + Auth Portal */}
        <section id="disciplines" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="rounded-xl overflow-hidden bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src="/src/assets/images/estudy_stem_lab_1796904900283.jpg"
                  alt="Science prism and geometric mathematical models"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  STEM · Grades 7–12 · Worked Solutions
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Science & Mathematics Generator
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Generate multiple-choice, fill-in-the-blank, matching, and multi-step math problems grounded in verified notes.
                </p>
              </div>
            </div>

            <div className="rounded-xl overflow-hidden bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src="/src/assets/images/estudy_humanities_archive_1796904898930.jpg"
                  alt="Ethiopian highlands map and bound study notebooks"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Languages · Humanities · Timed Exams
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Multilingual AI Personal Teacher
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Switch seamlessly between English, Afaan Oromoo, and Amharic for step-by-step explanations and answer checking.
                </p>
              </div>
            </div>

            <div className="sm:col-span-2 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Verified Curriculum
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Teachers and admins upload verified syllabus notes without fabricating textbook passages.
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Timed Mock Exams
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Unit tests, chapter tests, and Grade 8 & 12 practice exams with instant grading reports.
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Role-Based Access
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Dedicated Student, Teacher, and Admin consoles protected by Firebase rules.
                </p>
              </div>
            </div>
          </div>

          {/* Auth Portal Card */}
          <div
            id="auth-portal"
            className="lg:col-span-5 p-6 sm:p-8 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-6"
          >
            {firebaseUser && !firebaseUser.emailVerified ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <Mail className="w-5 h-5" />
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                    Verify Your Email Address
                  </h2>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  We sent a verification link to <span className="font-medium text-slate-900 dark:text-white">{firebaseUser.email}</span>. Verify your email to activate your E-STUDY workspace, or sign in with Google for instant access.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void refreshProfile()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    I Verified My Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void resendVerification().then(() => setInfoMsg('Verification email resent.'))}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Resend Link
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
                {infoMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{infoMsg}</p>}
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {authMode === 'login'
                      ? 'Sign in to E-STUDY'
                      : authMode === 'register'
                      ? 'Create Student Account'
                      : 'Reset Password'}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Access your Grade 1–12 dashboard, saved questions, and AI study planner.
                  </p>
                </div>

                {/* Google Sign-In */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogle()}
                  className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1528] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                  <span>or use email</span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                </div>

                {/* Mode Switcher */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1528]">
                  {(['login', 'register', 'reset'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setAuthMode(mode);
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        authMode === mode
                          ? 'bg-white dark:bg-[#1A2A4A] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode === 'login' ? 'Sign In' : mode === 'register' ? 'Register' : 'Recover'}
                    </button>
                  ))}
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                  {authMode === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Abebe Bikila"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Grade Level
                          </label>
                          <select
                            value={gradeLevel}
                            onChange={(e) => setGradeLevel(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-sm"
                          >
                            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                              <option key={g} value={g}>
                                Grade {g}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Language
                          </label>
                          <select
                            value={preferredLanguage}
                            onChange={(e) => setPreferredLanguage(e.target.value as StudyLanguage)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-sm"
                          >
                            <option value="en">English</option>
                            <option value="om">Afaan Oromoo</option>
                            <option value="am">አማርኛ (Amharic)</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@school.edu.et"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-sm"
                    />
                  </div>

                  {authMode !== 'reset' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1528] text-sm"
                      />
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                      {errorMsg}
                    </div>
                  )}

                  {infoMsg && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
                      {infoMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" />
                    {busy
                      ? 'Processing...'
                      : authMode === 'login'
                      ? 'Sign In with Email'
                      : authMode === 'register'
                      ? 'Create Account'
                      : 'Send Recovery Email'}
                  </button>
                </form>
              </>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>E-STUDY · Ethiopian Grade 1–12 AI Education Platform</span>
          <span>Powered by Google Gemini & Firebase</span>
        </div>
      </footer>
    </div>
  );
}
