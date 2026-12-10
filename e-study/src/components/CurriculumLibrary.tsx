import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  FileText,
  Layers,
  Plus,
  RotateCw,
  Sparkles,
  Upload,
} from 'lucide-react';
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
import { requestTutorReply } from '../lib/apiClient';
import { db, handleFirestoreError, makeId, OperationType } from '../lib/firebase';
import {
  ChapterItem,
  FlashcardItem,
  LessonItem,
  NoteItem,
  UnitItem,
} from '../types/estudy';

interface CurriculumLibraryProps {
  onSendToTutor: (context: { subjectName: string; verifiedContext: string; topic: string }) => void;
  onSendToGenerator: (context: { subjectName: string; verifiedContext: string; topic: string; citation: string }) => void;
}

export function CurriculumLibrary({ onSendToTutor, onSendToGenerator }: CurriculumLibraryProps) {
  const { firebaseUser, profile, effectiveRole, aiConfig } = useAuth();
  const [grade, setGrade] = useState<number>(profile?.gradeLevel || 10);
  const subjects = useMemo(() => getSubjectsForGrade(grade, profile?.stream), [grade, profile?.stream]);
  const [selectedSubject, setSelectedSubject] = useState<string>(subjects[0]?.name || 'Mathematics');

  const [subTab, setSubTab] = useState<'lessons' | 'notes' | 'flashcards'>('lessons');
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<LessonItem | null>(null);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [summaryText, setSummaryText] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Personal note / flashcard forms
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');

  // Teacher/Admin quick verified lesson upload form
  const [showLessonUpload, setShowLessonUpload] = useState(false);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonUnitTitle, setLessonUnitTitle] = useState('Unit 1');
  const [lessonChapterTitle, setLessonChapterTitle] = useState('Chapter 1');
  const [lessonObjectives, setLessonObjectives] = useState('');
  const [lessonNotes, setLessonNotes] = useState('');
  const [lessonExamples, setLessonExamples] = useState('');
  const [lessonExercises, setLessonExercises] = useState('');
  const [lessonCitation, setLessonCitation] = useState('');

  useEffect(() => {
    if (!subjects.some((s) => s.name === selectedSubject)) {
      setSelectedSubject(subjects[0]?.name || 'Mathematics');
    }
  }, [subjects, selectedSubject]);

  const loadData = async () => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    try {
      const [unitSnap, chapSnap, lessonSnap, noteSnap, cardSnap] = await Promise.all([
        getDocs(query(collection(db, 'units'), where('gradeNumber', '==', grade), limit(40))),
        getDocs(query(collection(db, 'chapters'), where('chapterNumber', '>=', 1), limit(60))),
        getDocs(query(collection(db, 'lessons'), where('verified', '==', true), limit(60))),
        getDocs(query(collection(db, 'notes'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'flashcards'), where('ownerId', '==', uid), limit(50))),
      ]);
      setUnits(unitSnap.docs.map((d) => d.data() as UnitItem));
      setChapters(chapSnap.docs.map((d) => d.data() as ChapterItem));
      const allLessons = lessonSnap.docs
        .map((d) => d.data() as LessonItem)
        .filter((l) => l.gradeNumber === grade);
      setLessons(allLessons);
      if (allLessons.length > 0 && !selectedLesson) {
        setSelectedLesson(allLessons[0]);
      }
      setNotes(noteSnap.docs.map((d) => d.data() as NoteItem));
      setFlashcards(cardSnap.docs.map((d) => d.data() as FlashcardItem));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'curriculum');
    }
  };

  useEffect(() => {
    void loadData();
  }, [firebaseUser?.uid, grade]);

  const subjectSlug = `${grade}_${selectedSubject.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const filteredLessons = lessons.filter(
    (l) => l.subjectId === subjectSlug || l.subjectId.toLowerCase().includes(selectedSubject.toLowerCase().replace(/\s+/g, '_')),
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setLessonNotes(text.slice(0, 19000));
    if (!lessonTitle) setLessonTitle(file.name.replace(/\.[^.]+$/, ''));
    if (!lessonCitation) setLessonCitation(`Uploaded file: ${file.name}`);
  };

  const handleCreateVerifiedLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setStatusMsg('');
    const unitId = makeId('unit');
    const chapterId = makeId('chap');
    const lessonId = makeId('lesson');
    try {
      await setDoc(doc(db, 'units', unitId), {
        id: unitId,
        subjectId: subjectSlug,
        gradeNumber: grade,
        unitNumber: units.length + 1,
        title: lessonUnitTitle.trim() || 'Unit 1',
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'chapters', chapterId), {
        id: chapterId,
        unitId,
        subjectId: subjectSlug,
        chapterNumber: chapters.length + 1,
        title: lessonChapterTitle.trim() || 'Chapter 1',
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      const lessonPayload: LessonItem = {
        id: lessonId,
        chapterId,
        subjectId: subjectSlug,
        gradeNumber: grade,
        title: lessonTitle.trim(),
        objectives: lessonObjectives
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        verifiedNotes: lessonNotes.trim(),
        examples: lessonExamples.trim(),
        exercises: lessonExercises.trim(),
        sourceCitation: lessonCitation.trim() || 'Verified Teacher Material',
        verified: effectiveRole === 'admin',
        authorId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'lessons', lessonId), lessonPayload);
      setStatusMsg(
        effectiveRole === 'admin'
          ? 'Verified lesson published to curriculum library.'
          : 'Lesson submitted for administrator verification.',
      );
      setLessonTitle('');
      setLessonObjectives('');
      setLessonNotes('');
      setLessonExamples('');
      setLessonExercises('');
      setLessonCitation('');
      setShowLessonUpload(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `lessons/${lessonId}`);
    }
  };

  const handleSummarizeLesson = async (lesson: LessonItem) => {
    setSummarizing(true);
    setSummaryText('');
    try {
      const res = await requestTutorReply({
        gradeNumber: grade,
        subjectName: selectedSubject,
        language: profile?.preferredLanguage || 'en',
        mode: 'summarize',
        message: `Summarize the verified lesson "${lesson.title}".`,
        verifiedContext: lesson.verifiedNotes,
        model: aiConfig.activeModel,
        thinkingLevel: aiConfig.thinkingLevel,
      });
      setSummaryText(res.reply);
    } catch (err: any) {
      setSummaryText(`Error: ${err?.message || 'Unable to summarize lesson.'}`);
    } finally {
      setSummarizing(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !noteTitle.trim() || !noteContent.trim()) return;
    const id = makeId('note');
    try {
      await setDoc(doc(db, 'notes', id), {
        id,
        ownerId: firebaseUser.uid,
        gradeNumber: grade,
        subjectName: selectedSubject,
        title: noteTitle.trim(),
        content: noteContent.trim(),
        bookmarked: true,
        visibility: 'private',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNoteTitle('');
      setNoteContent('');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notes/${id}`);
    }
  };

  const handleToggleBookmark = async (note: NoteItem) => {
    try {
      await updateDoc(doc(db, 'notes', note.id), {
        bookmarked: !note.bookmarked,
        updatedAt: serverTimestamp(),
      });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notes/${note.id}`);
    }
  };

  const handleSaveFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !cardFront.trim() || !cardBack.trim()) return;
    const id = makeId('card');
    try {
      await setDoc(doc(db, 'flashcards', id), {
        id,
        ownerId: firebaseUser.uid,
        gradeNumber: grade,
        subjectName: selectedSubject,
        front: cardFront.trim(),
        back: cardBack.trim(),
        mastered: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCardFront('');
      setCardBack('');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `flashcards/${id}`);
    }
  };

  const handleToggleMastered = async (card: FlashcardItem) => {
    try {
      await updateDoc(doc(db, 'flashcards', card.id), {
        mastered: !card.mastered,
        updatedAt: serverTimestamp(),
      });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `flashcards/${card.id}`);
    }
  };

  const handleDeleteCard = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'flashcards', id));
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `flashcards/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Grade & Subject Bar */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={grade}
            onChange={(e) => setGrade(Number(e.target.value))}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm font-semibold"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={g}>
                Grade {g}
              </option>
            ))}
          </select>

          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm font-semibold"
          >
            {subjects.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1528]">
            {([
              { id: 'lessons', label: 'Verified Lessons' },
              { id: 'notes', label: 'My Notes & Bookmarks' },
              { id: 'flashcards', label: 'Flashcards' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  subTab === t.id
                    ? 'bg-white dark:bg-[#1A2A4A] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {(effectiveRole === 'admin' || effectiveRole === 'teacher') && (
            <button
              type="button"
              onClick={() => setShowLessonUpload((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Verified Material
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Teacher/Admin Verified Curriculum Uploader */}
      {showLessonUpload && (effectiveRole === 'admin' || effectiveRole === 'teacher') && (
        <form
          onSubmit={(e) => void handleCreateVerifiedLesson(e)}
          className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Upload Verified Curriculum Material — Grade {grade} {selectedSubject}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verified textbook excerpts and teacher notes serve as the strict grounding source for Gemini questions.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <FileText className="w-3.5 h-3.5" />
              Import .txt / .md File
              <input type="file" accept=".txt,.md,.csv" onChange={(e) => void handleFileUpload(e)} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={lessonUnitTitle}
              onChange={(e) => setLessonUnitTitle(e.target.value)}
              placeholder="Unit Title (e.g. Unit 2: Linear Equations)"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <input
              type="text"
              required
              value={lessonChapterTitle}
              onChange={(e) => setLessonChapterTitle(e.target.value)}
              placeholder="Chapter Title"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <input
              type="text"
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="Lesson Title"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
          </div>

          <input
            type="text"
            required
            value={lessonCitation}
            onChange={(e) => setLessonCitation(e.target.value)}
            placeholder="Verified Source Citation (e.g. MoE Ethiopia Grade 10 Mathematics Student Textbook, Unit 2)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
          />

          <textarea
            rows={2}
            value={lessonObjectives}
            onChange={(e) => setLessonObjectives(e.target.value)}
            placeholder="Learning Objectives (one per line)"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
          />

          <textarea
            rows={5}
            required
            value={lessonNotes}
            onChange={(e) => setLessonNotes(e.target.value)}
            placeholder="Verified Lesson Notes / Uploaded Textbook Content..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea
              rows={3}
              value={lessonExamples}
              onChange={(e) => setLessonExamples(e.target.value)}
              placeholder="Worked Examples (optional)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <textarea
              rows={3}
              value={lessonExercises}
              onChange={(e) => setLessonExercises(e.target.value)}
              placeholder="Practice Exercises (optional)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowLessonUpload(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              Save Curriculum Lesson
            </button>
          </div>
        </form>
      )}

      {/* Subtab 1: Verified Lessons */}
      {subTab === 'lessons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {selectedSubject} Lessons
              </h3>
            </div>
            {filteredLessons.length === 0 ? (
              <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>
                  No verified textbook materials have been uploaded for Grade {grade} {selectedSubject} yet.
                </p>
                <p>
                  E-STUDY never fabricates official textbook content. Teachers or admins can upload verified notes above, or you can practice with the AI Tutor and Question Generator.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      setSelectedLesson(lesson);
                      setSummaryText('');
                    }}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      selectedLesson?.id === lesson.id
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {lesson.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {lesson.sourceCitation}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-5">
            {selectedLesson ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Grade {selectedLesson.gradeNumber} · {selectedSubject} · Verified Source: {selectedLesson.sourceCitation}
                    </div>
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {selectedLesson.title}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={summarizing}
                      onClick={() => void handleSummarizeLesson(selectedLesson)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      {summarizing ? 'Summarizing...' : 'AI Summary'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendToTutor({
                          subjectName: selectedSubject,
                          verifiedContext: selectedLesson.verifiedNotes,
                          topic: selectedLesson.title,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      Study with AI Tutor
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendToGenerator({
                          subjectName: selectedSubject,
                          verifiedContext: selectedLesson.verifiedNotes,
                          topic: selectedLesson.title,
                          citation: selectedLesson.sourceCitation,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
                    >
                      Generate Questions
                    </button>
                  </div>
                </div>

                {summaryText && (
                  <div className="p-4 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 space-y-1">
                    <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      AI Lesson Summary
                    </div>
                    <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {summaryText}
                    </div>
                  </div>
                )}

                {selectedLesson.objectives && selectedLesson.objectives.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Learning Objectives</h4>
                    <ul className="list-disc pl-5 text-sm text-slate-700 dark:text-slate-300 space-y-1">
                      {selectedLesson.objectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Verified Study Notes</h4>
                  <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {selectedLesson.verifiedNotes}
                  </div>
                </div>

                {selectedLesson.examples && (
                  <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Worked Examples</h4>
                    <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {selectedLesson.examples}
                    </div>
                  </div>
                )}

                {selectedLesson.exercises && (
                  <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Practice Exercises</h4>
                    <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {selectedLesson.exercises}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="py-16 text-center space-y-3">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Grade {grade} · {selectedSubject}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Select a verified lesson on the left or launch the AI Tutor and Question Generator directly for {selectedSubject}.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSendToTutor({
                        subjectName: selectedSubject,
                        verifiedContext: '',
                        topic: `${selectedSubject} Grade ${grade}`,
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    Open AI Tutor
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToGenerator({
                        subjectName: selectedSubject,
                        verifiedContext: '',
                        topic: `${selectedSubject} Fundamentals`,
                        citation: '',
                      })
                    }
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    Generate Practice Questions
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtab 2: Notes & Bookmarks */}
      {subTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleSaveNote(e)}
            className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Add Study Note
            </h3>
            <input
              type="text"
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note title"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <textarea
              rows={6}
              required
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder={`Write key formulas or summaries for Grade ${grade} ${selectedSubject}...`}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Save Note
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {notes.length === 0 ? (
              <div className="p-10 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                No personal notes saved yet.
              </div>
            ) : (
              notes.map((n) => (
                <div
                  key={n.id}
                  className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Grade {n.gradeNumber} · {n.subjectName}
                      </div>
                      <h4 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark(n)}
                      className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 ${
                        n.bookmarked ? 'text-amber-500' : 'text-slate-400'
                      }`}
                      aria-label="Toggle bookmark"
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {n.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Subtab 3: Flashcards */}
      {subTab === 'flashcards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleSaveFlashcard(e)}
            className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Create Flashcard
            </h3>
            <input
              type="text"
              required
              value={cardFront}
              onChange={(e) => setCardFront(e.target.value)}
              placeholder="Front (Question or Term)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <textarea
              rows={4}
              required
              value={cardBack}
              onChange={(e) => setCardBack(e.target.value)}
              placeholder="Back (Definition or Answer)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Flashcard
            </button>
          </form>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {flashcards.length === 0 ? (
              <div className="sm:col-span-2 p-10 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                No flashcards created yet.
              </div>
            ) : (
              flashcards.map((card) => {
                const flipped = Boolean(flippedIds[card.id]);
                return (
                  <div
                    key={card.id}
                    className="p-5 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          Grade {card.gradeNumber} · {card.subjectName}
                        </span>
                        <span className={card.mastered ? 'text-emerald-600 font-semibold' : ''}>
                          {card.mastered ? 'Mastered' : 'Learning'}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 dark:text-white min-h-[4rem]">
                        {flipped ? card.back : card.front}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setFlippedIds((prev) => ({ ...prev, [card.id]: !flipped }))}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        {flipped ? 'Show Prompt' : 'Reveal Answer'}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleMastered(card)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {card.mastered ? 'Unmark' : 'Master'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCard(card.id)}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
