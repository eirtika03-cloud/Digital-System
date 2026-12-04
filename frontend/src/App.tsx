/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StudentShell } from './components/StudentShell';
import { FocusLedgerProvider, useFocusLedger } from './context/FocusLedgerContext';
import { AdminPortalView } from './views/AdminPortalView';
import { AnalyticsReportsView } from './views/AnalyticsReportsView';
import { DashboardView } from './views/DashboardView';
import { FlashcardsView } from './views/FlashcardsView';
import { GoalsPreferencesView } from './views/GoalsPreferencesView';
import { LoginView } from './views/LoginView';
import { MockTestCentreView } from './views/MockTestCentreView';
import { PracticeArenaView } from './views/PracticeArenaView';
import { QuizzesView } from './views/QuizzesView';
import { SmartPlannerView } from './views/SmartPlannerView';
import { StudyTimerView } from './views/StudyTimerView';
import { SubjectsTopicsView } from './views/SubjectsTopicsView';

function FocusLedgerRouter() {
  const { route, loading, authenticated } = useFocusLedger();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface-variant font-label text-label-lg">
        Loading FocusLedger workspace...
      </div>
    );
  }

  if (route === 'admin') {
    return <AdminPortalView />;
  }

  if (!authenticated || route === 'login') {
    return <LoginView />;
  }

  return (
    <StudentShell>
      {route === 'dashboard' && <DashboardView />}
      {route === 'timer' && <StudyTimerView />}
      {route === 'planner' && <SmartPlannerView />}
      {route === 'subjects' && <SubjectsTopicsView />}
      {route === 'analytics' && <AnalyticsReportsView />}
      {route === 'goals' && <GoalsPreferencesView />}
      {route === 'quizzes' && <QuizzesView />}
      {route === 'flashcards' && <FlashcardsView />}
      {route === 'practice' && <PracticeArenaView />}
      {route === 'mock-tests' && <MockTestCentreView />}
    </StudentShell>
  );
}

export default function App() {
  return (
    <FocusLedgerProvider>
      <FocusLedgerRouter />
    </FocusLedgerProvider>
  );
}
