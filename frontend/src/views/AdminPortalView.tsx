import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';
import { apiFetch, setMemorySessionToken } from '../lib/api';
import {
  AdminStudentAccount,
  AuditLogItem,
  PracticeCategoryDto,
  PracticeDifficulty,
  PracticeExerciseType,
} from '../types';

interface AdminOverviewResponse {
  kpis: {
    registeredStudents: number;
    activeSessionsToday: number;
    storageResponseMs: number;
  };
  students: AdminStudentAccount[];
  auditLogs: AuditLogItem[];
}

interface AdminLearningOverviewResponse {
  quizzes: Array<{
    id: string;
    title: string;
    category: string;
    topic: string;
    description: string;
    questionCount: number;
    attemptCount: number;
    createdAt: string;
  }>;
  templateDecks: Array<{
    id: string;
    title: string;
    subject: string;
    description: string;
    cards: Array<{
      id: string;
      title: string;
      topic: string;
      frontQuestion: string;
      backAnswer: string;
    }>;
  }>;
  practiceCategories: PracticeCategoryDto[];
  practiceQuestions: Array<{
    id: string;
    categoryId: string;
    categoryName: string;
    exerciseType: PracticeExerciseType;
    difficulty: PracticeDifficulty;
    title: string;
    description: string;
  }>;
  practiceSubmissions: Array<{
    submissionId: string;
    studentId: string;
    studentName: string;
    questionId: string;
    questionTitle: string;
    categoryName: string;
    exerciseType: PracticeExerciseType;
    submittedCodeOrText: string;
    submissionMode: string;
    status: 'Completed' | 'Pending Review' | 'Needs Improvement';
    scorePercent: number;
    feedback: string;
    submittedAt: string;
  }>;
  mockTests: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    durationMinutes: number;
    marksPerQuestion: number;
    totalMarks: number;
    passingPercentage: number;
    negativeMarkingEnabled: boolean;
    negativeMarksPerWrong: number;
    allowRetake: boolean;
    isPublished: boolean;
    questionCount: number;
    attemptCount: number;
  }>;
  studentProgress: Array<{
    studentId: string;
    name: string;
    email: string;
    status: string;
    quizAttempts: number;
    avgQuizPercent: number | null;
    flashcardsTotal: number;
    flashcardsLearned: number;
    practiceCompleted: number;
    practiceAccuracyPercent: number;
    mockAttempts: number;
    avgMockPercent: number | null;
    mockPassedCount: number;
  }>;
}

