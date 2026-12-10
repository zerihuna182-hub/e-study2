import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, Cpu, Shield, Users } from 'lucide-react';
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
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AiConfig,
  ExamResultItem,
  LessonItem,
  QuestionItem,
  UserProfile,
  UserRole,
} from '../types/estudy';

export function AdminConsole() {
  const { firebaseUser, aiConfig } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [examResults, setExamResults] = useState<ExamResultItem[]>([]);

  const [activeModel, setActiveModel] = useState<AiConfig['activeModel']>(aiConfig.activeModel);
  const [thinkingLevel, setThinkingLevel] = useState<AiConfig['thinkingLevel']>(aiConfig.thinkingLevel);
  const [dailyLimit, setDailyLimit] = useState<number>(aiConfig.dailyRequestsPerUser);
  const [enableTutor, setEnableTutor] = useState<boolean>(aiConfig.enableTutor);
  const [enableQuestionGenerator, setEnableQuestionGenerator] = useState<boolean>(aiConfig.enableQuestionGenerator);
  const [enableStudyPlanner, setEnableStudyPlanner] = useState<boolean>(aiConfig.enableStudyPlanner);
  const [statusMsg, setStatusMsg] = useState('');

  const loadAdminData = async () => {
    try {
      const [userSnap, lessonSnap, qSnap, resSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(50))),
        getDocs(query(collection(db, 'lessons'), limit(50))),
        getDocs(query(collection(db, 'questions'), limit(50))),
        getDocs(query(collection(db, 'examResults'), limit(50))),
      ]);
      setUsers(userSnap.docs.map((d) => d.data() as UserProfile));
      setLessons(lessonSnap.docs.map((d) => d.data() as LessonItem));
      setQuestions(qSnap.docs.map((d) => d.data() as QuestionItem));
      setExamResults(resSnap.docs.map((d) => d.data() as ExamResultItem));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_console');
    }
  };

  useEffect(() => {
    void loadAdminData();
  }, []);

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setStatusMsg('');
    try {
      await setDoc(doc(db, 'aiConfig', 'default'), {
        activeModel,
        thinkingLevel,
        dailyRequestsPerUser: Number(dailyLimit),
        enableTutor,
        enableQuestionGenerator,
        enableStudyPlanner,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg('Gemini AI configuration updated in Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'aiConfig/default');
    }
  };

  const handleChangeRole = async (target: UserProfile, nextRole: UserRole) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      if (nextRole === 'admin') {
        await setDoc(doc(db, 'admins', target.uid), {
          uid: target.uid,
          email: target.email,
          grantedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(doc(db, 'admins', target.uid)).catch(() => undefined);
      }
      setStatusMsg(`Updated ${target.displayName} role to ${nextRole}.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
    }
  };

  const handleApproveLesson = async (lesson: LessonItem) => {
    try {
      await updateDoc(doc(db, 'lessons', lesson.id), {
        verified: !lesson.verified,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Lesson "${lesson.title}" marked ${!lesson.verified ? 'verified' : 'unverified'}.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `lessons/${lesson.id}`);
    }
  };

  const handleApproveQuestion = async (q: QuestionItem) => {
    try {
      await updateDoc(doc(db, 'questions', q.id), {
        reviewed: !q.reviewed,
        visibility: !q.reviewed ? 'curriculum' : 'private',
      });
      setStatusMsg(`Question review status updated.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `questions/${q.id}`);
    }
  };

  const analyticsByGrade = Array.from({ length: 12 }, (_, idx) => {
    const g = idx + 1;
    const matches = examResults.filter((r) => r.gradeNumber === g);
    const avg = matches.length
      ? Math.round(matches.reduce((acc, r) => acc + r.percentage, 0) / matches.length)
      : 0;
    return { grade: `G${g}`, average: avg, attempts: matches.length };
  });

  return (
    <div className="space-y-8">
      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Registered Accounts</div>
          <div className="font-mono text-3xl font-bold mt-1 tabular-nums">{users.length}</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Curriculum Lessons</div>
          <div className="font-mono text-3xl font-bold mt-1 tabular-nums">{lessons.length}</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Saved Questions</div>
          <div className="font-mono text-3xl font-bold mt-1 tabular-nums">{questions.length}</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Exam Submissions</div>
          <div className="font-mono text-3xl font-bold mt-1 tabular-nums">{examResults.length}</div>
        </div>
      </section>

      {/* AI Configuration + Analytics Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => void handleSaveAiConfig(e)}
          className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Gemini AI Settings
            </h2>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure the server-side Gemini model and usage limits. Usage is subject to your Google AI Studio quota tier.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Active Gemini Model
            </label>
            <select
              value={activeModel}
              onChange={(e) => setActiveModel(e.target.value as AiConfig['activeModel'])}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Balanced / Free-Tier Eligible)</option>
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fast Low-Latency)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Thinking Level
              </label>
              <select
                value={thinkingLevel}
                onChange={(e) => setThinkingLevel(e.target.value as AiConfig['thinkingLevel'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              >
                <option value="LOW">LOW (Fastest)</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH (Deep Reasoning)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Daily Limit / User
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            {[
              { label: 'Enable AI Personal Tutor', checked: enableTutor, set: setEnableTutor },
              { label: 'Enable Question Generator', checked: enableQuestionGenerator, set: setEnableQuestionGenerator },
              { label: 'Enable AI Study Planner', checked: enableStudyPlanner, set: setEnableStudyPlanner },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                {item.label}
              </label>
            ))}
          </div>

          <button
            type="submit"
            className="w-full px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
          >
            Save AI Settings
          </button>
        </form>

        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Average Exam Score by Grade (1–12)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analyticsByGrade}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="grade" tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#64748b" />
                <Tooltip />
                <Bar dataKey="average" fill="#15803d" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* User & Role Management */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Manage Students, Teachers & Administrators
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 px-3 font-medium">Name</th>
                <th className="py-2.5 px-3 font-medium">Email</th>
                <th className="py-2.5 px-3 font-medium">Grade</th>
                <th className="py-2.5 px-3 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{u.displayName}</td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{u.email}</td>
                  <td className="py-2.5 px-3 tabular-nums">Grade {u.gradeLevel}</td>
                  <td className="py-2.5 px-3">
                    <select
                      value={u.role}
                      onChange={(e) => void handleChangeRole(u, e.target.value as UserRole)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs font-medium"
                    >
                      <option value="student">student</option>
                      <option value="teacher">teacher</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Curriculum & Question Review */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-500" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Verify Curriculum Materials
            </h3>
          </div>
          {lessons.length === 0 ? (
            <p className="text-sm text-slate-500">No curriculum lessons uploaded yet.</p>
          ) : (
            <div className="space-y-3">
              {lessons.map((l) => (
                <div key={l.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{l.title}</div>
                    <div className="text-xs text-slate-500 truncate">
                      Grade {l.gradeNumber} · {l.sourceCitation}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleApproveLesson(l)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${
                      l.verified
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    {l.verified ? 'Verified' : 'Approve'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Review Question Bank
            </h3>
          </div>
          {questions.length === 0 ? (
            <p className="text-sm text-slate-500">No saved questions submitted yet.</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {questions.slice(0, 15).map((q) => (
                <div key={q.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">
                      Grade {q.gradeNumber} · {q.subjectName} · {q.topic}
                    </div>
                    <div className="text-sm font-medium line-clamp-2 mt-0.5">{q.prompt}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleApproveQuestion(q)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0"
                  >
                    {q.reviewed ? 'Curriculum' : 'Publish'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
