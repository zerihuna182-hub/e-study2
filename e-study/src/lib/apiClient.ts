import { getAuthToken } from './firebase';

async function postAi<T>(endpoint: string, payload: unknown): Promise<T> {
  const token = await getAuthToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `AI request failed (${res.status})`);
  }
  return data as T;
}

export interface GeneratedQuestionDto {
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  marks: number;
  topic: string;
  gradeNumber: number;
  questionType: string;
}

export async function requestGeneratedQuestions(payload: {
  gradeNumber: number;
  subjectName: string;
  unitTitle?: string;
  chapterTitle?: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: string;
  count: number;
  verifiedContext?: string;
  sourceCitation?: string;
  model?: string;
  thinkingLevel?: string;
}) {
  const res = await postAi<{ questions: GeneratedQuestionDto[] }>('/api/ai/questions', payload);
  return res.questions;
}

export async function requestTutorReply(payload: {
  gradeNumber: number;
  subjectName: string;
  language: 'en' | 'om' | 'am';
  mode: string;
  message: string;
  studentAnswer?: string;
  verifiedContext?: string;
  history?: { role: 'user' | 'model'; text: string }[];
  model?: string;
  thinkingLevel?: string;
}) {
  return postAi<{
    reply: string;
    keyConcepts: string[];
    followUpPractice: string;
    isAnswerCorrect?: boolean;
  }>('/api/ai/tutor', payload);
}

export async function requestStudyPlan(payload: {
  gradeNumber: number;
  subjects: string[];
  horizon: 'daily' | 'weekly' | 'monthly';
  hoursPerDay: number;
  targetExamDate?: string;
  weakSubjects?: string[];
  averageScore?: number;
  model?: string;
  thinkingLevel?: string;
}) {
  return postAi<{
    title: string;
    summary: string;
    tasks: {
      dayLabel: string;
      subjectName: string;
      topic: string;
      durationMinutes: number;
      taskType: string;
    }[];
  }>('/api/ai/study-plan', payload);
}

export async function requestGeneratedExam(payload: {
  gradeNumber: number;
  subjectName: string;
  examType: 'unit' | 'chapter' | 'mock' | 'practice' | 'final';
  topics: string;
  questionCount: number;
  verifiedContext?: string;
  model?: string;
  thinkingLevel?: string;
}) {
  return postAi<{
    title: string;
    recommendedMinutes: number;
    questions: {
      prompt: string;
      questionType: string;
      options: string[];
      correctAnswer: string;
      explanation: string;
      marks: number;
      topic: string;
    }[];
  }>('/api/ai/exam', payload);
}

export async function requestRecommendations(payload: {
  gradeNumber: number;
  subjects: string[];
  recentScores: { subjectName: string; percentage: number; examTitle: string }[];
  model?: string;
}) {
  const res = await postAi<{
    recommendations: {
      subjectName: string;
      topic: string;
      reason: string;
      suggestedAction: string;
    }[];
  }>('/api/ai/recommendations', payload);
  return res.recommendations;
}
