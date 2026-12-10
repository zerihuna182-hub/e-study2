import React, { useEffect, useMemo, useState } from 'react';
import { BookPlus, CheckCircle2, ClipboardList, Megaphone, Send, Users } from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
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
import { db, handleFirestoreError, makeId, OperationType } from '../lib/firebase';
import {
  AnnouncementItem,
  ClassroomItem,
  ExamResultItem,
  HomeworkItem,
  HomeworkSubmissionItem,
  UserEnrollmentItem,
} from '../types/estudy';

export function ClassesAndHomework() {
  const { firebaseUser, profile, effectiveRole } = useAuth();
  const isTeacherOrAdmin = effectiveRole === 'teacher' || effectiveRole === 'admin';

  // Student states
  const [joinCode, setJoinCode] = useState('');
  const [enrollments, setEnrollments] = useState<UserEnrollmentItem[]>([]);
  const [homeworkList, setHomeworkList] = useState<HomeworkItem[]>([]);
  const [mySubmissions, setMySubmissions] = useState<Record<string, HomeworkSubmissionItem>>({});
  const [hwDrafts, setHwDrafts] = useState<Record<string, string>>({});

  // Teacher states
  const [myClasses, setMyClasses] = useState<ClassroomItem[]>([]);
  const [newClassName, setNewClassName] = useState('');
  const [newClassGrade, setNewClassGrade] = useState(profile?.gradeLevel || 10);
  const subjects = useMemo(() => getSubjectsForGrade(newClassGrade), [newClassGrade]);
  const [newClassSubject, setNewClassSubject] = useState('Mathematics');

  const [hwClassId, setHwClassId] = useState('');
  const [hwTitle, setHwTitle] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwDueDate, setHwDueDate] = useState('');

  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [teacherExamResults, setTeacherExamResults] = useState<ExamResultItem[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!subjects.some((s) => s.name === newClassSubject)) {
      setNewClassSubject(subjects[0]?.name || 'Mathematics');
    }
  }, [subjects, newClassSubject]);

  const loadWorkspace = async () => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    try {
      const annSnap = await getDocs(
        query(collection(db, 'announcements'), where('targetGrade', '>=', 0), limit(20)),
      );
      setAnnouncements(annSnap.docs.map((d) => d.data() as AnnouncementItem));

      if (isTeacherOrAdmin) {
        const [clsSnap, hwSnap, resSnap] = await Promise.all([
          getDocs(query(collection(db, 'classes'), where('teacherId', '==', uid), limit(20))),
          getDocs(query(collection(db, 'homework'), where('teacherId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'examResults'), where('teacherId', '==', uid), limit(30))),
        ]);
        const clsList = clsSnap.docs.map((d) => d.data() as ClassroomItem);
        setMyClasses(clsList);
        if (clsList.length > 0 && !hwClassId) setHwClassId(clsList[0].id);
        setHomeworkList(hwSnap.docs.map((d) => d.data() as HomeworkItem));
        setTeacherExamResults(resSnap.docs.map((d) => d.data() as ExamResultItem));
      } else {
        const enrSnap = await getDocs(
          query(collection(db, 'users', uid, 'enrollments'), limit(20)),
        );
        const enrList = enrSnap.docs.map((d) => d.data() as UserEnrollmentItem);
        setEnrollments(enrList);

        const allHw: HomeworkItem[] = [];
        for (const e of enrList) {
          const hwSnap = await getDocs(
            query(collection(db, 'homework'), where('classId', '==', e.classId), limit(20)),
          );
          hwSnap.docs.forEach((d) => allHw.push(d.data() as HomeworkItem));
        }
        setHomeworkList(allHw);

        const subMap: Record<string, HomeworkSubmissionItem> = {};
        for (const hw of allHw) {
          const subSnap = await getDoc(doc(db, 'homework', hw.id, 'submissions', uid));
          if (subSnap.exists()) {
            subMap[hw.id] = subSnap.data() as HomeworkSubmissionItem;
          }
        }
        setMySubmissions(subMap);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'classes_and_homework');
    }
  };

  useEffect(() => {
    void loadWorkspace();
  }, [firebaseUser?.uid, isTeacherOrAdmin]);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !joinCode.trim()) return;
    setErrorMsg('');
    setStatusMsg('');
    const cleanCode = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const classId = `CLS_${cleanCode}`;
    try {
      const clsSnap = await getDoc(doc(db, 'classes', classId));
      if (!clsSnap.exists()) {
        setErrorMsg(`No class found for code ${cleanCode}. Check with your teacher.`);
        return;
      }
      const cls = clsSnap.data() as ClassroomItem;
      await setDoc(doc(db, 'classes', classId, 'members', firebaseUser.uid), {
        studentId: firebaseUser.uid,
        studentName: profile?.displayName || 'Student',
        gradeNumber: profile?.gradeLevel || cls.gradeNumber,
        joinedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'users', firebaseUser.uid, 'enrollments', classId), {
        classId,
        className: cls.name,
        subjectName: cls.subjectName,
        gradeNumber: cls.gradeNumber,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName,
        joinedAt: serverTimestamp(),
      });
      setJoinCode('');
      setStatusMsg(`Joined ${cls.name} (${cls.subjectName}).`);
      await loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to join class.');
    }
  };

  const handleSubmitHomework = async (hw: HomeworkItem) => {
    const uid = firebaseUser?.uid;
    const responseText = (hwDrafts[hw.id] || '').trim();
    if (!uid || !responseText) return;
    try {
      await setDoc(doc(db, 'homework', hw.id, 'submissions', uid), {
        studentId: uid,
        studentName: profile?.displayName || 'Student',
        responseText,
        status: 'submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Submitted homework "${hw.title}".`);
      await loadWorkspace();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `homework/${hw.id}/submissions/${uid}`);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !newClassName.trim()) return;
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
    const classId = `CLS_${code}`;
    try {
      await setDoc(doc(db, 'classes', classId), {
        id: classId,
        teacherId: firebaseUser.uid,
        teacherName: profile?.displayName || 'Teacher',
        name: newClassName.trim(),
        gradeNumber: newClassGrade,
        subjectName: newClassSubject,
        joinCode: code,
        createdAt: serverTimestamp(),
      });
      setNewClassName('');
      setStatusMsg(`Class created. Share join code ${code} with your students.`);
      await loadWorkspace();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `classes/${classId}`);
    }
  };

  const handleAssignHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !hwClassId || !hwTitle.trim()) return;
    const cls = myClasses.find((c) => c.id === hwClassId);
    if (!cls) return;
    const hwId = makeId('hw');
    try {
      await setDoc(doc(db, 'homework', hwId), {
        id: hwId,
        teacherId: firebaseUser.uid,
        classId: cls.id,
        gradeNumber: cls.gradeNumber,
        subjectName: cls.subjectName,
        title: hwTitle.trim(),
        instructions: hwInstructions.trim(),
        dueDate: hwDueDate || 'Next Week',
        createdAt: serverTimestamp(),
      });
      setHwTitle('');
      setHwInstructions('');
      setStatusMsg(`Homework assigned to ${cls.name}.`);
      await loadWorkspace();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `homework/${hwId}`);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !annTitle.trim() || !annMessage.trim()) return;
    const annId = makeId('ann');
    try {
      await setDoc(doc(db, 'announcements', annId), {
        id: annId,
        authorId: firebaseUser.uid,
        authorName: profile?.displayName || 'Teacher',
        title: annTitle.trim(),
        message: annMessage.trim(),
        targetGrade: newClassGrade,
        createdAt: serverTimestamp(),
      });
      setAnnTitle('');
      setAnnMessage('');
      setStatusMsg('Announcement published.');
      await loadWorkspace();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `announcements/${annId}`);
    }
  };

  const handleSaveResultFeedback = async (result: ExamResultItem) => {
    const feedback = (feedbackDrafts[result.id] || '').trim();
    if (!feedback) return;
    try {
      await updateDoc(doc(db, 'examResults', result.id), {
        teacherFeedback: feedback,
        reviewed: true,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Saved review for ${result.studentName}.`);
      await loadWorkspace();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `examResults/${result.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {isTeacherOrAdmin ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Teacher Creation Column */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={(e) => void handleCreateClass(e)}
              className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Create Class
                </h2>
              </div>
              <input
                type="text"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="Class Name (e.g. Grade 10A Physics)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newClassGrade}
                  onChange={(e) => setNewClassGrade(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                    <option key={g} value={g}>
                      Grade {g}
                    </option>
                  ))}
                </select>
                <select
                  value={newClassSubject}
                  onChange={(e) => setNewClassSubject(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                >
                  {subjects.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
              >
                <BookPlus className="w-4 h-4" />
                Create Class & Generate Code
              </button>
            </form>

            <form
              onSubmit={(e) => void handleAssignHomework(e)}
              className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-amber-600" />
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Assign Homework
                </h2>
              </div>
              <select
                required
                value={hwClassId}
                onChange={(e) => setHwClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              >
                <option value="">-- Select Class --</option>
                {myClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Code: {c.joinCode})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="Homework Title"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
              <textarea
                rows={3}
                required
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder="Instructions and textbook exercises..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
              <input
                type="date"
                required
                value={hwDueDate}
                onChange={(e) => setHwDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
              <button
                type="submit"
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-sm font-semibold"
              >
                Assign Homework
              </button>
            </form>

            <form
              onSubmit={(e) => void handlePublishAnnouncement(e)}
              className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Post Announcement
                </h2>
              </div>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement Title"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
              <textarea
                rows={3}
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Message to students..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
              />
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Publish Notice
              </button>
            </form>
          </div>

          {/* Teacher Active Classes & Student Results Review */}
          <div className="lg:col-span-7 space-y-6">
            <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                My Active Classes ({myClasses.length})
              </h3>
              {myClasses.length === 0 ? (
                <p className="text-sm text-slate-500">No classes created yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {myClasses.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1528]"
                    >
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">{c.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Grade {c.gradeNumber} · {c.subjectName}
                      </div>
                      <div className="mt-2 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Join Code: {c.joinCode}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Assigned Homework ({homeworkList.length})
              </h3>
              {homeworkList.length === 0 ? (
                <p className="text-sm text-slate-500">No homework assigned yet.</p>
              ) : (
                <div className="space-y-3">
                  {homeworkList.map((hw) => (
                    <div key={hw.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          Grade {hw.gradeNumber} · {hw.subjectName}
                        </span>
                        <span>Due: {hw.dueDate}</span>
                      </div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-white mt-1">{hw.title}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{hw.instructions}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Review Student Exam Results
              </h3>
              {teacherExamResults.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Student submissions for your class/public exams will appear here.
                </p>
              ) : (
                <div className="space-y-3">
                  {teacherExamResults.map((r) => (
                    <div key={r.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {r.studentName} — {r.examTitle}
                        </span>
                        <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {r.percentage}%
                        </span>
                      </div>
                      {!r.reviewed ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={feedbackDrafts[r.id] || ''}
                            onChange={(e) => setFeedbackDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            placeholder="Write teacher feedback..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveResultFeedback(r)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                          >
                            Mark Reviewed
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">Feedback: {r.teacherFeedback}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Student View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-6">
            <form
              onSubmit={(e) => void handleJoinClass(e)}
              className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Join a Teacher's Class
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter the 6-character class code provided by your teacher to view assignments and class notices.
              </p>
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Class Code (e.g. AB12CD)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm uppercase font-mono"
              />
              <button
                type="submit"
                className="w-full px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
              >
                Join Class
              </button>
            </form>

            <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Enrolled Classes ({enrollments.length})
              </h3>
              {enrollments.length === 0 ? (
                <p className="text-xs text-slate-500">You have not joined any classes yet.</p>
              ) : (
                <div className="space-y-2">
                  {enrollments.map((enr) => (
                    <div
                      key={enr.classId}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">{enr.className}</div>
                      <div className="text-slate-500">
                        {enr.subjectName} · Grade {enr.gradeNumber} · {enr.teacherName}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Assigned Homework ({homeworkList.length})
              </h3>
              {homeworkList.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No homework assignments found. Join a class to receive teacher assignments.
                </p>
              ) : (
                <div className="space-y-4">
                  {homeworkList.map((hw) => {
                    const sub = mySubmissions[hw.id];
                    return (
                      <div
                        key={hw.id}
                        className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>
                            Grade {hw.gradeNumber} · {hw.subjectName}
                          </span>
                          <span>Due: {hw.dueDate}</span>
                        </div>
                        <h4 className="font-semibold text-base text-slate-900 dark:text-white">{hw.title}</h4>
                        <p className="text-sm text-slate-600 dark:text-slate-300">{hw.instructions}</p>

                        {sub ? (
                          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
                            <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" />
                              Status: {sub.status}
                              {typeof sub.score === 'number' ? ` · Score: ${sub.score}/100` : ''}
                            </div>
                            <p className="text-slate-700 dark:text-slate-200">{sub.responseText}</p>
                            {sub.feedback && <p className="text-slate-500">Teacher feedback: {sub.feedback}</p>}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <textarea
                              rows={3}
                              value={hwDrafts[hw.id] || ''}
                              onChange={(e) => setHwDrafts((prev) => ({ ...prev, [hw.id]: e.target.value }))}
                              placeholder="Write your homework solution..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1528] text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSubmitHomework(hw)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Submit Homework
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#111D35] border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                School Announcements
              </h3>
              {announcements.length === 0 ? (
                <p className="text-sm text-slate-500">No announcements posted yet.</p>
              ) : (
                <div className="space-y-3">
                  {announcements.map((a) => (
                    <div key={a.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500">
                        {a.authorName} · Target Grade {a.targetGrade === 0 ? 'All' : a.targetGrade}
                      </div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5">{a.title}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
