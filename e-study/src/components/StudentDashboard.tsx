import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { getSubjectsForGrade } from '../data/ethiopianCurriculum';
import { requestRecommendations } from '../lib/apiClient';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AchievementItem,
  AnnouncementItem,
  ExamResultItem,
  FlashcardItem,
  QuestionItem,
  StudyPlanItem,
} from '../types/estudy';
import { WorkspaceTab } from './AppShell';

interface StudentDashboardProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

export function StudentDashboard({ onNavigate }: StudentDashboardProps) {
  const { firebaseUser, profile, aiConfig } = useAuth();
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<ExamResultItem[]>([]);
  const [plans, setPlans] = useState<StudyPlanItem[]>([]);
  const [savedQuestions, setSavedQuestions] = useState<QuestionItem[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [recommendations, setRecommendations] = useState<
    { subjectName: string; topic: string; reason: string; suggestedAction: string }[]
  >([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');

  const gradeLevel = profile?.gradeLevel || 10;
  const subjects = useMemo(
    () => getSubjectsForGrade(gradeLevel, profile?.stream),
    [gradeLevel, profile?.stream],
  );

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      try {
        const [resSnap, planSnap, qSnap, cardSnap, achSnap, annSnap] = await Promise.all([
          getDocs(query(collection(db, 'examResults'), where('studentId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'studyPlans'), where('userId', '==', uid), limit(10))),
          getDocs(query(collection(db, 'questions'), where('ownerId', '==', uid), limit(50))),
          getDocs(query(collection(db, 'flashcards'), where('ownerId', '==', uid), limit(50))),
          getDocs(query(collection(db, 'achievements'), where('userId', '==', uid), limit(20))),
          getDocs(query(collection(db, 'announcements'), where('targetGrade', '>=', 0), orderBy('targetGrade'), limit(10))),
        ]);
        if (!active) return;
        setResults(resSnap.docs.map((d) => d.data() as ExamResultItem));
        setPlans(planSnap.docs.map((d) => d.data() as StudyPlanItem));
        setSavedQuestions(qSnap.docs.map((d) => d.data() as QuestionItem));
        setFlashcards(cardSnap.docs.map((d) => d.data() as FlashcardItem));
        setAchievements(achSnap.docs.map((d) => d.data() as AchievementItem));
        setAnnouncements(annSnap.docs.map((d) => d.data() as AnnouncementItem));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'dashboard');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const avgScore = useMemo(() => {
    if (results.length === 0) return 0;
    const sum = results.reduce((acc, r) => acc + (r.percentage || 0), 0);
    return Math.round(sum / results.length);
  }, [results]);

  const allTasks = useMemo(() => plans.flatMap((p) => p.tasks || []), [plans]);
  const completedTasks = useMemo(() => allTasks.filter((t) => t.completed).length, [allTasks]);
  const studyCompletionPct = allTasks.length > 0 ? Math.round((completedTasks / allTasks.length) * 100) : 0;

  const scoreTrendData = useMemo(() => {
    if (results.length === 0) {
      return subjects.slice(0, 5).map((s) => ({
        label: s.code,
        score: 0,
      }));
    }
    return results.slice(-8).map((r, i) => ({
      label: r.examTitle.slice(0, 12) || `Exam ${i + 1}`,
      score: Math.round(r.percentage),
    }));
  }, [results, subjects]);

  const subjectBreakdownData = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    results.forEach((r) => {
      const cur = map.get(r.subjectName) || { total: 0, count: 0 };
      cur.total += r.percentage;
      cur.count += 1;
      map.set(r.subjectName, cur);
    });
    return subjects.slice(0, 6).map((s) => {
      const entry = map.get(s.name);
      return {
        subject: s.name.length > 10 ? s.name.slice(0, 10) : s.name,
        average: entry ? Math.round(entry.total / entry.count) : 0,
      };
    });
  }, [results, subjects]);

  const handleGenerateRecommendations = async () => {
    setRecLoading(true);
    setRecError('');
    try {
      const recs = await requestRecommendations({
        gradeNumber: gradeLevel,
        subjects: subjects.map((s) => s.name),
        recentScores: results.map((r) => ({
          subjectName: r.subjectName,
          percentage: r.percentage,
          examTitle: r.examTitle,
        })),
        model: aiConfig.activeModel,
      });
      setRecommendations(recs);
    } catch (err: any) {
      setRecError(err?.message || 'Could not load AI lesson recommendations.');
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="p-6 sm:p-8 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Grade {gradeLevel} · {subjects.length} Active Subjects · {profile?.preferredLanguage === 'om' ? 'Afaan Oromoo' : profile?.preferredLanguage === 'am' ? 'አማርኛ' : 'English'}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Welcome back, {profile?.displayName || 'Student'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Stay on track with your Ethiopian Grade {gradeLevel} curriculum, timed examinations, and personalized study goals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('tutor')}
            className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Ask AI Tutor
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exams')}
            className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
          >
            Take Practice Exam
          </button>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Average Performance</span>
            <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : `${avgScore}%`}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Across {results.length} completed exam{results.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Completed Exams</span>
            <ClipboardCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : results.length}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unit, chapter & mock tests
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Study Plan Progress</span>
            <CalendarDays className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : `${studyCompletionPct}%`}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completedTasks} of {allTasks.length} scheduled tasks done
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Saved Study Assets</span>
            <BookOpen className="w-4 h-4 text-red-600 dark:text-red-400" />
          </div>
          <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : savedQuestions.length + flashcards.length}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {savedQuestions.length} questions · {flashcards.length} flashcards
          </p>
        </div>
      </section>

      {/* Grade Subjects Quick Strip */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Grade {gradeLevel} Subjects
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Open Curriculum Library
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {subjects.map((sub) => (
            <button
              key={sub.code}
              type="button"
              onClick={() => onNavigate('curriculum')}
              className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-600 dark:hover:border-emerald-500 bg-slate-50/60 dark:bg-[#0B1528] transition-colors"
            >
              <div className="font-mono text-xs text-slate-500 dark:text-slate-400">{sub.code}</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                {sub.name}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Performance Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Examination Score Progression
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Percentage scores across recent unit, chapter, and mock exams
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={scoreTrendData}>
                <defs>
                  <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16a34a" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#64748b" />
                <Tooltip />
                <Area type="monotone" dataKey="score" stroke="#15803d" strokeWidth={2} fill="url(#scoreFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Subject Mastery Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Average exam performance per Grade {gradeLevel} subject
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectBreakdownData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="subject" tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#64748b" />
                <Tooltip />
                <Bar dataKey="average" fill="#eab308" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Schedule, Activities, Achievements & AI Recommendations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* AI Recommended Lessons */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                AI Recommended Focus Areas
              </h3>
            </div>
            <button
              type="button"
              disabled={recLoading}
              onClick={() => void handleGenerateRecommendations()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {recLoading ? 'Analyzing...' : 'Refresh Recommendations'}
            </button>
          </div>

          {recError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {recError}
            </div>
          )}

          {recommendations.length === 0 ? (
            <div className="py-8 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Request Gemini recommendations based on your Grade {gradeLevel} subjects and exam scores.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recommendations.map((rec, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rec.subjectName} — {rec.topic}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{rec.reason}</p>
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Next step: {rec.suggestedAction}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Study Schedule & Recent Activity */}
        <div className="lg:col-span-6 space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Upcoming Study Schedule
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Manage Planner
              </button>
            </div>
            {allTasks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No study plan saved yet. Generate a daily, weekly, or monthly plan in Study Planner.
              </p>
            ) : (
              <div className="space-y-2">
                {allTasks.slice(0, 4).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          t.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                      <span className={`truncate ${t.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                        {t.subjectName}: {t.topic}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {t.dayLabel} · {t.durationMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Achievements & Announcements
              </h3>
            </div>
            {achievements.length === 0 && announcements.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Complete practice questions, exams, and study plans to earn milestone achievements.
              </p>
            ) : (
              <div className="space-y-3">
                {achievements.slice(0, 3).map((a) => (
                  <div key={a.id} className="text-xs flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{a.title}</span>
                    <span className="text-amber-600 dark:text-amber-400">Earned</span>
                  </div>
                ))}
                {announcements.slice(0, 3).map((ann) => (
                  <div key={ann.id} className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{ann.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{ann.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