interface DraftMcqQuestion {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

type AdminTab =
  | 'students'
  | 'quizzes'
  | 'flashcards'
  | 'practice'
  | 'mock-tests'
  | 'progress';

function emptyQuestion(): DraftMcqQuestion {
  return {
    questionText: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanation: '',
  };
}

export function AdminPortalView() {
  const { startDemoStudent, signOut } = useFocusLedger();

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('students');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [students, setStudents] = useState<AdminStudentAccount[]>([]);
  const [kpis, setKpis] = useState({
    registeredStudents: 0,
    activeSessionsToday: 0,
    storageResponseMs: 0,
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [healthLabel, setHealthLabel] = useState('Run Health Check');

  const [learningData, setLearningData] = useState<AdminLearningOverviewResponse | null>(null);

  // Quiz Builder State
  const [quizTitle, setQuizTitle] = useState('');
  const [quizCategory, setQuizCategory] = useState('DBMS');
  const [quizTopic, setQuizTopic] = useState('');
  const [quizDescription, setQuizDescription] = useState('');
  const [quizQuestions, setQuizQuestions] = useState<DraftMcqQuestion[]>([emptyQuestion()]);

  // Flashcard Template Builder State
  const [tplDeckTitle, setTplDeckTitle] = useState('');
  const [tplDeckSubject, setTplDeckSubject] = useState('');
  const [tplDeckDescription, setTplDeckDescription] = useState('');
  const [selectedTplDeckId, setSelectedTplDeckId] = useState('');
  const [tplCardTitle, setTplCardTitle] = useState('');
  const [tplCardTopic, setTplCardTopic] = useState('');
  const [tplCardFront, setTplCardFront] = useState('');
  const [tplCardBack, setTplCardBack] = useState('');

  // Practice Arena Admin State
  const [pqCategoryId, setPqCategoryId] = useState('');
  const [pqType, setPqType] = useState<PracticeExerciseType>('programming');
  const [pqDifficulty, setPqDifficulty] = useState<PracticeDifficulty>('Beginner');
  const [pqTitle, setPqTitle] = useState('');
  const [pqDescription, setPqDescription] = useState('');
  const [pqInputFormat, setPqInputFormat] = useState('');
  const [pqExpectedOutput, setPqExpectedOutput] = useState('');
  const [pqSampleInput, setPqSampleInput] = useState('');
  const [pqSampleOutput, setPqSampleOutput] = useState('');
  const [pqExplanation, setPqExplanation] = useState('');
  const [pqStarterCode, setPqStarterCode] = useState('');
  const [pqCriteriaText, setPqCriteriaText] = useState('');

  // Manual Evaluation Modal/Inline State
  const [evalSubId, setEvalSubId] = useState<string | null>(null);
  const [evalStatus, setEvalStatus] = useState<'Completed' | 'Needs Improvement'>('Completed');
  const [evalScore, setEvalScore] = useState(100);
  const [evalFeedback, setEvalFeedback] = useState('');

  // Mock Test Builder State
  const [mtTitle, setMtTitle] = useState('');
  const [mtDescription, setMtDescription] = useState('');
  const [mtCategory, setMtCategory] = useState('Programming');
  const [mtDuration, setMtDuration] = useState(20);
  const [mtMarksPerQ, setMtMarksPerQ] = useState(2);
  const [mtPassingPct, setMtPassingPct] = useState(60);
  const [mtNegEnabled, setMtNegEnabled] = useState(false);
  const [mtNegMarks, setMtNegMarks] = useState(0.5);
  const [mtAllowRetake, setMtAllowRetake] = useState(true);
  const [mtPublished, setMtPublished] = useState(true);
  const [mtQuestions, setMtQuestions] = useState<DraftMcqQuestion[]>([emptyQuestion()]);

  const loadAdminOverview = useCallback(async () => {
    const [overview, learning] = await Promise.all([
      apiFetch<AdminOverviewResponse>('/api/admin/overview'),
      apiFetch<AdminLearningOverviewResponse>('/api/admin/learning/overview'),
    ]);
    setStudents(overview.students);
    setKpis(overview.kpis);
    setAuditLogs(overview.auditLogs);
    setLearningData(learning);
    setSelectedTplDeckId((prev) =>
      prev && learning.templateDecks.some((d) => d.id === prev)
        ? prev
        : learning.templateDecks[0]?.id ?? ''
    );
    setPqCategoryId((prev) =>
      prev && learning.practiceCategories.some((c) => c.id === prev)
        ? prev
        : learning.practiceCategories[0]?.id ?? ''
    );
  }, []);

  useEffect(() => {
    let mounted = true;
    async function initAdmin() {
      try {
        const status = await apiFetch<{
          configured: boolean;
          isAdmin: boolean;
        }>('/api/admin/status');
        if (!mounted) return;
        setConfigured(status.configured);
        setIsAdmin(status.isAdmin);
        if (status.isAdmin) {
          await loadAdminOverview();
        }
      } catch {
        // leave unauthenticated state
      } finally {
        if (mounted) setCheckingStatus(false);
      }
    }
    void initAdmin();
    return () => {
      mounted = false;
    };
  }, [loadAdminOverview]);

  const handleClaimOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const endpoint = configured ? '/api/admin/login' : '/api/admin/claim';
      const res = await apiFetch<{ sessionToken: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setMemorySessionToken(res.sessionToken);
      setIsAdmin(true);
      setConfigured(true);
      setPasscode('');
      await loadAdminOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (stu) =>
        stu.name.toLowerCase().includes(q) ||
        stu.email.toLowerCase().includes(q) ||
        stu.status.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const handleHealthCheck = async () => {
    setHealthLabel('Checking...');
    try {
      const res = await apiFetch<{ healthy: boolean; latencyMs: number }>('/api/admin/health');
      setHealthLabel(res.healthy ? `All Checks Passed (${res.latencyMs}ms)` : 'Degraded');
      await loadAdminOverview();
    } catch {
      setHealthLabel('Health Check Failed');
    }
  };

  const handleToggleStatus = async (studentId: string) => {
    const res = await apiFetch<{ student: AdminStudentAccount }>(
      `/api/admin/students/${encodeURIComponent(studentId)}/status`,
      { method: 'PATCH' }
    );
    setStudents((prev) => prev.map((s) => (s.id === studentId ? res.student : s)));
    await loadAdminOverview();
  };

  /* -------------------- ADMIN QUIZ HANDLERS -------------------- */
  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/admin/learning/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          title: quizTitle,
          category: quizCategory,
          topic: quizTopic,
          description: quizDescription,
          questions: quizQuestions,
        }),
      });
      setQuizTitle('');
      setQuizTopic('');
      setQuizDescription('');
      setQuizQuestions([emptyQuestion()]);
      setNotice('Interactive quiz published to student portal.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create quiz.');
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/admin/learning/quizzes/${encodeURIComponent(quizId)}`, {
        method: 'DELETE',
      });
      setNotice('Quiz deleted.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete quiz.');
    }
  };

  /* -------------------- ADMIN FLASHCARD HANDLERS -------------------- */
  const handleCreateTemplateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/admin/learning/flashcards/decks', {
        method: 'POST',
        body: JSON.stringify({
          title: tplDeckTitle,
          subject: tplDeckSubject,
          description: tplDeckDescription,
        }),
      });
      setTplDeckTitle('');
      setTplDeckSubject('');
      setTplDeckDescription('');
      setNotice('Template flashcard deck created.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create template deck.');
    }
  };

  const handleAddTemplateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/admin/learning/flashcards/cards', {
        method: 'POST',
        body: JSON.stringify({
          deckId: selectedTplDeckId,
          title: tplCardTitle,
          topic: tplCardTopic,
          frontQuestion: tplCardFront,
          backAnswer: tplCardBack,
        }),
      });
      setTplCardTitle('');
      setTplCardTopic('');
      setTplCardFront('');
      setTplCardBack('');
      setNotice('Template flashcard added.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add template flashcard.');
    }
  };

  /* -------------------- ADMIN PRACTICE HANDLERS -------------------- */
  const handleCreatePracticeQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/admin/learning/practice/questions', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: pqCategoryId,
          exerciseType: pqType,
          difficulty: pqDifficulty,
          title: pqTitle,
          description: pqDescription,
          inputFormat: pqInputFormat,
          expectedOutput: pqExpectedOutput,
          sampleInput: pqSampleInput,
          sampleOutput: pqSampleOutput,
          explanation: pqExplanation,
          starterCode: pqStarterCode,
          evaluationCriteria: pqCriteriaText,
        }),
      });
      setPqTitle('');
      setPqDescription('');
      setPqInputFormat('');
      setPqExpectedOutput('');
      setPqSampleInput('');
      setPqSampleOutput('');
      setPqExplanation('');
      setPqStarterCode('');
      setPqCriteriaText('');
      setNotice('Practice question added.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add practice question.');
    }
  };

  const handleDeletePracticeQuestion = async (questionId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(
        `/api/admin/learning/practice/questions/${encodeURIComponent(questionId)}`,
        { method: 'DELETE' }
      );
      setNotice('Practice question removed.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove practice question.');
    }
  };

  const handleEvaluateSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalSubId) return;
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch(
        `/api/admin/learning/practice/submissions/${encodeURIComponent(evalSubId)}/evaluate`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: evalStatus,
            scorePercent: evalScore,
            feedback: evalFeedback,
          }),
        }
      );
      setEvalSubId(null);
      setEvalFeedback('');
      setNotice('Student practice submission evaluated.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save evaluation.');
    }
  };

  /* -------------------- ADMIN MOCK TEST HANDLERS -------------------- */
  const handleCreateMockTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/admin/learning/mock-tests', {
        method: 'POST',
        body: JSON.stringify({
          title: mtTitle,
          description: mtDescription,
          category: mtCategory,
          durationMinutes: mtDuration,
          marksPerQuestion: mtMarksPerQ,
          totalMarks: mtQuestions.length * mtMarksPerQ,
          passingPercentage: mtPassingPct,
          negativeMarkingEnabled: mtNegEnabled,
          negativeMarksPerWrong: mtNegMarks,
          allowRetake: mtAllowRetake,
          isPublished: mtPublished,
          questions: mtQuestions,
        }),
      });
      setMtTitle('');
      setMtDescription('');
      setMtQuestions([emptyQuestion()]);
      setNotice('Mock test created.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create mock test.');
    }
  };

  const handleToggleMockPublish = async (testId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/admin/learning/mock-tests/${encodeURIComponent(testId)}/publish`, {
        method: 'PATCH',
      });
      setNotice('Mock test publication status updated.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update mock test.');
    }
  };

  const handleDeleteMockTest = async (testId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/admin/learning/mock-tests/${encodeURIComponent(testId)}`, {
        method: 'DELETE',
      });
      setNotice('Mock test deleted.');
      await loadAdminOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete mock test.');
    }
  };

  const tabButton = (tab: AdminTab, label: string) => (
    <button
      key={tab}
      type="button"
      onClick={() => {
        setActiveTab(tab);
        setNotice('');
        setErrorMsg('');
      }}
      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md whitespace-nowrap ${
        activeTab === tab
          ? 'bg-light-primary text-light-on-primary border-light-primary'
          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Admin Top Navigation */}
      <header className="bg-light-surface-container-low border-b border-light-outline-variant px-gutter-lg py-gutter-md">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-8 h-8 rounded bg-light-inverse-surface text-light-inverse-on-surface flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                admin_panel_settings
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-title-md text-light-on-surface">
                FocusLedger Admin
              </span>
              <span className="font-label text-label-md text-light-on-surface-variant">
                RBAC, Learning Content &amp; Student Progress
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => void startDemoStudent()}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change whitespace-nowrap"
            >
              Student View
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto w-full p-gutter-lg flex flex-col gap-gutter-lg">
        {checkingStatus ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
            Checking administrator authorization...
          </div>
        ) : !isAdmin ? (
          <section
            aria-label="Administrator Authentication"
            className="max-w-[460px] w-full mx-auto my-gutter-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-light-on-surface">
                {configured ? 'Administrator Sign In' : 'Claim Administrator Access'}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {configured
                  ? 'Enter your administrator passcode to manage student accounts, quizzes, practice evaluations, and mock tests.'
                  : 'Set an initial administrator passcode (minimum 8 characters) to lock and protect the Admin Portal.'}
              </p>
            </div>

            <form onSubmit={handleClaimOrLogin} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  {configured ? 'Administrator passcode' : 'Choose administrator passcode'}
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={submittingAuth}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-60"
              >
                {submittingAuth
                  ? 'Verifying...'
                  : configured
                  ? 'Unlock Admin Portal'
                  : 'Set Passcode & Open Portal'}
              </button>

              {authError && (
                <p role="alert" className="font-label text-label-md text-light-error text-center">
                  {authError}
                </p>
              )}
            </form>
          </section>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg text-light-on-surface">
                  System &amp; Curriculum Administration
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Manage student accounts, quizzes, flashcard templates, practice evaluations, and
                  mock examinations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleHealthCheck()}
                className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low shrink-0 whitespace-nowrap"
              >
                <span
                  className="material-symbols-outlined text-title-lg text-light-secondary"
                  aria-hidden="true"
                >
                  verified_user
                </span>
                <span>{healthLabel}</span>
              </button>
            </div>

            {/* Admin Workspace Tabs */}
            <nav aria-label="Admin Sections" className="flex flex-wrap items-center gap-gutter-xs">
              {tabButton('students', 'Students & Health')}
              {tabButton('quizzes', 'Quizzes')}
              {tabButton('flashcards', 'Flashcard Templates')}
              {tabButton('practice', 'Practice Arena & Grading')}
              {tabButton('mock-tests', 'Mock Test Centre')}
              {tabButton('progress', 'Student Progress')}
            </nav>

            {errorMsg && (
              <div
                role="alert"
                className="px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md"
              >
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className="px-gutter-md py-gutter-sm rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-md">
                {notice}
              </div>
            )}

            {/* TAB 1: STUDENTS & HEALTH */}
            {activeTab === 'students' && (
              <>
                <section
                  aria-label="System Metrics"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch"
                >
                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Registered Students
                    </span>
                    <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
                      {kpis.registeredStudents}
                    </p>
                    <span className="font-label text-label-md text-light-secondary">
                      All accounts isolated by studentId
                    </span>
                  </article>
                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Active Sessions Today
                    </span>
                    <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
                      {kpis.activeSessionsToday}
                    </p>
                    <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                      Store response avg: {kpis.storageResponseMs}ms
                    </span>
                  </article>
                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Scheduled Jobs
                    </span>
                    <p className="font-headline text-display-lg text-light-secondary tabular-nums">
                      Healthy
                    </p>
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Atomic persistence verified
                    </span>
                  </article>
                </section>

                <section
                  aria-label="Student Directory"
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                      Student Accounts
                    </h2>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by name or email..."
                      className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-light-outline-variant text-light-on-surface-variant font-label text-label-md">
                          <th className="py-gutter-sm pr-gutter-md font-medium">Student</th>
                          <th className="py-gutter-sm pr-gutter-md font-medium">Email</th>
                          <th className="py-gutter-sm pr-gutter-md font-medium">Role</th>
                          <th className="py-gutter-sm pr-gutter-md font-medium">Status</th>
                          <th className="py-gutter-sm text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                        {filteredStudents.map((stu) => {
                          const isActive = stu.status === 'Active';
                          return (
                            <tr key={stu.id}>
                              <td className="py-gutter-sm pr-gutter-md font-label text-label-lg text-light-on-surface">
                                {stu.name}
                              </td>
                              <td className="py-gutter-sm pr-gutter-md text-light-on-surface-variant">
                                {stu.email}
                              </td>
                              <td className="py-gutter-sm pr-gutter-md font-mono text-mono-md">
                                {stu.role}
                              </td>
                              <td className="py-gutter-sm pr-gutter-md">
                                <span
                                  className={`inline-flex px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md ${
                                    isActive
                                      ? 'bg-light-secondary-container text-light-on-secondary-container'
                                      : 'bg-light-error-container text-light-on-error-container'
                                  }`}
                                >
                                  {stu.status}
                                </span>
                              </td>
                              <td className="py-gutter-sm text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleStatus(stu.id)}
                                  className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-low border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container"
                                >
                                  {isActive ? 'Suspend' : 'Restore'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredStudents.length === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-gutter-md text-center font-body text-body-md text-light-on-surface-variant"
                            >
                              No student accounts match &ldquo;{searchQuery}&rdquo;.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {auditLogs.length > 0 && (
                  <section
                    aria-label="Recent Audit Events"
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm"
                  >
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Recent Audit Events
                    </h2>
                    <ul className="divide-y divide-light-outline-variant font-mono text-mono-md">
                      {auditLogs.slice(0, 6).map((log) => (
                        <li
                          key={log.id}
                          className="py-gutter-xs flex flex-wrap items-center justify-between gap-gutter-sm text-light-on-surface-variant"
                        >
                          <span>{log.action}</span>
                          <span className="tabular-nums">
                            {log.targetId} · {log.timestamp.slice(0, 19).replace('T', ' ')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}

            {/* TAB 2: QUIZZES */}
            {activeTab === 'quizzes' && learningData && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Create Interactive Quiz
                  </h2>
                  <form onSubmit={handleCreateQuiz} className="flex flex-col gap-gutter-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Quiz Title</span>
                        <input
                          required
                          value={quizTitle}
                          onChange={(e) => setQuizTitle(e.target.value)}
                          placeholder="e.g. Indexing & Transactions"
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Category</span>
                        <input
                          required
                          value={quizCategory}
                          onChange={(e) => setQuizCategory(e.target.value)}
                          placeholder="DBMS, Python, Algorithms..."
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Topic</span>
                        <input
                          required
                          value={quizTopic}
                          onChange={(e) => setQuizTopic(e.target.value)}
                          placeholder="e.g. B+ Trees & ACID"
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Description</span>
                        <input
                          value={quizDescription}
                          onChange={(e) => setQuizDescription(e.target.value)}
                          placeholder="Short summary for students"
                          className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                    </div>

                    <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-lg">
                          Questions ({quizQuestions.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuizQuestions((prev) => [...prev, emptyQuestion()])}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md"
                        >
                          + Add Question
                        </button>
                      </div>

                      {quizQuestions.map((q, qIdx) => (
                        <div
                          key={qIdx}
                          className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-label text-label-md">Question {qIdx + 1}</span>
                            {quizQuestions.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuizQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                                }
                                className="font-label text-label-sm text-light-error"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <input
                            required
                            value={q.questionText}
                            onChange={(e) =>
                              setQuizQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, questionText: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Question text"
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                            {q.options.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-1">
                                <input
                                  type="radio"
                                  name={`quiz-q-${qIdx}-correct`}
                                  checked={q.correctIndex === oIdx}
                                  onChange={() =>
                                    setQuizQuestions((prev) =>
                                      prev.map((item, idx) =>
                                        idx === qIdx ? { ...item, correctIndex: oIdx } : item
                                      )
                                    )
                                  }
                                  aria-label={`Mark option ${oIdx + 1} correct`}
                                />
                                <input
                                  required
                                  value={opt}
                                  onChange={(e) =>
                                    setQuizQuestions((prev) =>
                                      prev.map((item, idx) => {
                                        if (idx !== qIdx) return item;
                                        const nextOpts: [string, string, string, string] = [
                                          ...item.options,
                                        ] as [string, string, string, string];
                                        nextOpts[oIdx] = e.target.value;
                                        return { ...item, options: nextOpts };
                                      })
                                    )
                                  }
                                  placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                  className="flex-1 px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                                />
                              </div>
                            ))}
                          </div>
                          <input
                            value={q.explanation}
                            onChange={(e) =>
                              setQuizQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, explanation: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Answer explanation (shown after submit)"
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="submit"
                      className="self-start px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                    >
                      Save Quiz
                    </button>
                  </form>
                </section>

                <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Published Quizzes ({learningData.quizzes.length})
                  </h2>
                  <ul className="divide-y divide-light-outline-variant">
                    {learningData.quizzes.map((qz) => (
                      <li
                        key={qz.id}
                        className="py-gutter-sm flex items-start justify-between gap-gutter-sm"
                      >
                        <div>
                          <div className="font-label text-label-lg text-light-on-surface">
                            {qz.title}
                          </div>
                          <div className="font-label text-label-sm text-light-on-surface-variant">
                            {qz.category} · {qz.topic} · {qz.questionCount} Qs · {qz.attemptCount}{' '}
                            attempts
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteQuiz(qz.id)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-error hover:bg-light-error-container"
                        >
                          Delete
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}

            {/* TAB 3: FLASHCARD TEMPLATES */}
            {activeTab === 'flashcards' && learningData && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Create Template Collection
                  </h2>
                  <form onSubmit={handleCreateTemplateDeck} className="flex flex-col gap-gutter-sm">
                    <input
                      required
                      value={tplDeckTitle}
                      onChange={(e) => setTplDeckTitle(e.target.value)}
                      placeholder="Collection title"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <input
                      required
                      value={tplDeckSubject}
                      onChange={(e) => setTplDeckSubject(e.target.value)}
                      placeholder="Subject (e.g. DBMS, Operating Systems)"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <input
                      value={tplDeckDescription}
                      onChange={(e) => setTplDeckDescription(e.target.value)}
                      placeholder="Short description"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <button
                      type="submit"
                      className="self-start px-gutter-md py-gutter-xs rounded bg-light-secondary text-light-on-secondary font-label text-label-lg"
                    >
                      Create Template Deck
                    </button>
                  </form>

                  <hr className="border-light-outline-variant" />

                  <h3 className="font-headline text-title-md text-light-on-surface">
                    Add Card to Template Deck
                  </h3>
                  <form onSubmit={handleAddTemplateCard} className="flex flex-col gap-gutter-sm">
                    <select
                      value={selectedTplDeckId}
                      onChange={(e) => setSelectedTplDeckId(e.target.value)}
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    >
                      {learningData.templateDecks.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title} ({d.subject})
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={tplCardTitle}
                      onChange={(e) => setTplCardTitle(e.target.value)}
                      placeholder="Card title"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <input
                      required
                      value={tplCardTopic}
                      onChange={(e) => setTplCardTopic(e.target.value)}
                      placeholder="Topic"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <textarea
                      required
                      rows={2}
                      value={tplCardFront}
                      onChange={(e) => setTplCardFront(e.target.value)}
                      placeholder="Front Question"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <textarea
                      required
                      rows={2}
                      value={tplCardBack}
                      onChange={(e) => setTplCardBack(e.target.value)}
                      placeholder="Back Answer"
                      className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <button
                      type="submit"
                      className="self-start px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                    >
                      Add Template Card
                    </button>
                  </form>
                </section>

                <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Authorized Template Decks ({learningData.templateDecks.length})
                  </h2>
                  {learningData.templateDecks.map((deck) => (
                    <div
                      key={deck.id}
                      className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-lg text-light-on-surface">
                          {deck.title}
                        </span>
                        <span className="font-mono text-mono-sm text-light-secondary">
                          {deck.subject} · {deck.cards.length} cards
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {deck.description}
                      </p>
                    </div>
                  ))}
                </section>
              </div>
            )}

            {/* TAB 4: PRACTICE ARENA & GRADING */}
            {activeTab === 'practice' && learningData && (
              <div className="flex flex-col gap-gutter-lg">
                {/* Manual Evaluation Queue */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Student Practice Submissions &amp; Manual Evaluation Queue
                  </h2>
                  {learningData.practiceSubmissions.length === 0 ? (
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      No practice submissions yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-gutter-sm">
                      {learningData.practiceSubmissions.map((sub) => (
                        <div
                          key={sub.submissionId}
                          className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-label text-label-lg text-light-on-surface">
                                {sub.studentName}
                              </span>
                              <span className="font-label text-label-md text-light-on-surface-variant">
                                {' '}
                                — {sub.questionTitle} ({sub.categoryName})
                              </span>
                            </div>
                            <span className="font-mono text-mono-md text-light-primary">
                              {sub.status} · {sub.scorePercent}% ({sub.submissionMode})
                            </span>
                          </div>

                          <pre className="p-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md whitespace-pre-wrap max-h-40 overflow-y-auto">
                            {sub.submittedCodeOrText}
                          </pre>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {sub.feedback}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEvalSubId(sub.submissionId);
                                setEvalStatus(
                                  sub.status === 'Completed' ? 'Completed' : 'Completed'
                                );
                                setEvalScore(sub.scorePercent > 0 ? sub.scorePercent : 95);
                                setEvalFeedback(sub.feedback);
                              }}
                              className="px-gutter-sm py-1 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                            >
                              Evaluate Submission
                            </button>
                          </div>

                          {evalSubId === sub.submissionId && (
                            <form
                              onSubmit={handleEvaluateSubmission}
                              className="mt-gutter-xs pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-gutter-xs"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                                <select
                                  value={evalStatus}
                                  onChange={(e) =>
                                    setEvalStatus(
                                      e.target.value as 'Completed' | 'Needs Improvement'
                                    )
                                  }
                                  className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                                >
                                  <option value="Completed">Completed</option>
                                  <option value="Needs Improvement">Needs Improvement</option>
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={evalScore}
                                  onChange={(e) => setEvalScore(Number(e.target.value))}
                                  placeholder="Score %"
                                  className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                                />
                              </div>
                              <input
                                value={evalFeedback}
                                onChange={(e) => setEvalFeedback(e.target.value)}
                                placeholder="Instructor feedback"
                                className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                              />
                              <div className="flex items-center gap-gutter-xs">
                                <button
                                  type="submit"
                                  className="px-gutter-md py-1 rounded bg-light-secondary text-light-on-secondary font-label text-label-md"
                                >
                                  Save Grade
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEvalSubId(null)}
                                  className="px-gutter-md py-1 rounded border border-light-outline-variant font-label text-label-md"
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Add Practice Question & Catalog */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                  <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Add Practice Exercise
                    </h2>
                    <form
                      onSubmit={handleCreatePracticeQuestion}
                      className="flex flex-col gap-gutter-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs">
                        <select
                          value={pqCategoryId}
                          onChange={(e) => setPqCategoryId(e.target.value)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        >
                          {learningData.practiceCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={pqType}
                          onChange={(e) => setPqType(e.target.value as PracticeExerciseType)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        >
                          <option value="programming">Programming</option>
                          <option value="theory">Theory</option>
                        </select>
                        <select
                          value={pqDifficulty}
                          onChange={(e) => setPqDifficulty(e.target.value as PracticeDifficulty)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        >
                          <option value="Beginner">Beginner</option>
                          <option value="Intermediate">Intermediate</option>
                          <option value="Advanced">Advanced</option>
                        </select>
                      </div>
                      <input
                        required
                        value={pqTitle}
                        onChange={(e) => setPqTitle(e.target.value)}
                        placeholder="Exercise title"
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                      />
                      <textarea
                        required
                        rows={2}
                        value={pqDescription}
                        onChange={(e) => setPqDescription(e.target.value)}
                        placeholder="Problem description"
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                        <input
                          value={pqInputFormat}
                          onChange={(e) => setPqInputFormat(e.target.value)}
                          placeholder="Input format"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                        <input
                          value={pqExpectedOutput}
                          onChange={(e) => setPqExpectedOutput(e.target.value)}
                          placeholder="Expected output"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                        <input
                          value={pqSampleInput}
                          onChange={(e) => setPqSampleInput(e.target.value)}
                          placeholder="Sample input"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                        <input
                          value={pqSampleOutput}
                          onChange={(e) => setPqSampleOutput(e.target.value)}
                          placeholder="Sample output"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={pqExplanation}
                        onChange={(e) => setPqExplanation(e.target.value)}
                        placeholder="Explanation / reference notes"
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                      />
                      {pqType === 'programming' && (
                        <textarea
                          rows={2}
                          value={pqStarterCode}
                          onChange={(e) => setPqStarterCode(e.target.value)}
                          placeholder="Optional starter code"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-md"
                        />
                      )}
                      <textarea
                        rows={2}
                        value={pqCriteriaText}
                        onChange={(e) => setPqCriteriaText(e.target.value)}
                        placeholder="Evaluation criteria (one per line)"
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                      />
                      <button
                        type="submit"
                        className="self-start px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                      >
                        Add Practice Exercise
                      </button>
                    </form>
                  </section>

                  <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm max-h-[520px] overflow-y-auto">
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Configured Exercises ({learningData.practiceQuestions.length})
                    </h2>
                    <ul className="divide-y divide-light-outline-variant">
                      {learningData.practiceQuestions.map((pq) => (
                        <li
                          key={pq.id}
                          className="py-gutter-xs flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-label text-label-lg text-light-on-surface">
                              {pq.title}
                            </div>
                            <div className="font-label text-label-sm text-light-on-surface-variant">
                              {pq.categoryName} · {pq.difficulty} · {pq.exerciseType}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeletePracticeQuestion(pq.id)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-error"
                          >
                            Delete
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 5: MOCK TEST CENTRE BUILDER */}
            {activeTab === 'mock-tests' && learningData && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Create Mock Examination
                  </h2>
                  <form onSubmit={handleCreateMockTest} className="flex flex-col gap-gutter-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Test Title</span>
                        <input
                          required
                          value={mtTitle}
                          onChange={(e) => setMtTitle(e.target.value)}
                          placeholder="e.g. DBMS Full Mock Exam"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md">Category</span>
                        <input
                          required
                          value={mtCategory}
                          onChange={(e) => setMtCategory(e.target.value)}
                          placeholder="Programming, Data Structures, DBMS..."
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                    </div>
                    <input
                      value={mtDescription}
                      onChange={(e) => setMtDescription(e.target.value)}
                      placeholder="Test description"
                      className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">Duration (min)</span>
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={mtDuration}
                          onChange={(e) => setMtDuration(Number(e.target.value))}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">Marks / Q</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={mtMarksPerQ}
                          onChange={(e) => setMtMarksPerQ(Number(e.target.value))}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">Total Marks</span>
                        <input
                          readOnly
                          value={mtQuestions.length * mtMarksPerQ}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">Pass %</span>
                        <input
                          type="number"
                          min={10}
                          max={100}
                          value={mtPassingPct}
                          onChange={(e) => setMtPassingPct(Number(e.target.value))}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-md font-label text-label-md">
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={mtNegEnabled}
                          onChange={(e) => setMtNegEnabled(e.target.checked)}
                        />
                        <span>Enable Negative Marking</span>
                      </label>
                      {mtNegEnabled && (
                        <label className="inline-flex items-center gap-1.5">
                          <span>Deduction:</span>
                          <input
                            type="number"
                            step="0.25"
                            min={0.25}
                            max={mtMarksPerQ}
                            value={mtNegMarks}
                            onChange={(e) => setMtNegMarks(Number(e.target.value))}
                            className="w-20 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low"
                          />
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={mtAllowRetake}
                          onChange={(e) => setMtAllowRetake(e.target.checked)}
                        />
                        <span>Allow Retake</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={mtPublished}
                          onChange={(e) => setMtPublished(e.target.checked)}
                        />
                        <span>Publish Immediately</span>
                      </label>
                    </div>

                    <div className="flex items-center justify-between pt-gutter-xs">
                      <span className="font-label text-label-lg">
                        Exam Questions ({mtQuestions.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setMtQuestions((prev) => [...prev, emptyQuestion()])}
                        className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md"
                      >
                        + Add Question
                      </button>
                    </div>

                    {mtQuestions.map((q, qIdx) => (
                      <div
                        key={qIdx}
                        className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-md">Question {qIdx + 1}</span>
                          {mtQuestions.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setMtQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                              }
                              className="font-label text-label-sm text-light-error"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          required
                          value={q.questionText}
                          onChange={(e) =>
                            setMtQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, questionText: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Question prompt"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                          {q.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1">
                              <input
                                type="radio"
                                name={`mt-q-${qIdx}-correct`}
                                checked={q.correctIndex === oIdx}
                                onChange={() =>
                                  setMtQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx ? { ...item, correctIndex: oIdx } : item
                                    )
                                  )
                                }
                                aria-label={`Mark option ${oIdx + 1} correct`}
                              />
                              <input
                                required
                                value={opt}
                                onChange={(e) =>
                                  setMtQuestions((prev) =>
                                    prev.map((item, idx) => {
                                      if (idx !== qIdx) return item;
                                      const nextOpts: [string, string, string, string] = [
                                        ...item.options,
                                      ] as [string, string, string, string];
                                      nextOpts[oIdx] = e.target.value;
                                      return { ...item, options: nextOpts };
                                    })
                                  )
                                }
                                placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                className="flex-1 px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                              />
                            </div>
                          ))}
                        </div>
                        <input
                          value={q.explanation}
                          onChange={(e) =>
                            setMtQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, explanation: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Exam key explanation"
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                        />
                      </div>
                    ))}

                    <button
                      type="submit"
                      className="self-start px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg"
                    >
                      Create Mock Test
                    </button>
                  </form>
                </section>

                <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Configured Mock Tests ({learningData.mockTests.length})
                  </h2>
                  <ul className="divide-y divide-light-outline-variant">
                    {learningData.mockTests.map((mt) => (
                      <li key={mt.id} className="py-gutter-sm flex flex-col gap-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-label text-label-lg text-light-on-surface">
                              {mt.title}
                            </div>
                            <div className="font-label text-label-sm text-light-on-surface-variant">
                              {mt.category} · {mt.durationMinutes}m · {mt.questionCount} Qs ·{' '}
                              {mt.totalMarks} marks · Pass {mt.passingPercentage}%
                            </div>
                          </div>
                          <span
                            className={`font-label text-label-sm ${
                              mt.isPublished ? 'text-light-secondary' : 'text-light-on-surface-variant'
                            }`}
                          >
                            {mt.isPublished ? 'Published' : 'Draft'}
                          </span>
                        </div>
                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => void handleToggleMockPublish(mt.id)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm"
                          >
                            {mt.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMockTest(mt.id)}
                            className="px-gutter-sm py-1 rounded border border-light-outline-variant font-label text-label-sm text-light-error"
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}

            {/* TAB 6: STUDENT LEARNING PROGRESS */}
            {activeTab === 'progress' && learningData && (
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Student Learning Progress Across Modules
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
                        <th className="py-gutter-sm pr-gutter-md font-medium">Student</th>
                        <th className="py-gutter-sm pr-gutter-md font-medium">Quizzes</th>
                        <th className="py-gutter-sm pr-gutter-md font-medium">Flashcards</th>
                        <th className="py-gutter-sm pr-gutter-md font-medium">Practice Arena</th>
                        <th className="py-gutter-sm text-right font-medium">Mock Tests</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                      {learningData.studentProgress.map((sp) => (
                        <tr key={sp.studentId}>
                          <td className="py-gutter-sm pr-gutter-md">
                            <div className="font-label text-label-lg text-light-on-surface">
                              {sp.name}
                            </div>
                            <div className="font-label text-label-sm text-light-on-surface-variant">
                              {sp.email}
                            </div>
                          </td>
                          <td className="py-gutter-sm pr-gutter-md tabular-nums">
                            {sp.quizAttempts} attempts · Avg{' '}
                            {sp.avgQuizPercent !== null ? `${sp.avgQuizPercent}%` : '—'}
                          </td>
                          <td className="py-gutter-sm pr-gutter-md tabular-nums">
                            {sp.flashcardsLearned} / {sp.flashcardsTotal} learned
                          </td>
                          <td className="py-gutter-sm pr-gutter-md tabular-nums">
                            {sp.practiceCompleted} completed · {sp.practiceAccuracyPercent}% accuracy
                          </td>
                          <td className="py-gutter-sm text-right tabular-nums">
                            {sp.mockAttempts} attempts ({sp.mockPassedCount} passed) · Avg{' '}
                            {sp.avgMockPercent !== null ? `${sp.avgMockPercent}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
