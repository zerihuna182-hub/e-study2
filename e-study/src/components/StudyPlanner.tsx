import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { getSubjectsForGrade } from '../data/ethiopianCurriculum';
import { requestStudyPlan } from '../lib/apiClient';
import { db, handleFirestoreError, makeId, OperationType } from '../lib/firebase';
import { ExamResultItem, StudyPlanItem, StudyTaskItem } from '../types/estudy';

export function StudyPlanner() {
  const { firebaseUser, profile, aiConfig } = useAuth();
  const [grade, setGrade] = useState<number>(profile?.gradeLevel || 10);
  const subjects = useMemo(() => getSubjectsForGrade(grade, profile?.stream), [grade, profile?.stream]);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [horizon, setHorizon] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [hoursPerDay, setHoursPerDay] = useState(2.5);
  const [targetExamDate, setTargetExamDate] = useState('');

  const [plans, setPlans] = useState<StudyPlanItem[]>([]);
  const [avgScore, setAvgScore] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Custom manual task addition
  const [newTaskPlanId, setNewTaskPlanId] = useState<string>('');
  const [customDay, setCustomDay] = useState('Friday');
  const [customSubject, setCustomSubject] = useState('Mathematics');
  const [customTopic, setCustomTopic] = useState('');
  const [customDuration, setCustomDuration] = useState(45);

  useEffect(() => {
    setSelectedSubjects(subjects.slice(0, 4).map((s) => s.name));
  }, [subjects]);

  const loadPlans = async () => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    try {
      const [planSnap, resSnap] = await Promise.all([
        getDocs(query(collection(db, 'studyPlans'), where('userId', '==', uid), limit(15))),
        getDocs(query(collection(db, 'examResults'), where('studentId', '==', uid), limit(20))),
      ]);
      const loadedPlans = planSnap.docs.map((d) => d.data() as StudyPlanItem);
      setPlans(loadedPlans);
      if (loadedPlans.length > 0 && !newTaskPlanId) {
        setNewTaskPlanId(loadedPlans[0].id);
      }
      const resList = resSnap.docs.map((d) => d.data() as ExamResultItem);
      if (resList.length > 0) {
        const avg = Math.round(resList.reduce((acc, r) => acc + r.percentage, 0) / resList.length);
        setAvgScore(avg);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'studyPlans');
    }
  };

  useEffect(() => {
    void loadPlans();
  }, [firebaseUser?.uid]);

  const toggleSubjectSelection = (name: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name],
    );
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!aiConfig.enableStudyPlanner) {
      setErrorMsg('AI Study Planner is currently disabled by the administrator.');
      return;
    }
    if (selectedSubjects.length === 0) {
      setErrorMsg('Select at least one subject to build a study plan.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const aiPlan = await requestStudyPlan({
        gradeNumber: grade,
        subjects: selectedSubjects,
        horizon,
        hoursPerDay,
        targetExamDate: targetExamDate || undefined,
        averageScore: avgScore,
        model: aiConfig.activeModel,
        thinkingLevel: aiConfig.thinkingLevel,
      });

      const planId = makeId('plan');
      const tasks: StudyTaskItem[] = aiPlan.tasks.map((t, i) => ({
        id: `t_${i + 1}_${Date.now()}`,
        dayLabel: t.dayLabel,
        subjectName: t.subjectName,
        topic: t.topic,
        durationMinutes: Number(t.durationMinutes || 45),
        taskType: t.taskType || 'review',
        completed: false,
      }));

      await setDoc(doc(db, 'studyPlans', planId), {
        id: planId,
        userId: firebaseUser.uid,
        title: aiPlan.title || `Grade ${grade} ${horizon} study plan`,
        horizon,
        gradeNumber: grade,
        ...(targetExamDate ? { targetExamDate } : {}),
        hoursPerDay,
        tasks,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadPlans();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate study plan.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTask = async (plan: StudyPlanItem, taskId: string) => {
    const updatedTasks = plan.tasks.map((t) =>
      t.id === taskId ? { ...t, completed: !t.completed } : t,
    );
    try {
      await updateDoc(doc(db, 'studyPlans', plan.id), {
        tasks: updatedTasks,
        updatedAt: serverTimestamp(),
      });
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, tasks: updatedTasks } : p)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `studyPlans/${plan.id}`);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const plan = plans.find((p) => p.id === newTaskPlanId);
    if (!plan || !customTopic.trim()) return;
    const newTask: StudyTaskItem = {
      id: makeId('task'),
      dayLabel: customDay.trim() || 'Today',
      subjectName: customSubject,
      topic: customTopic.trim(),
      durationMinutes: Number(customDuration || 45),
      taskType: 'review',
      completed: false,
    };
    const updatedTasks = [...plan.tasks, newTask];
    try {
      await updateDoc(doc(db, 'studyPlans', plan.id), {
        tasks: updatedTasks,
        updatedAt: serverTimestamp(),
      });
      setCustomTopic('');
      await loadPlans();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `studyPlans/${plan.id}`);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    try {
      await deleteDoc(doc(db, 'studyPlans', planId));
      await loadPlans();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `studyPlans/${planId}`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* AI Planner Builder */}
      <div className="lg:col-span-4 space-y-6">
        <form
          onSubmit={(e) => void handleGeneratePlan(e)}
          className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              AI Study Planner
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Grade</label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Plan Horizon</label>
              <select
                value={horizon}
                onChange={(e) => setHorizon(e.target.value as typeof horizon)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Hours / Day
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={14}
                value={hoursPerDay}
                onChange={(e) => setHoursPerDay(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Exam Date
              </label>
              <input
                type="date"
                value={targetExamDate}
                onChange={(e) => setTargetExamDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Subjects to Include
            </label>
            <div className="grid grid-cols-2 gap-2">
              {subjects.map((s) => {
                const active = selectedSubjects.includes(s.name);
                return (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => toggleSubjectSelection(s.name)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium text-left truncate transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Building Schedule...' : 'Generate Study Plan'}
          </button>
        </form>

        {plans.length > 0 && (
          <form
            onSubmit={(e) => void handleAddTask(e)}
            className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Add Custom Study Task
            </h3>
            <select
              value={newTaskPlanId}
              onChange={(e) => setNewTaskPlanId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customDay}
                onChange={(e) => setCustomDay(e.target.value)}
                placeholder="Day / Time"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
              />
              <input
                type="number"
                min={10}
                max={240}
                value={customDuration}
                onChange={(e) => setCustomDuration(Number(e.target.value))}
                placeholder="Minutes"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs tabular-nums"
              />
            </div>
            <select
              value={customSubject}
              onChange={(e) => setCustomSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
            >
              {subjects.map((s) => (
                <option key={s.code} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Topic or exercise goal"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task to Plan
            </button>
          </form>
        )}
      </div>

      {/* Saved Study Plans List */}
      <div className="lg:col-span-8 space-y-6">
        {plans.length === 0 ? (
          <div className="p-12 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 text-center space-y-2">
            <CalendarDays className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              No Study Plans Created Yet
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Choose your Grade {grade} subjects, daily study hours, and horizon on the left to generate an editable study plan.
            </p>
          </div>
        ) : (
          plans.map((plan) => {
            const done = plan.tasks.filter((t) => t.completed).length;
            const pct = plan.tasks.length > 0 ? Math.round((done / plan.tasks.length) * 100) : 0;
            return (
              <div
                key={plan.id}
                className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                      {plan.horizon} · Grade {plan.gradeNumber} · {plan.hoursPerDay} hrs/day
                      {plan.targetExamDate ? ` · Exam ${plan.targetExamDate}` : ''}
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {plan.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {pct}% ({done}/{plan.tasks.length})
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeletePlan(plan.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                      aria-label="Delete study plan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {plan.tasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => void handleToggleTask(plan, task.id)}
                      className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/30 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            task.completed ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-medium truncate ${
                              task.completed
                                ? 'line-through text-slate-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {task.subjectName}: {task.topic}
                          </div>
                          <div className="text-xs text-slate-500 capitalize">
                            {task.dayLabel} · {task.taskType.replace('_', ' ')}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                        {task.durationMinutes} min
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
