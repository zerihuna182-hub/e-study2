# E-STUDY — Complete AI Education Platform (Grades 1–12)

E-STUDY is a full-stack educational platform built for Ethiopian students from Grade 1 to Grade 12 using React, TypeScript, Tailwind CSS, Express, Firebase Authentication, Cloud Firestore, and the Google Gemini API (`@google/genai`).

## Key Architecture

- **Frontend**: Vite + React 19 + TypeScript + Tailwind CSS v4 (with light/dark mode and Recharts analytics).
- **Server-Side AI Proxy (`server.ts`, `server/aiService.ts`)**: All Gemini API calls run exclusively on the server using `process.env.GEMINI_API_KEY`. Every `/api/ai/*` request verifies the caller's Firebase ID token and applies per-user sliding-window rate limiting and exponential backoff retries.
- **Database & Security (`firebase-blueprint.json`, `firestore.rules`)**: Role-based access control across `users`, `grades`, `subjects`, `units`, `chapters`, `lessons`, `questions`, `questionBanks`, `exams`, `examResults`, `studyPlans`, `homework`, `notes`, `flashcards`, `achievements`, `classes`, `teacherAssignments`, and `announcements`.

## Setup Instructions

1. **Environment Variables**:
   - Set `GEMINI_API_KEY` in Google AI Studio Secrets (or `.env` locally—never commit keys).
   - Set `APP_URL` if deploying behind a custom domain.
2. **Firebase Authentication Providers**:
   - Google Sign-In is enabled automatically.
   - To use Email/Password registration and password recovery, enable **Email/Password** in the Firebase Console under **Authentication > Sign-in method**.
3. **Install & Run**:
   ```bash
   npm install
   npm run dev
   ```
4. **Production Build & Start**:
   ```bash
   npm run build
   npm run start
   ```

## Vercel / Cloud Deployment Notes

- Configure `GEMINI_API_KEY` in your hosting provider's encrypted Environment Variables panel.
- Never expose `GEMINI_API_KEY` with a `VITE_` prefix.
- Deploy `firestore.rules` via Firebase CLI (`firebase deploy --only firestore:rules`) if moving to an external Firebase project.
