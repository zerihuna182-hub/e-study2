# E-STUDY Security Specification

## 1. Data Invariants
1. User profiles (`/users/{userId}`) enforce strict PII isolation: only the owning user or an admin can read a profile, and self-registration cannot assign `teacher` or `admin` roles.
2. Administrator authority is verified strictly via `/admins/{uid}` or verified bootstrapped admin email (`request.auth.token.email_verified == true`), never client-supplied role claims.
3. All timestamps (`createdAt`, `updatedAt`, `submittedAt`, `joinedAt`, `earnedAt`) are validated against `request.time`.
4. All document IDs and foreign-key IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128.
5. Every string and array property enforces explicit `.size()` boundaries to block payload exhaustion.
6. Class memberships (`/classes/{classId}/members/{studentId}`) and homework submissions (`/homework/{homeworkId}/submissions/{submissionId}`) enforce Master Gate parent existence and relational authorization.
7. List queries on user-owned collections (`studyPlans`, `flashcards`, `achievements`, `examResults`, `notes`, `questions`, `questionBanks`) explicitly evaluate `resource.data` ownership/visibility inside the rule.
8. Completed `examResults` lock `score`, `totalMarks`, `percentage`, `studentId`, and `answers` from student tampering; only teachers or admins can append feedback/review status.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Student registers `/users/{uid}` with `role: "admin"` or updates their own `role` to `"teacher"`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to write a `studyPlan` or `question`.
3. **PII Blanket Read**: Student A attempts `get(/users/studentB)` or `list(/users)`.
4. **Shadow Field Injection**: User creates a `note` with an unexpected extra key `isSystemVerified: true`.
5. **Client Timestamp Spoofing**: User creates a `studyPlan` with a backdated `createdAt` string instead of `request.time`.
6. **ID Poisoning**: User attempts to write `/notes/<2000-char-id>` or `/notes/invalid$id`.
7. **Orphaned Subcollection Write**: Student attempts to join `/classes/nonexistentClass/members/{uid}`.
8. **Exam Score Tampering**: Student updates `/examResults/{id}` attempting to modify `score` or `percentage`.
9. **Unauthorized Curriculum Mutation**: Student attempts to create or overwrite `/lessons/{lessonId}` or `/aiConfig/default`.
10. **Cross-Student Private Read**: Student A queries `/studyPlans` or `/flashcards` belonging to Student B.
11. **Unbounded Array Exhaustion**: User creates a `studyPlan` with 500 task items or a `lesson` with a 50KB body.
12. **Teacher Impersonation on Homework**: Student creates `/homework/{id}` with `teacherId` set to a teacher's UID.
