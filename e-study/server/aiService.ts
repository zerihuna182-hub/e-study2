import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const ALLOWED_THINKING = new Set(['LOW', 'MEDIUM', 'HIGH']);

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiServiceError(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets.',
      503,
      'MISSING_API_KEY',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class AiServiceError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'AI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function resolveModel(requested?: string): string {
  if (requested && ALLOWED_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-4-hydrogen';
}

export function resolveThinking(requested?: string): ThinkingLevel {
  if (requested && ALLOWED_THINKING.has(requested)) {
    return requested as ThinkingLevel;
  }
  return ThinkingLevel.LOW;
}

async function withRetries<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const status = err?.status || err?.statusCode || 0;
      const msg = String(err?.message || err || '');

      if (msg.includes('API_KEY_INVALID') || status === 400 && msg.includes('API key')) {
        throw new AiServiceError('Invalid Gemini API key. Check your GEMINI_API_KEY in Settings > Secrets.', 401, 'API_KEY_INVALID');
      }
      if (status === 403 || msg.includes('PERMISSION_DENIED')) {
        throw new AiServiceError('Gemini API permission denied. Verify your API key in Settings > Secrets.', 403, 'PERMISSION_DENIED');
      }
      if (status === 404 || msg.includes('NOT_FOUND')) {
        throw new AiServiceError('Configured Gemini model was not found or is unsupported.', 404, 'MODEL_NOT_FOUND');
      }

      const retryable = status === 429 || status === 503 || status === 500 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('unavailable');
      if (!retryable || attempt === maxAttempts) {
        if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
          throw new AiServiceError('Gemini API rate limit or free-tier quota exceeded. Please wait a moment and try again.', 429, 'RATE_LIMIT');
        }
        throw new AiServiceError(msg || 'Upstream Gemini request failed.', status >= 400 ? status : 502, 'UPSTREAM_ERROR');
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

export interface GenerateQuestionsInput {
  gradeNumber: number;
  subjectName: string;
  unitTitle?: string;
  chapterTitle?: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: 'mcq' | 'true_false' | 'fill_blank' | 'matching' | 'short_answer' | 'essay' | 'math_problem';
  count: number;
  verifiedContext?: string;
  sourceCitation?: string;
  model?: string;
  thinkingLevel?: string;
}

export async function generateQuestions(input: GenerateQuestionsInput) {
  const ai = getClient();
  const model = resolveModel(input.model);
  const thinkingLevel = resolveThinking(input.thinkingLevel);
  const count = Math.min(Math.max(1, Math.floor(input.count || 5)), 15);

  const groundingClause = input.verifiedContext?.trim()
    ? `BASE EVERY QUESTION STRICTLY ON THIS VERIFIED CURRICULUM MATERIAL (Citation: ${input.sourceCitation || 'Uploaded Verified Notes'}):\n"""\n${input.verifiedContext.slice(0, 12000)}\n"""\nDo NOT invent outside textbook facts that contradict this verified source.`
    : `No verified textbook excerpt was attached for this topic. Generate original, accurate Ethiopian Grade ${input.gradeNumber} academic practice questions on the specified topic without claiming verbatim official MoE textbook quotations.`;

  const prompt = `Generate ${count} educational questions for Ethiopian Grade ${input.gradeNumber} ${input.subjectName}.
Unit: ${input.unitTitle || 'General'}
Chapter: ${input.chapterTitle || 'General'}
Topic: ${input.topic}
Difficulty: ${input.difficulty}
Question Type: ${input.questionType}

${groundingClause}

Rules by questionType:
- mcq: Provide 4 clear answer choices in "options" array (e.g. ["A) ...", "B) ...", "C) ...", "D) ..."]). "correctAnswer" must match the exact option text.
- true_false: Provide ["True", "False"] in "options". "correctAnswer" must be "True" or "False".
- fill_blank: Include "_____" in "prompt". Provide the exact missing phrase in "correctAnswer". "options" should be [].
- matching: Present 4 pairs labeled 1-4 and A-D in "prompt", put matching key in "correctAnswer" (e.g. "1-B, 2-D, 3-A, 4-C"). "options" should be [].
- short_answer / essay / math_problem: Provide a clear, rigorous problem/prompt, complete solution or marking rubric in "correctAnswer", and step-by-step teaching explanation in "explanation". "options" should be [].`;

  return withRetries(async () => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: 'You are an expert Ethiopian curriculum assessment author for Grades 1-12. Return strict valid JSON matching the schema.',
        thinkingConfig: { thinkingLevel },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  marks: { type: Type.NUMBER },
                  topic: { type: Type.STRING },
                  gradeNumber: { type: Type.INTEGER },
                  questionType: { type: Type.STRING },
                },
                required: ['prompt', 'options', 'correctAnswer', 'explanation', 'difficulty', 'marks', 'topic', 'gradeNumber', 'questionType'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim());
    if (!Array.isArray(parsed.questions)) {
      throw new AiServiceError('Model returned unexpected JSON shape for questions.', 502, 'INVALID_AI_JSON');
    }
    return parsed.questions;
  });
}

