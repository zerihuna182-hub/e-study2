import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/estudy';

export type WorkspaceTab =
  | 'dashboard'
  | 'curriculum'
  | 'tutor'
  | 'generator'
  | 'exams'
  | 'planner'
  | 'classes'
  | 'admin';

interface AppShellProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const {
    profile,
    theme,
    toggleTheme,
    logout,
    updateMyProfile,
    effectiveRole,
    previewRole,
    setPreviewRole,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }>; roles: UserRole[] }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['student', 'teacher', 'admin'] },
    { id: 'curriculum', label: 'Grade 1–12 Library', icon: BookOpen, roles: ['student', 'teacher', 'admin'] },
    { id: 'tutor', label: 'AI Personal Tutor', icon: Bot, roles: ['student', 'teacher', 'admin'] },
    { id: 'generator', label: 'Question Generator', icon: Sparkles, roles: ['student', 'teacher', 'admin'] },
    { id: 'exams', label: 'Examinations', icon: ClipboardCheck, roles: ['student', 'teacher', 'admin'] },
    { id: 'planner', label: 'Study Planner', icon: CalendarDays, roles: ['student', 'teacher', 'admin'] },
    { id: 'classes', label: 'Classes & Homework', icon: Users, roles: ['student', 'teacher', 'admin'] },
    { id: 'admin', label: 'Admin Console', icon: Shield, roles: ['admin'] },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(effectiveRole));

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            onSelectTab('dashboard');
            setMobileOpen(false);
          }}
          className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
        >
          E-STUDY
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Grade Quick Selector */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
          Active Grade Level
        </label>
        <select
          value={profile?.gradeLevel || 10}
          onChange={(e) => void updateMyProfile({ gradeLevel: Number(e.target.value) })}
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm font-medium text-slate-900 dark:text-white"
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Grade {g}
            </option>
          ))}
        </select>

        {profile?.role === 'admin' && (
          <div className="pt-2">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Workspace Role View
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1528]">
              {(['student', 'teacher', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setPreviewRole(r === 'admin' ? null : r);
                    if (r !== 'admin' && activeTab === 'admin') {
                      onSelectTab('dashboard');
                    }
                  }}
                  className={`py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    effectiveRole === r
                      ? 'bg-white dark:bg-[#1A2A4A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/estudy_student_portrait_1796904898302.jpg"
            alt={profile?.displayName || 'Student profile'}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {profile?.displayName || 'Learner'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate capitalize">
              {profile?.role || 'student'} · Grade {profile?.gradeLevel || 10}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  const activeTitle = visibleNav.find((n) => n.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1528] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-[#111D35] border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#111D35] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-[#0B1528]/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>E-STUDY</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeTitle}</span>
              </div>
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Preferred Language"
              value={profile?.preferredLanguage || 'en'}
              onChange={(e) => void updateMyProfile({ preferredLanguage: e.target.value as 'en' | 'om' | 'am' })}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111D35] text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="en">English</option>
              <option value="om">Afaan Oromoo</option>
              <option value="am">አማርኛ</option>
            </select>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
