import { useState } from 'react';
import { AdminConsole } from './components/AdminConsole';
import { AiPersonalTutor } from './components/AiPersonalTutor';
import { AppShell, WorkspaceTab } from './components/AppShell';
import { AuthLanding } from './components/AuthLanding';
import { ClassesAndHomework } from './components/ClassesAndHomework';
import { CurriculumLibrary } from './components/CurriculumLibrary';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExaminationsHub } from './components/ExaminationsHub';
import { QuestionGenerator } from './components/QuestionGenerator';
import { StudentDashboard } from './components/StudentDashboard';
import { StudyPlanner } from './components/StudyPlanner';
import { AuthProvider, useAuth } from './context/AuthContext';

function MainWorkspace() {
  const { authReady, firebaseUser, profile, effectiveRole } = useAuth();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [tutorContext, setTutorContext] = useState<{
    subjectName: string;
    verifiedContext: string;
    topic: string;
  } | null>(null);
  const [generatorContext, setGeneratorContext] = useState<{
    subjectName: string;
    verifiedContext: string;
    topic: string;
    citation: string;
  } | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1528] text-slate-600 dark:text-slate-300 text-sm">
        Loading E-STUDY workspace...
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
    return <AuthLanding />;
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <StudentDashboard onNavigate={setActiveTab} />}
      {activeTab === 'curriculum' && (
        <CurriculumLibrary
          onSendToTutor={(ctx) => {
            setTutorContext(ctx);
            setActiveTab('tutor');
          }}
          onSendToGenerator={(ctx) => {
            setGeneratorContext(ctx);
            setActiveTab('generator');
          }}
        />
      )}
      {activeTab === 'tutor' && <AiPersonalTutor initialContext={tutorContext} />}
      {activeTab === 'generator' && <QuestionGenerator initialContext={generatorContext} />}
      {activeTab === 'exams' && <ExaminationsHub />}
      {activeTab === 'planner' && <StudyPlanner />}
      {activeTab === 'classes' && <ClassesAndHomework />}
      {activeTab === 'admin' && effectiveRole === 'admin' && <AdminConsole />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MainWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