export interface TutorInput {
  gradeNumber: number;
  subjectName: string;
  language: 'en' | 'om' | 'am';
  mode: 'explain' | 'step_by_step' | 'examples' | 'exercise' | 'check_answer' | 'homework_help' | 'summarize';
  message: string;
  studentAnswer?: string;
  verifiedContext?: string;
  history?: { role: 'user' | 'model'; text: string }[];
  model?: string;
  thinkingLevel?: string;
}

const LANG_LABEL: Record<string, string> = {
  en: 'English',
  om: 'Afaan Oromoo (Oromo language, written cleanly in Qubee)',
  am: 'Amharic (አማርኛ, written clearly in Ethiopic Geʽez script)',
};

export async function runTutor(input: TutorInput) {
  const ai = getClient();
  const model = resolveModel(input.model);
  const thinkingLevel = resolveThinking(input.thinkingLevel);

  const systemInstruction = `You are E-STUDY AI Personal Teacher for Ethiopian Grade ${input.gradeNumber} students studying ${input.subjectName}.
Respond strictly in ${LANG_LABEL[input.language] || 'English'}.
Adapt vocabulary, rigor, and examples to Grade ${input.gradeNumber}.
Never invent official textbook passages; if verified curriculum notes are provided, ground your teaching in them.
Always be encouraging, clear, structured, and pedagogically accurate.`;

  const modeDirectives: Record<string, string> = {
    explain: 'Explain the lesson or concept clearly at Grade ' + input.gradeNumber + ' level with key takeaways.',
    step_by_step: 'Break down this difficult topic step-by-step with numbered stages and clear intuition.',
    examples: 'Provide 3 worked examples progressing from foundational to challenging.',
    exercise: 'Give 3 focused practice exercises for the student to try, with hints (and brief answer key at the bottom).',
    check_answer: `Evaluate the student's submitted answer carefully. Identify what is right, gently correct mistakes, and show the complete model solution.\nStudent Answer: ${input.studentAnswer || '(none provided)'}`,
    homework_help: 'Guide the student through this homework question without just handing over a bare answer—teach the method and verify reasoning.',
    summarize: 'Summarize the provided lesson notes into clear bullet points, definitions, and formulas to remember.',
  };

  const historyText = (input.history || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
    .join('\n');

  const contextBlock = input.verifiedContext?.trim()
    ? `\nVerified Curriculum Reference:\n"""\n${input.verifiedContext.slice(0, 10000)}\n"""\n`
    : '';

  const prompt = `${modeDirectives[input.mode] || modeDirectives.explain}
${contextBlock}
${historyText ? `Recent Conversation:\n${historyText}\n` : ''}
Student Request: ${input.message}`;

  return withRetries(async () => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING, description: 'Full formatted pedagogical response in the requested language.' },
            keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING }, description: '2-5 key terms or takeaways.' },
            followUpPractice: { type: Type.STRING, description: 'One quick follow-up question to check understanding.' },
            isAnswerCorrect: { type: Type.BOOLEAN, description: 'Only meaningful in check_answer mode; false otherwise.' },
          },
          required: ['reply', 'keyConcepts', 'followUpPractice'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (!parsed.reply) {
      throw new AiServiceError('Model returned an empty tutor response.', 502, 'INVALID_AI_JSON');
    }
    return parsed;
  });
}

export interface StudyPlanInput {
  gradeNumber: number;
  subjects: string[];
  horizon: 'daily' | 'weekly' | 'monthly';
  hoursPerDay: number;
  targetExamDate?: string;
  weakSubjects?: string[];
  averageScore?: number;
  model?: string;
  thinkingLevel?: string;
}

