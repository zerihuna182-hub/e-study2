export type UserRole = 'student' | 'teacher' | 'admin';
export type StudyLanguage = 'en' | 'om' | 'am';
export type AcademicStream = 'general' | 'natural' | 'social';
export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'matching'
  | 'short_answer'
  | 'essay'
  | 'math_problem';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type ExamType = 'unit' | 'chapter' | 'mock' | 'practice' | 'final';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  gradeLevel: number;
  preferredLanguage: StudyLanguage;
  schoolName?: string;
  stream?: AcademicStream;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiConfig {
  activeModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  dailyRequestsPerUser: number;
  enableTutor: boolean;
  enableQuestionGenerator: boolean;
  enableStudyPlanner: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface GradeItem {
  id: string;
  gradeNumber: number;
  name: string;
  stage: 'Primary' | 'Middle' | 'Junior Secondary' | 'Senior Secondary';
  description?: string;
  createdAt?: unknown;
}

export interface SubjectItem {
  id: string;
  gradeNumber: number;
  name: string;
  code?: string;
  stream: AcademicStream;
  description?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface UnitItem {
  id: string;
  subjectId: string;
  gradeNumber: number;
  unitNumber: number;
  title: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface ChapterItem {
  id: string;
  unitId: string;
  subjectId: string;
  chapterNumber: number;
  title: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface LessonItem {
  id: string;
  chapterId: string;
  subjectId: string;
  gradeNumber: number;
  title: string;
  objectives?: string[];
  verifiedNotes: string;
  examples?: string;
  exercises?: string;
  sourceCitation: string;
  verified: boolean;
  authorId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuestionItem {
  id: string;
  ownerId: string;
  gradeNumber: number;
  subjectName: string;
  unitTitle?: string;
  chapterTitle?: string;
  topic: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  marks: number;
  visibility: 'private' | 'curriculum';
  reviewed: boolean;
  createdAt?: unknown;
}

export interface QuestionBankItem {
  id: string;
  ownerId: string;
  title: string;
  gradeNumber: number;
  subjectName: string;
  questionCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExamQuestionItem {
  id: string;
  prompt: string;
  questionType: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  marks: number;
  topic: string;
}

export interface ExamItem {
  id: string;
  ownerId: string;
  classId?: string;
  title: string;
  examType: ExamType;
  gradeNumber: number;
  subjectName: string;
  durationMinutes: number;
  totalMarks: number;
  questions: ExamQuestionItem[];
  visibility: 'private' | 'class' | 'public';
  createdAt?: unknown;
}

export interface ExamAnswerRecord {
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
  marksAwarded: number;
}

export interface ExamResultItem {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  teacherId?: string;
  classId?: string;
  examTitle: string;
  examType: ExamType;
  gradeNumber: number;
  subjectName: string;
  score: number;
  totalMarks: number;
  percentage: number;
  timeSpentSeconds: number;
  answers: ExamAnswerRecord[];
  teacherFeedback?: string;
  reviewed: boolean;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyTaskItem {
  id: string;
  dayLabel: string;
  subjectName: string;
  topic: string;
  durationMinutes: number;
  taskType: string;
  completed: boolean;
}

export interface StudyPlanItem {
  id: string;
  userId: string;
  title: string;
  horizon: 'daily' | 'weekly' | 'monthly';
  gradeNumber: number;
  targetExamDate?: string;
  hoursPerDay: number;
  tasks: StudyTaskItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassroomItem {
  id: string;
  teacherId: string;
  teacherName: string;
  name: string;
  gradeNumber: number;
  subjectName: string;
  joinCode: string;
  createdAt?: unknown;
}

export interface UserEnrollmentItem {
  classId: string;
  className: string;
  subjectName: string;
  gradeNumber: number;
  teacherId: string;
  teacherName: string;
  joinedAt?: unknown;
}

export interface HomeworkItem {
  id: string;
  teacherId: string;
  classId: string;
  gradeNumber: number;
  subjectName: string;
  title: string;
  instructions: string;
  dueDate: string;
  createdAt?: unknown;
}

export interface HomeworkSubmissionItem {
  studentId: string;
  studentName: string;
  responseText: string;
  status: 'submitted' | 'graded';
  score?: number;
  feedback?: string;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export interface NoteItem {
  id: string;
  ownerId: string;
  gradeNumber: number;
  subjectName: string;
  title: string;
  content: string;
  sourceCitation?: string;
  bookmarked: boolean;
  visibility: 'private' | 'curriculum';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FlashcardItem {
  id: string;
  ownerId: string;
  gradeNumber: number;
  subjectName: string;
  front: string;
  back: string;
  mastered: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AchievementItem {
  id: string;
  userId: string;
  badgeKey: string;
  title: string;
  description: string;
  earnedAt?: unknown;
}

export interface TeacherAssignmentItem {
  id: string;
  teacherId: string;
  teacherName: string;
  gradeNumber: number;
  subjectName: string;
  classId?: string;
  assignedBy: string;
  createdAt?: unknown;
}

export interface AnnouncementItem {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  message: string;
  targetGrade: number;
  classId?: string;
  createdAt?: unknown;
}
