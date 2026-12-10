import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, CheckCircle2, HelpCircle, Sparkles, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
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
import { GeneratedQuestionDto, requestGeneratedQuestions } from '../lib/apiClient';
import { db, handleFirestoreError, makeId, OperationType } from '../lib/firebase';
import { DifficultyLevel, LessonItem, QuestionItem, QuestionType } from '../types/estudy';

interface QuestionGeneratorProps {
  initialContext?: {
    subjectName: string;
    verifiedContext: string;
    topic: string;
    citation: string;
  } | null;
}

export function QuestionGenerator({ initialContext }: QuestionGeneratorProps) {
  const { firebaseUser, profile, aiConfig } = useAuth();
  const [tab, setTab] = useState<'generate' | 'saved'>('generate');
  const [grade, setGrade] = useState<number>(profile?.gradeLevel || 10);
  const subjects = useMemo(() => getSubjectsForGrade(grade, profile?.stream), [grade, profile?.stream]);
  const [subjectName, setSubjectName] = useState(initialContext?.subjectName || subjects[0]?.name || 'Mathematics');
  const [unitTitle, setUnitTitle] = useState('Unit 1');
  const [chapterTitle, setChapterTitle] = useState('Chapter 1');
  const [topic, setTopic] = useState(initialContext?.topic || '');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [questionType, setQuestionType] = useState<QuestionType>('mcq');
  const [count, setCount] = useState(5);
  const [verifiedContext, setVerifiedContext] = useState(initialContext?.verifiedContext || '');
  const [sourceCitation, setSourceCitation] = useState(initialContext?.citation || '');
  const [verifiedLessons, setVerifiedLessons] = useState<LessonItem[]>([]);

  const [generated, setGenerated] = useState<GeneratedQuestionDto[]>([]);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<number, string>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<number, boolean>>({});
  const [savedQuestions, setSavedQuestions] = useState<QuestionItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (initialContext) {
      setSubjectName(initialContext.subjectName);
      setVerifiedContext(initialContext.verifiedContext);
      setTopic(initialContext.topic);
      setSourceCitation(initialContext.citation);
    }
  }, [initialContext]);

  useEffect(() => {
    if (!subjects.some((s) => s.name === subjectName)) {
      setSubjectName(subjects[0]?.name || 'Mathematics');
    }
  }, [subjects, subjectName]);

  const loadSavedAndLessons = async () => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    try {
      const [qSnap, lessonSnap] = await Promise.all([
        getDocs(query(collection(db, 'questions'), where('ownerId', '==', uid), limit(60))),
        getDocs(query(collection(db, 'lessons'), where('verified', '==', true), limit(40))),
      ]);
      setSavedQuestions(qSnap.docs.map((d) => d.data() as QuestionItem));
      setVerifiedLessons(
        lessonSnap.docs.map((d) => d.data() as LessonItem).filter((l) => l.gradeNumber === grade),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'questions');
    }
  };

  useEffect(() => {
    void loadSavedAndLessons();
  }, [firebaseUser?.uid, grade]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiConfig.enableQuestionGenerator) {
      setErrorMsg('Question Generator is currently disabled by the platform administrator.');
      return;
    }
    if (!topic.trim()) return;
    setLoading(true);
    setErrorMsg('');
    setPracticeAnswers({});
    setRevealed({});
    setSavedIds({});

    try {
      const questions = await requestGeneratedQuestions({
        gradeNumber: grade,
        subjectName,
        unitTitle: unitTitle.trim(),
        chapterTitle: chapterTitle.trim(),
        topic: topic.trim(),
        difficulty,
        questionType,
        count,
        verifiedContext: verifiedContext.trim() || undefined,
        sourceCitation: sourceCitation.trim() || undefined,
        model: aiConfig.activeModel,
        thinkingLevel: aiConfig.thinkingLevel,
      });
      setGenerated(questions);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Question generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveQuestion = async (q: GeneratedQuestionDto, index: number) => {
    if (!firebaseUser) return;
    const id = makeId('q');
    try {
      await setDoc(doc(db, 'questions', id), {
        id,
        ownerId: firebaseUser.uid,
        gradeNumber: grade,
        subjectName,
        unitTitle: unitTitle.trim(),
        chapterTitle: chapterTitle.trim(),
        topic: q.topic || topic.trim(),
        questionType: questionType,
        difficulty: difficulty,
        prompt: q.prompt,
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        marks: Number(q.marks || 1),
        visibility: 'private',
        reviewed: false,
        createdAt: serverTimestamp(),
      });
      setSavedIds((prev) => ({ ...prev, [index]: true }));
      await loadSavedAndLessons();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `questions/${id}`);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'questions', id));
      await loadSavedAndLessons();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `questions/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#111D35]">
          <button
            type="button"
            onClick={() => setTab('generate')}
            className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'generate'
                ? 'bg-white dark:bg-[#1A2A4A] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Generate with Gemini
          </button>
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === 'saved'
                ? 'bg-white dark:bg-[#1A2A4A] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Saved Question Bank ({savedQuestions.length})
          </button>
        </div>
      </div>

      {tab === 'generate' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Question Parameters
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
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Unit</label>
                <input
                  type="text"
                  value={unitTitle}
                  onChange={(e) => setUnitTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Chapter</label>
                <input
                  type="text"
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Topic</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Quadratic Equations, Photosynthesis, Ethiopian Rift Valley"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Type</label>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value as QuestionType)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
                >
                  <option value="mcq">Multiple Choice</option>
                  <option value="true_false">True / False</option>
                  <option value="fill_blank">Fill in Blank</option>
                  <option value="matching">Matching</option>
                  <option value="short_answer">Short Answer</option>
                  <option value="essay">Essay</option>
                  <option value="math_problem">Math Problem</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Count</label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs tabular-nums"
                />
              </div>
            </div>

            {verifiedLessons.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Attach Verified Curriculum Lesson
                </label>
                <select
                  onChange={(e) => {
                    const found = verifiedLessons.find((l) => l.id === e.target.value);
                    if (found) {
                      setVerifiedContext(found.verifiedNotes);
                      setSourceCitation(found.sourceCitation);
                      if (!topic) setTopic(found.title);
                    }
                  }}
                  defaultValue=""
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
                >
                  <option value="">-- Optional: Pick uploaded verified lesson --</option>
                  {verifiedLessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title} ({l.sourceCitation})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Verified Material Excerpt (Optional)
              </label>
              <textarea
                rows={4}
                value={verifiedContext}
                onChange={(e) => setVerifiedContext(e.target.value)}
                placeholder="Paste verified textbook notes so questions strictly match your curriculum source..."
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
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {loading ? 'Generating Questions...' : 'Generate Questions'}
            </button>
          </form>

          {/* Generated Output & Interactive Practice */}
          <div className="lg:col-span-8 space-y-4">
            {generated.length === 0 ? (
              <div className="p-12 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 text-center space-y-2">
                <HelpCircle className="w-8 h-8 text-slate-400 mx-auto" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Ready to Generate Practice Questions
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Configure grade, subject, topic, question format, and optional verified lesson notes, then click Generate Questions.
                </p>
              </div>
            ) : (
              generated.map((q, idx) => {
                const selectedOpt = practiceAnswers[idx] || '';
                const isRevealed = Boolean(revealed[idx]);
                const isSaved = Boolean(savedIds[idx]);
                return (
                  <div
                    key={idx}
                    className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        Question {idx + 1} · Grade {q.gradeNumber || grade} · {q.difficulty || difficulty} · {q.marks || 1} mark{(q.marks || 1) > 1 ? 's' : ''}
                      </div>
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => void handleSaveQuestion(q, idx)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 disabled:text-slate-400"
                      >
                        <BookmarkPlus className="w-4 h-4" />
                        {isSaved ? 'Saved to Bank' : 'Save Question'}
                      </button>
                    </div>

                    <p className="text-base font-medium text-slate-900 dark:text-white whitespace-pre-wrap">
                      {q.prompt}
                    </p>

                    {Array.isArray(q.options) && q.options.length > 0 ? (
                      <div className="space-y-2">
                        {q.options.map((opt, oIdx) => {
                          const chosen = selectedOpt === opt;
                          const correct = opt === q.correctAnswer;
                          let style = 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800';
                          if (isRevealed && correct) {
                            style = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                          } else if (isRevealed && chosen && !correct) {
                            style = 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                          } else if (chosen) {
                            style = 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setPracticeAnswers((prev) => ({ ...prev, [idx]: opt }))}
                              className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${style}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <textarea
                        rows={2}
                        value={selectedOpt}
                        onChange={(e) => setPracticeAnswers((prev) => ({ ...prev, [idx]: e.target.value }))}
                        placeholder="Write your practice answer before checking..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                      />
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setRevealed((prev) => ({ ...prev, [idx]: !isRevealed }))}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isRevealed ? 'Hide Answer & Explanation' : 'Check Answer & Explanation'}
                      </button>
                    </div>

                    {isRevealed && (
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B1528] border border-slate-200 dark:border-slate-800 space-y-1.5 text-sm">
                        <div>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">Correct Answer: </span>
                          <span className="text-slate-900 dark:text-white">{q.correctAnswer}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          <span className="font-semibold">Explanation: </span>
                          {q.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {savedQuestions.length === 0 ? (
            <div className="p-10 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No saved questions yet. Generate questions and click Save Question to build your personal bank.
            </div>
          ) : (
            savedQuestions.map((sq) => (
              <div
                key={sq.id}
                className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Grade {sq.gradeNumber} · {sq.subjectName} · {sq.topic} · {sq.difficulty} · {sq.marks} marks
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSaved(sq.id)}
                    className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{sq.prompt}</p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400">Answer: {sq.correctAnswer}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{sq.explanation}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