export async function generateStudyPlan(input: StudyPlanInput) {
  const ai = getClient();
  const model = resolveModel(input.model);
  const thinkingLevel = resolveThinking(input.thinkingLevel);

  const prompt = `Create a realistic ${input.horizon} study plan for an Ethiopian Grade ${input.gradeNumber} student.
Subjects: ${input.subjects.join(', ')}
Available study hours per day: ${input.hoursPerDay}
Target Exam Date: ${input.targetExamDate || 'Upcoming term exams'}
Priority / Challenging Subjects: ${(input.weakSubjects && input.weakSubjects.length > 0) ? input.weakSubjects.join(', ') : 'Balanced across all subjects'}
Current Average Exam Score: ${input.averageScore ?? 'Not yet recorded'}%

Generate between 6 and 14 concrete, actionable study tasks tailored to the ${input.horizon} horizon.`;

  return withRetries(async () => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: 'You are an academic study coach for Ethiopian Grade 1-12 students. Return strict JSON.',
        thinkingConfig: { thinkingLevel },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayLabel: { type: Type.STRING, description: 'e.g., Today 4:00 PM, Monday, Week 1' },
                  subjectName: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  taskType: { type: Type.STRING, description: 'review | practice | exam_prep | summary' },
                },
                required: ['dayLabel', 'subjectName', 'topic', 'durationMinutes', 'taskType'],
              },
            },
          },
          required: ['title', 'summary', 'tasks'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (!Array.isArray(parsed.tasks) || parsed.tasks.length === 0) {
      throw new AiServiceError('Model failed to produce study plan tasks.', 502, 'INVALID_AI_JSON');
    }
    return parsed;
  });
}

export interface GenerateExamInput {
  gradeNumber: number;
  subjectName: string;
  examType: 'unit' | 'chapter' | 'mock' | 'practice' | 'final';
  topics: string;
  questionCount: number;
  verifiedContext?: string;
  model?: string;
  thinkingLevel?: string;
}

export async function generateExam(input: GenerateExamInput) {
  const ai = getClient();
  const model = resolveModel(input.model);
  const thinkingLevel = resolveThinking(input.thinkingLevel);
  const count = Math.min(Math.max(3, Math.floor(input.questionCount || 10)), 25);

  const grounding = input.verifiedContext?.trim()
    ? `Base questions on this verified curriculum material:\n"""\n${input.verifiedContext.slice(0, 12000)}\n"""`
    : `Generate accurate practice questions aligned with Ethiopian Grade ${input.gradeNumber} ${input.subjectName} topics: ${input.topics}.`;

  const prompt = `Build a ${input.examType} examination for Ethiopian Grade ${input.gradeNumber} ${input.subjectName}.
Topics covered: ${input.topics}
Total questions: ${count}
Include a balanced mix of multiple-choice (mcq), true/false (true_false), and 1-2 short_answer questions.
${grounding}`;

  return withRetries(async () => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: 'You are an Ethiopian national examination designer. Return strict valid JSON.',
        thinkingConfig: { thinkingLevel },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            recommendedMinutes: { type: Type.INTEGER },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  questionType: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  marks: { type: Type.NUMBER },
                  topic: { type: Type.STRING },
                },
                required: ['prompt', 'questionType', 'options', 'correctAnswer', 'explanation', 'marks', 'topic'],
              },
            },
          },
          required: ['title', 'recommendedMinutes', 'questions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new AiServiceError('Model failed to generate examination questions.', 502, 'INVALID_AI_JSON');
    }
    return parsed;
  });
}

export interface RecommendationsInput {
  gradeNumber: number;
  subjects: string[];
  recentScores: { subjectName: string; percentage: number; examTitle: string }[];
  model?: string;
}

export async function generateRecommendations(input: RecommendationsInput) {
  const ai = getClient();
  const model = resolveModel(input.model);

  const prompt = `Analyze this Ethiopian Grade ${input.gradeNumber} student's performance and recommend 4 targeted study actions/lessons.
Subjects: ${input.subjects.join(', ')}
Recent Exam Results: ${JSON.stringify(input.recentScores.slice(0, 10))}`;

  return withRetries(async () => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: 'Provide practical, encouraging academic recommendations in JSON.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  subjectName: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  suggestedAction: { type: Type.STRING },
                },
                required: ['subjectName', 'topic', 'reason', 'suggestedAction'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"recommendations":[]}').trim());
    return Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
  });
}
