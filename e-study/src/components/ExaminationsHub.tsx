import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Clock, ClipboardCheck, Play, Sparkles, XCircle } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { getSubjectsForGrade } from '../data/ethiopianCurriculum';
import { requestGeneratedExam } from '../lib/apiClient';
import { db, handleFirestoreError, makeId, OperationType } from '../lib/firebase';
import {
  ClassroomItem,
  ExamAnswerRecord,
  ExamItem,
  ExamQuestionItem,
  ExamResultItem,
  ExamType,
} from '../types/estudy';

export function ExaminationsHub() {
  const { firebaseUser, profile, effectiveRole, aiConfig } = useAuth();
  const [subTab, setSubTab] = useState<'create' | 'library' | 'history'>('create');
  const [grade, setGrade] = useState<number>(profile?.gradeLevel || 10);
  const subjects = useMemo(() => getSubjectsForGrade(grade, profile?.stream), [grade, profile?.stream]);
  const [subjectName, setSubjectName] = useState(subjects[0]?.name || 'Mathematics');
  const [examType, setExamType] = useState<ExamType>('practice');
  const [topics, setTopics] = useState('');
  const [questionCount, setQuestionCount] = useState(10);
  const [verifiedContext, setVerifiedContext] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'class' | 'public'>('private');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [teacherClasses, setTeacherClasses] = useState<ClassroomItem[]>([]);

  const [exams, setExams] = useState<ExamItem[]>([]);
  const [results, setResults] = useState<ExamResultItem[]>([]);
  const [activeExam, setActiveExam] = useState<ExamItem | null>(null);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [latestReport, setLatestReport] = useState<ExamResultItem | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!subjects.some((s) => s.name === subjectName)) {
      setSubjectName(subjects[0]?.name || 'Mathematics');
    }
  }, [subjects, subjectName]);

  const loadExamsAndHistory = async () => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    try {
      const [ownExamsSnap, pubExamsSnap, resSnap] = await Promise.all([
        getDocs(query(collection(db, 'exams'), where('ownerId', '==', uid), limit(30))),
        getDocs(query(collection(db, 'exams'), where('visibility', '==', 'public'), limit(30))),
        getDocs(query(collection(db, 'examResults'), where('studentId', '==', uid), limit(40))),
      ]);
      const mergedMap = new Map<string, ExamItem>();
      ownExamsSnap.docs.forEach((d) => mergedMap.set(d.id, d.data() as ExamItem));
      pubExamsSnap.docs.forEach((d) => mergedMap.set(d.id, d.data() as ExamItem));
      setExams(Array.from(mergedMap.values()));
      setResults(resSnap.docs.map((d) => d.data() as ExamResultItem));

      if (effectiveRole === 'teacher' || effectiveRole === 'admin') {
        const clsSnap = await getDocs(
          query(collection(db, 'classes'), where('teacherId', '==', uid), limit(20)),
        );
        setTeacherClasses(clsSnap.docs.map((d) => d.data() as ClassroomItem));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'exams');
    }
  };

  useEffect(() => {
    void loadExamsAndHistory();
  }, [firebaseUser?.uid, effectiveRole]);

  // Countdown Timer when an exam is running
  useEffect(() => {
    if (!activeExam) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam]);

  const handleGenerateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !topics.trim()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const generated = await requestGeneratedExam({
        gradeNumber: grade,
        subjectName,
        examType,
        topics: topics.trim(),
        questionCount,
        verifiedContext: verifiedContext.trim() || undefined,
        model: aiConfig.activeModel,
        thinkingLevel: aiConfig.thinkingLevel,
      });

      const examId = makeId('exam');
      const normalizedQuestions: ExamQuestionItem[] = generated.questions.map((q, idx) => ({
        id: `q_${idx + 1}`,
        prompt: q.prompt,
        questionType: q.questionType || 'mcq',
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        marks: Number(q.marks || 1),
        topic: q.topic || topics.trim(),
      }));
      const totalMarks = normalizedQuestions.reduce((acc, q) => acc + q.marks, 0);

      const newExam: ExamItem = {
        id: examId,
        ownerId: firebaseUser.uid,
        ...(selectedClassId && visibility === 'class' ? { classId: selectedClassId } : {}),
        title: generated.title || `Grade ${grade} ${subjectName} ${examType.toUpperCase()}`,
        examType,
        gradeNumber: grade,
        subjectName,
        durationMinutes: Math.min(Math.max(5, Number(generated.recommendedMinutes || 20)), 180),
        totalMarks,
        questions: normalizedQuestions,
        visibility: effectiveRole === 'student' ? 'private' : visibility,
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'exams', examId), newExam);
      await loadExamsAndHistory();
      startExam(newExam);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate examination.');
    } finally {
      setLoading(false);
    }
  };

  const startExam = (exam: ExamItem) => {
    setLatestReport(null);
    setUserAnswers({});
    setActiveExam(exam);
    setSecondsLeft(exam.durationMinutes * 60);
    setStartedAtMs(Date.now());
  };

  const handleSubmitExam = async () => {
    if (!activeExam || !firebaseUser) return;
    const exam = activeExam;
    setActiveExam(null);

    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
    let score = 0;
    const answerRecords: ExamAnswerRecord[] = exam.questions.map((q) => {
      const given = (userAnswers[q.id] || '').trim();
      const expected = (q.correctAnswer || '').trim();
      let isCorrect = false;
      if (q.questionType === 'mcq' || q.questionType === 'true_false') {
        isCorrect = given.toLowerCase() === expected.toLowerCase();
      } else {
        // Basic keyword match for open responses; teachers can review
        isCorrect =
          given.length > 0 &&
          (given.toLowerCase() === expected.toLowerCase() ||
            expected.toLowerCase().includes(given.toLowerCase()));
      }
      const marksAwarded = isCorrect ? q.marks : 0;
      score += marksAwarded;
      return {
        questionId: q.id,
        userAnswer: given || '(Unanswered)',
        isCorrect,
        marksAwarded,
      };
    });

    const percentage = Math.round((score / Math.max(1, exam.totalMarks)) * 100);
    const resultId = makeId('res');
    const resultDoc: ExamResultItem = {
      id: resultId,
      examId: exam.id,
      studentId: firebaseUser.uid,
      studentName: profile?.displayName || 'Student',
      ...(exam.ownerId !== firebaseUser.uid ? { teacherId: exam.ownerId } : {}),
      ...(exam.classId ? { classId: exam.classId } : {}),
      examTitle: exam.title,
      examType: exam.examType,
      gradeNumber: exam.gradeNumber,
      subjectName: exam.subjectName,
      score,
      totalMarks: exam.totalMarks,
      percentage,
      timeSpentSeconds,
      answers: answerRecords,
      reviewed: false,
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'examResults', resultId), resultDoc);
      if (percentage >= 80) {
        const achId = `ach_high_${exam.id}`;
        await setDoc(doc(db, 'achievements', achId), {
          id: achId,
          userId: firebaseUser.uid,
          badgeKey: 'exam_excellence',
          title: `Honors in ${exam.subjectName}`,
          description: `Scored ${percentage}% on ${exam.title}.`,
          earnedAt: serverTimestamp(),
        });
      }
      setLatestReport({ ...resultDoc });
      await loadExamsAndHistory();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `examResults/${resultId}`);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Active Exam Runner View
  if (activeExam) {
    const lowTime = secondsLeft < 120;
    return (
      <div className="space-y-6">
        <div className="sticky top-16 z-10 p-4 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Grade {activeExam.gradeNumber} · {activeExam.subjectName} · {activeExam.examType.toUpperCase()}
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {activeExam.title}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                lowTime
                  ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatTimer(secondsLeft)}</span>
              {lowTime && <span className="text-xs font-sans">Low Time</span>}
            </div>
            <button
              type="button"
              onClick={() => void handleSubmitExam()}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
            >
              Submit Examination
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {activeExam.questions.map((q, idx) => (
            <div
              key={q.id}
              className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                Question {idx + 1} of {activeExam.questions.length} · {q.marks} mark{q.marks > 1 ? 's' : ''} · {q.topic}
              </div>
              <p className="text-base font-medium text-slate-900 dark:text-white whitespace-pre-wrap">
                {q.prompt}
              </p>

              {Array.isArray(q.options) && q.options.length > 0 ? (
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() => setUserAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                      className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                        userAnswers[q.id] === opt
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 font-medium text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={userAnswers[q.id] || ''}
                  onChange={(e) => setUserAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Enter your answer..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#111D35] w-fit">
        {([
          { id: 'create', label: 'Build & Start Exam' },
          { id: 'library', label: `Available Exams (${exams.length})` },
          { id: 'history', label: `Score History (${results.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === t.id
                ? 'bg-white dark:bg-[#1A2A4A] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Latest Score Report */}
      {latestReport && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-emerald-600/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Award className="w-7 h-7 text-amber-500" />
              <div>
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Examination Score Report
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {latestReport.examTitle}
                </h3>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-3xl font-bold text-slate-900 dark:text-white">
                {latestReport.percentage}%
              </div>
              <div className="text-xs text-slate-500">
                {latestReport.score} / {latestReport.totalMarks} marks · {Math.round(latestReport.timeSpentSeconds / 60)}m spent
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {exams
              .find((e) => e.id === latestReport.examId)
              ?.questions.map((q, idx) => {
                const ans = latestReport.answers.find((a) => a.questionId === q.id);
                return (
                  <div key={q.id} className="py-3 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      {ans?.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Correct ({ans.marksAwarded}/{q.marks})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                          <XCircle className="w-3.5 h-3.5" /> Incorrect (0/{q.marks})
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {idx + 1}. {q.prompt}
                    </p>
                    <p className="text-xs text-slate-500">
                      Your answer: {ans?.userAnswer} · Correct answer: {q.correctAnswer}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{q.explanation}</p>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {subTab === 'create' && (
        <form
          onSubmit={(e) => void handleGenerateExam(e)}
          className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-5 max-w-3xl"
        >
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Configure Examination
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Subject</label>
              <select
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Exam Type</label>
              <select
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExamType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              >
                <option value="unit">Unit Test</option>
                <option value="chapter">Chapter Test</option>
                <option value="practice">Practice Exam</option>
                <option value="mock">Mock Examination</option>
                <option value="final">Final Examination</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Units / Topics Covered
              </label>
              <input
                type="text"
                required
                value={topics}
                onChange={(e) => setTopics(e.target.value)}
                placeholder="e.g. Kinematics, Newton's Laws, Work and Energy"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Questions (3–25)
              </label>
              <input
                type="number"
                min={3}
                max={25}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm tabular-nums"
              />
            </div>
          </div>

          {(effectiveRole === 'teacher' || effectiveRole === 'admin') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Exam Visibility
                </label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                >
                  <option value="private">Private Draft</option>
                  <option value="class">Assigned Class</option>
                  <option value="public">All Grade Students</option>
                </select>
              </div>
              {visibility === 'class' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Select Class
                  </label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                  >
                    <option value="">-- Choose class --</option>
                    {teacherClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Grade {c.gradeNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Verified Reference Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={verifiedContext}
              onChange={(e) => setVerifiedContext(e.target.value)}
              placeholder="Paste verified textbook notes to base the exam strictly on uploaded curriculum content..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Preparing Examination...' : 'Generate & Start Timed Exam'}
          </button>
        </form>
      )}

      {subTab === 'library' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exams.length === 0 ? (
            <div className="md:col-span-2 p-10 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No examinations saved yet. Create a timed exam on the first tab.
            </div>
          ) : (
            exams.map((exam) => (
              <div
                key={exam.id}
                className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Grade {exam.gradeNumber} · {exam.subjectName} · {exam.examType}
                  </div>
                  <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                    {exam.title}
                  </h4>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {exam.questions.length} questions · {exam.durationMinutes} min · {exam.totalMarks} marks
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam(exam)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'history' && (
        <div className="rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {results.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No exam attempts recorded yet.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Examination</th>
                  <th className="py-3 px-4 font-medium">Grade & Subject</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium text-right">Percentage</th>
                  <th className="py-3 px-4 font-medium">Teacher Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{r.examTitle}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      Grade {r.gradeNumber} · {r.subjectName}
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-300">{r.examType}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {r.score}/{r.totalMarks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={
                          r.percentage >= 75
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : r.percentage >= 50
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {r.percentage}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {r.teacherFeedback || (r.reviewed ? 'Reviewed' : 'Auto-graded')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
