import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  AiServiceError,
  generateExam,
  generateQuestions,
  generateRecommendations,
  generateStudyPlan,
  runTutor,
} from './server/aiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read Firebase Project ID from provisioned config
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    firebaseProjectId = cfg.projectId || '';
  }
} catch {
  firebaseProjectId = '';
}

// Cache Google SecureToken x509 certificates for verifying Firebase ID Tokens
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Google public certificates for token verification.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await res.json()) as Record<string, string>;
  certCache = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

interface VerifiedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key ID');
  }

  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing certificate');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(sigB64);
  const valid = verifier.verify(cert, signature);
  if (!valid) {
    throw new Error('Invalid token signature');
  }

  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= now) {
    throw new Error('Token expired');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject');
  }
  if (firebaseProjectId) {
    if (payload.aud !== firebaseProjectId) {
      throw new Error('Token audience mismatch');
    }
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
      throw new Error('Token issuer mismatch');
    }
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
  };
}

interface AuthedRequest extends Request {
  user?: VerifiedUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch (err: any) {
    res.status(401).json({ error: err?.message || 'Invalid or expired authentication token.' });
  }
}

// Sliding-window per-user rate limiter (respecting Gemini free-tier quotas)
const rateBucket = new Map<string, number[]>();
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_MINUTE = 12;

function rateLimit(req: AuthedRequest, res: Response, next: NextFunction) {
  const uid = req.user?.uid || req.ip || 'anon';
  const now = Date.now();
  const timestamps = (rateBucket.get(uid) || []).filter((t) => now - t < WINDOW_MS);
  if (timestamps.length >= MAX_REQUESTS_PER_MINUTE) {
    res.status(429).json({
      error: 'AI request rate limit reached (12 requests/minute). Please wait a few seconds before trying again.',
      code: 'LOCAL_RATE_LIMIT',
    });
    return;
  }
  timestamps.push(now);
  rateBucket.set(uid, timestamps);
  next();
}

function handleAiError(res: Response, err: unknown) {
  if (err instanceof AiServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  res.status(500).json({ error: msg, code: 'SERVER_ERROR' });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'E-STUDY',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.post('/api/ai/questions', requireAuth, rateLimit, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body || {};
      if (!body.subjectName || !body.topic || !body.gradeNumber) {
        res.status(400).json({ error: 'gradeNumber, subjectName, and topic are required.' });
        return;
      }
      const questions = await generateQuestions({
        gradeNumber: Number(body.gradeNumber),
        subjectName: String(body.subjectName).slice(0, 100),
        unitTitle: body.unitTitle ? String(body.unitTitle).slice(0, 160) : undefined,
        chapterTitle: body.chapterTitle ? String(body.chapterTitle).slice(0, 160) : undefined,
        topic: String(body.topic).slice(0, 200),
        difficulty: body.difficulty || 'medium',
        questionType: body.questionType || 'mcq',
        count: Number(body.count || 5),
        verifiedContext: body.verifiedContext ? String(body.verifiedContext) : undefined,
        sourceCitation: body.sourceCitation ? String(body.sourceCitation) : undefined,
        model: body.model,
        thinkingLevel: body.thinkingLevel,
      });
      res.json({ questions });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/tutor', requireAuth, rateLimit, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body || {};
      if (!body.message || !body.subjectName || !body.gradeNumber) {
        res.status(400).json({ error: 'gradeNumber, subjectName, and message are required.' });
        return;
      }
      const result = await runTutor({
        gradeNumber: Number(body.gradeNumber),
        subjectName: String(body.subjectName).slice(0, 100),
        language: body.language || 'en',
        mode: body.mode || 'explain',
        message: String(body.message).slice(0, 4000),
        studentAnswer: body.studentAnswer ? String(body.studentAnswer).slice(0, 4000) : undefined,
        verifiedContext: body.verifiedContext ? String(body.verifiedContext) : undefined,
        history: Array.isArray(body.history) ? body.history : [],
        model: body.model,
        thinkingLevel: body.thinkingLevel,
      });
      res.json(result);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/study-plan', requireAuth, rateLimit, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body || {};
      if (!body.gradeNumber || !Array.isArray(body.subjects) || body.subjects.length === 0) {
        res.status(400).json({ error: 'gradeNumber and at least one subject are required.' });
        return;
      }
      const plan = await generateStudyPlan({
        gradeNumber: Number(body.gradeNumber),
        subjects: body.subjects.map((s: unknown) => String(s).slice(0, 80)),
        horizon: body.horizon || 'weekly',
        hoursPerDay: Number(body.hoursPerDay || 2),
        targetExamDate: body.targetExamDate ? String(body.targetExamDate).slice(0, 32) : undefined,
        weakSubjects: Array.isArray(body.weakSubjects) ? body.weakSubjects.map((s: unknown) => String(s)) : [],
        averageScore: typeof body.averageScore === 'number' ? body.averageScore : undefined,
        model: body.model,
        thinkingLevel: body.thinkingLevel,
      });
      res.json(plan);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/exam', requireAuth, rateLimit, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body || {};
      if (!body.gradeNumber || !body.subjectName || !body.topics) {
        res.status(400).json({ error: 'gradeNumber, subjectName, and topics are required.' });
        return;
      }
      const exam = await generateExam({
        gradeNumber: Number(body.gradeNumber),
        subjectName: String(body.subjectName).slice(0, 100),
        examType: body.examType || 'practice',
        topics: String(body.topics).slice(0, 400),
        questionCount: Number(body.questionCount || 10),
        verifiedContext: body.verifiedContext ? String(body.verifiedContext) : undefined,
        model: body.model,
        thinkingLevel: body.thinkingLevel,
      });
      res.json(exam);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/recommendations', requireAuth, rateLimit, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body || {};
      if (!body.gradeNumber || !Array.isArray(body.subjects)) {
        res.status(400).json({ error: 'gradeNumber and subjects are required.' });
        return;
      }
      const recommendations = await generateRecommendations({
        gradeNumber: Number(body.gradeNumber),
        subjects: body.subjects.map((s: unknown) => String(s).slice(0, 80)),
        recentScores: Array.isArray(body.recentScores) ? body.recentScores : [],
        model: body.model,
      });
      res.json({ recommendations });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`E-STUDY server running on http://localhost:${port}`);
  });
}

startServer();
