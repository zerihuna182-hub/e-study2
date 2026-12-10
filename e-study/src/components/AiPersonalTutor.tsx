import React, { useEffect, useMemo, useState } from 'react';
import { Bot, CheckCircle2, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getSubjectsForGrade } from '../data/ethiopianCurriculum';
import { requestTutorReply } from '../lib/apiClient';
import { StudyLanguage } from '../types/estudy';

interface TutorMessage {
  role: 'user' | 'model';
  text: string;
  keyConcepts?: string[];
  followUpPractice?: string;
  isAnswerCorrect?: boolean;
}

interface AiPersonalTutorProps {
  initialContext?: { subjectName: string; verifiedContext: string; topic: string } | null;
}

export function AiPersonalTutor({ initialContext }: AiPersonalTutorProps) {
  const { profile, aiConfig } = useAuth();
  const [grade, setGrade] = useState<number>(profile?.gradeLevel || 10);
  const subjects = useMemo(() => getSubjectsForGrade(grade, profile?.stream), [grade, profile?.stream]);
  const [subjectName, setSubjectName] = useState<string>(initialContext?.subjectName || subjects[0]?.name || 'Mathematics');
  const [language, setLanguage] = useState<StudyLanguage>(profile?.preferredLanguage || 'en');
  const [mode, setMode] = useState<
    'explain' | 'step_by_step' | 'examples' | 'exercise' | 'check_answer' | 'homework_help' | 'summarize'
  >('explain');
  const [message, setMessage] = useState(
    initialContext?.topic ? `Please explain ${initialContext.topic} clearly.` : '',
  );
  const [studentAnswer, setStudentAnswer] = useState('');
  const [verifiedContext, setVerifiedContext] = useState(initialContext?.verifiedContext || '');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (initialContext) {
      setSubjectName(initialContext.subjectName);
      setVerifiedContext(initialContext.verifiedContext);
      if (initialContext.topic) {
        setMessage(`Explain ${initialContext.topic} at Grade ${grade} level.`);
      }
    }
  }, [initialContext]);

  useEffect(() => {
    if (!subjects.some((s) => s.name === subjectName)) {
      setSubjectName(subjects[0]?.name || 'Mathematics');
    }
  }, [subjects, subjectName]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    if (!aiConfig.enableTutor) {
      setErrorMsg('AI Tutor is currently paused by the platform administrator.');
      return;
    }

    const userMsg: TutorMessage = { role: 'user', text: message.trim() };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await requestTutorReply({
        gradeNumber: grade,
        subjectName,
        language,
        mode,
        message: message.trim(),
        studentAnswer: mode === 'check_answer' ? studentAnswer.trim() : undefined,
        verifiedContext: verifiedContext.trim() || undefined,
        history: messages.map((m) => ({ role: m.role, text: m.text })),
        model: aiConfig.activeModel,
        thinkingLevel: aiConfig.thinkingLevel,
      });

      setMessages([
        ...nextHistory,
        {
          role: 'model',
          text: res.reply,
          keyConcepts: res.keyConcepts,
          followUpPractice: res.followUpPractice,
          isAnswerCorrect: res.isAnswerCorrect,
        },
      ]);
      setMessage('');
      if (mode === 'check_answer') setStudentAnswer('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to get tutor response.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Controls Panel */}
      <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4 h-fit">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Tutor Configuration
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
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as StudyLanguage)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            >
              <option value="en">English</option>
              <option value="om">Afaan Oromoo</option>
              <option value="am">አማርኛ (Amharic)</option>
            </select>
          </div>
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
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Teaching Mode</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
          >
            <option value="explain">Explain Lesson / Concept</option>
            <option value="step_by_step">Step-by-Step Breakdown</option>
            <option value="examples">Generate Worked Examples</option>
            <option value="exercise">Provide Practice Exercises</option>
            <option value="check_answer">Check & Correct My Answer</option>
            <option value="homework_help">Homework Assistance</option>
            <option value="summarize">Summarize Lesson Notes</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Verified Lesson Material (Optional)
          </label>
          <textarea
            rows={4}
            value={verifiedContext}
            onChange={(e) => setVerifiedContext(e.target.value)}
            placeholder="Paste verified textbook notes or curriculum excerpt to ground explanations..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
          />
        </div>
      </div>

      {/* Chat Workspace */}
      <div className="lg:col-span-8 flex flex-col rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 min-h-[600px]">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              AI Personal Teacher — Grade {grade} {subjectName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Model: {aiConfig.activeModel} · Language:{' '}
              {language === 'om' ? 'Afaan Oromoo' : language === 'am' ? 'Amharic' : 'English'}
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Clear Session
            </button>
          )}
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-emerald-700 dark:text-emerald-400 mx-auto" />
              <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Ask any Grade {grade} {subjectName} question
              </h4>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Request clear explanations, worked examples, homework hints, or answer verification in English, Afaan Oromoo, or Amharic.
              </p>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl ${
                  m.role === 'user'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 ml-8'
                    : 'bg-slate-50 dark:bg-[#0B1528] border border-slate-200 dark:border-slate-800 mr-4'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>{m.role === 'user' ? profile?.displayName || 'Student' : 'E-STUDY AI Teacher'}</span>
                  {typeof m.isAnswerCorrect === 'boolean' && m.role === 'model' && mode === 'check_answer' && (
                    <span className={m.isAnswerCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}>
                      {m.isAnswerCorrect ? 'Answer Correct' : 'Needs Revision'}
                    </span>
                  )}
                </div>
                <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {m.text}
                </div>
                {m.keyConcepts && m.keyConcepts.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">Key Concepts: </span>
                    {m.keyConcepts.join(' · ')}
                  </div>
                )}
                {m.followUpPractice && (
                  <div className="mt-2 flex items-start gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Check your understanding: {m.followUpPractice}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={(e) => void handleSend(e)} className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {mode === 'check_answer' && (
            <textarea
              rows={2}
              required
              value={studentAnswer}
              onChange={(e) => setStudentAnswer(e.target.value)}
              placeholder="Write your attempt / solution here so the AI tutor can check and correct it..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
          )}

          <div className="flex items-center gap-3">
            <input
              type="text"
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={`Ask your Grade ${grade} ${subjectName} question...`}
              className="flex-1 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              {loading ? 'Thinking...' : 'Send'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
