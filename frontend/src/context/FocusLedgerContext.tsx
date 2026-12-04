import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiDownloadBlob, apiFetch, setMemorySessionToken } from '../lib/api';
import {
  AdminStudentAccount,
  BlockStatus,
  Difficulty,
  FocusPreferences,
  LearningZoneSummaryDto,
  LedgerEntry,
  NotificationItem,
  PlannerRules,
  RouteKey,
  StudyBlock,
  StudyGoal,
  SubjectItem,
  UserSession,
} from '../types';

interface WorkspacePayload {
  user: UserSession | null;
  subjects: SubjectItem[];
  ledger: LedgerEntry[];
  plannerRules: PlannerRules;
  plannerBlocks: StudyBlock[];
  goals: StudyGoal[];
  preferences: FocusPreferences;
  baselines: {
    todayStudyBaseMinutes: number;
    weeklyStudyBaseMinutes: number;
    weeklyDistractionBaseMinutes: number;
    weeklyInterruptionsBaseCount: number;
  };
  notifications: NotificationItem[];
  unreadNotifications: boolean;
}

const DEFAULT_USER: UserSession = {
  name: 'Student',
  initials: 'ST',
  program: 'Computer Science',
  email: '',
  role: 'student',
  keepActive: true,
};

const EMPTY_PREFERENCES: FocusPreferences = {
  defaultFocusMinutes: 50,
  breakMinutes: 10,
  distractionReminderEnabled: true,
  distractionThresholdMinutes: 15,
};

const ALL_ROUTES: RouteKey[] = [
  'login',
  'dashboard',
  'timer',
  'planner',
  'subjects',
  'analytics',
  'goals',
  'quizzes',
  'flashcards',
  'practice',
  'mock-tests',
  'admin',
];

export function formatMinutesAsHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatSecondsHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

interface FocusLedgerContextValue {
  loading: boolean;
  authenticated: boolean;
  route: RouteKey;
  navigate: (next: RouteKey) => void;
  user: UserSession;
  signIn: (email: string, password: string, keepActive?: boolean) => Promise<void>;
  registerAccount: (
    fullName: string,
    email: string,
    password: string,
    keepActive?: boolean
  ) => Promise<void>;
  startDemoStudent: () => Promise<void>;
  signOut: () => Promise<void>;
  subjects: SubjectItem[];
  addSubject: (name: string, examDate: string) => Promise<void>;
  addTopic: (subjectId: string, title: string, difficulty?: Difficulty) => Promise<void>;
  toggleTopicComplete: (subjectId: string, topicId: string) => Promise<void>;
  ledger: LedgerEntry[];
  todayStudyMinutes: number;
  todayDistractionMinutes: number;
  todayInterruptionsCount: number;
  todayFocusRatio: number;
  weeklyStudyMinutes: number;
  weeklyDistractionMinutes: number;
  weeklyInterruptionsCount: number;
  timerSeconds: number;
  timerRunning: boolean;
  timerMode: 'study' | 'focus-50-10';
  activeSubjectId: string;
  activeTopicId: string;
  setTimerRunning: (running: boolean) => void;
  toggleTimerRunning: () => void;
  setTimerMode: (mode: 'study' | 'focus-50-10') => void;
  setActiveSubjectId: (id: string) => void;
  setActiveTopicId: (id: string) => void;
  saveStudySession: () => Promise<{
    durationMinutes: number;
    subjectName: string;
    topicTitle: string;
  }>;
  logDistraction: (category: string, durationMinutes: number, note: string) => Promise<void>;
  plannerRules: PlannerRules;
  updatePlannerRules: (patch: Partial<PlannerRules>) => Promise<void>;
  plannerBlocks: StudyBlock[];
  generateSmartPlan: () => Promise<void>;
  completePlannerBlock: (blockId: string) => Promise<void>;
  missPlannerBlock: (blockId: string) => Promise<void>;
  reschedulePlannerBlock: (blockId: string) => Promise<void>;
  goals: StudyGoal[];
  addGoal: (title: string) => Promise<void>;
  preferences: FocusPreferences;
  savePreferences: (prefs: FocusPreferences) => Promise<void>;
  exportPdfReport: (range: 'daily' | 'weekly' | 'monthly') => Promise<string>;
  unreadNotifications: boolean;
  notifications: NotificationItem[];
  markNotificationsRead: () => Promise<void>;
  learningSummary: LearningZoneSummaryDto | null;
  refreshLearningSummary: () => Promise<void>;
  adminStudents: AdminStudentAccount[];
  setAdminStudents: React.Dispatch<React.SetStateAction<AdminStudentAccount[]>>;
}

const FocusLedgerContext = createContext<FocusLedgerContextValue | null>(null);

function parseInitialRoute(): RouteKey {
  const hashRoute = window.location.hash.replace('#/', '') as RouteKey;
  return ALL_ROUTES.includes(hashRoute) ? hashRoute : 'login';
}

export function FocusLedgerProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [route, setRoute] = useState<RouteKey>(parseInitialRoute);
  const [user, setUser] = useState<UserSession>(DEFAULT_USER);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [plannerRules, setPlannerRules] = useState<PlannerRules>({
    priorityRule: 'exam-difficulty',
    cadence: '50-10',
    availability: '08:30-17:30',
  });
  const [plannerBlocks, setPlannerBlocks] = useState<StudyBlock[]>([]);
  const [goals, setGoals] = useState<StudyGoal[]>([]);
  const [preferences, setPreferences] = useState<FocusPreferences>(EMPTY_PREFERENCES);
  const [baselines, setBaselines] = useState({
    todayStudyBaseMinutes: 0,
    weeklyStudyBaseMinutes: 0,
    weeklyDistractionBaseMinutes: 0,
    weeklyInterruptionsBaseCount: 0,
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(false);
  const [learningSummary, setLearningSummary] = useState<LearningZoneSummaryDto | null>(null);
  const [adminStudents, setAdminStudents] = useState<AdminStudentAccount[]>([]);

  // Live timer state
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerMode, setTimerMode] = useState<'study' | 'focus-50-10'>('study');
  const [activeSubjectId, setActiveSubjectIdState] = useState('');
  const [activeTopicId, setActiveTopicId] = useState('');

  const refreshLearningSummary = useCallback(async () => {
    try {
      const summary = await apiFetch<LearningZoneSummaryDto>('/api/learning/summary');
      setLearningSummary(summary);
    } catch {
      // ignore if not student session
    }
  }, []);

  const applyWorkspace = useCallback((payload: WorkspacePayload) => {
    if (payload.user) setUser(payload.user);
    setAuthenticated(true);
    setSubjects(payload.subjects);
    setLedger(payload.ledger);
    setPlannerRules(payload.plannerRules);
    setPlannerBlocks(payload.plannerBlocks);
    setGoals(payload.goals);
    setPreferences(payload.preferences);
    setBaselines(payload.baselines);
    setNotifications(payload.notifications);
    setUnreadNotifications(payload.unreadNotifications);

    if (payload.subjects.length > 0) {
      setActiveSubjectIdState((prev) => {
        const stillExists = payload.subjects.some((s) => s.id === prev);
        const targetSubj = stillExists
          ? payload.subjects.find((s) => s.id === prev)!
          : payload.subjects[0];
        setActiveTopicId((prevTopic) => {
          const hasTopic = targetSubj.topics.some((t) => t.id === prevTopic);
          return hasTopic ? prevTopic : targetSubj.topics[0]?.id ?? '';
        });
        return targetSubj.id;
      });
    } else {
      setActiveSubjectIdState('');
      setActiveTopicId('');
    }
  }, []);

  // Bootstrap session on startup: student login gate first when unauthenticated
  useEffect(() => {
    let mounted = true;
    async function init() {
      const initialRoute = parseInitialRoute();
      try {
        const me = await apiFetch<{
          authenticated: boolean;
          user: UserSession | null;
        }>('/api/auth/me');

        if (!mounted) return;

        if (me.authenticated && me.user?.role === 'student') {
          const [ws, summary] = await Promise.all([
            apiFetch<WorkspacePayload>('/api/workspace'),
            apiFetch<LearningZoneSummaryDto>('/api/learning/summary').catch(() => null),
          ]);
          if (!mounted) return;
          applyWorkspace(ws);
          if (summary) setLearningSummary(summary);
          if (initialRoute === 'login') {
            setRoute('dashboard');
            window.location.hash = '#/dashboard';
          }
        } else if (me.authenticated && me.user?.role === 'admin') {
          setUser(me.user);
          setAuthenticated(true);
          if (initialRoute !== 'admin' && initialRoute !== 'login') {
            setRoute('admin');
            window.location.hash = '#/admin';
          }
        } else {
          // Enforce student login at the start of the website
          setAuthenticated(false);
          if (initialRoute !== 'admin') {
            setRoute('login');
            window.location.hash = '#/login';
          }
        }
      } catch {
        if (mounted && initialRoute !== 'admin') {
          setAuthenticated(false);
          setRoute('login');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [applyWorkspace]);

  // Hash route listener
  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash.replace('#/', '') as RouteKey;
      if (ALL_ROUTES.includes(next)) {
        setRoute(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Synchronized 1s timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setTimerSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  const navigate = (next: RouteKey) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
  };

  const signIn = async (email: string, password: string, keepActive = true) => {
    const res = await apiFetch<{
      sessionToken: string;
      workspace: WorkspacePayload;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, keepActive }),
    });
    setMemorySessionToken(res.sessionToken);
    applyWorkspace(res.workspace);
    setTimerSeconds(0);
    setTimerRunning(false);
    await refreshLearningSummary();
    navigate('dashboard');
  };

  const registerAccount = async (
    fullName: string,
    email: string,
    password: string,
    keepActive = true
  ) => {
    const res = await apiFetch<{
      sessionToken: string;
      workspace: WorkspacePayload;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password, keepActive }),
    });
    setMemorySessionToken(res.sessionToken);
    applyWorkspace(res.workspace);
    setTimerSeconds(0);
    setTimerRunning(false);
    await refreshLearningSummary();
    navigate('dashboard');
  };

  const startDemoStudent = async () => {
    const res = await apiFetch<{
      sessionToken: string;
      workspace: WorkspacePayload;
    }>('/api/auth/demo', { method: 'POST' });
    setMemorySessionToken(res.sessionToken);
    applyWorkspace(res.workspace);
    setTimerSeconds(42 * 60 + 18);
    setTimerRunning(true);
    await refreshLearningSummary();
    navigate('dashboard');
  };

  const signOut = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // continue local cleanup
    }
    setMemorySessionToken(null);
    setAuthenticated(false);
    setUser(DEFAULT_USER);
    setLearningSummary(null);
    setTimerRunning(false);
    navigate('login');
  };

  const addSubject = async (name: string, examDate: string) => {
    const res = await apiFetch<{ subject: SubjectItem }>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify({ name, examDate }),
    });
    setSubjects((prev) => [...prev, res.subject]);
  };

  const addTopic = async (subjectId: string, title: string, difficulty: Difficulty = 'Medium') => {
    const res = await apiFetch<{
      topic: { id: string; title: string; difficulty: Difficulty; completed: boolean };
    }>(`/api/subjects/${encodeURIComponent(subjectId)}/topics`, {
      method: 'POST',
      body: JSON.stringify({ title, difficulty }),
    });
    setSubjects((prev) =>
      prev.map((subj) =>
        subj.id === subjectId ? { ...subj, topics: [...subj.topics, res.topic] } : subj
      )
    );
  };

  const toggleTopicComplete = async (subjectId: string, topicId: string) => {
    const subj = subjects.find((s) => s.id === subjectId);
    const topic = subj?.topics.find((t) => t.id === topicId);
    const nextCompleted = !(topic?.completed ?? false);
    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              topics: s.topics.map((t) =>
                t.id === topicId ? { ...t, completed: nextCompleted } : t
              ),
            }
          : s
      )
    );
    await apiFetch(`/api/topics/${encodeURIComponent(topicId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed: nextCompleted }),
    });
  };

  const setActiveSubjectId = (id: string) => {
    setActiveSubjectIdState(id);
    const subj = subjects.find((s) => s.id === id);
    setActiveTopicId(subj?.topics[0]?.id ?? '');
  };

  const saveStudySession = async () => {
    const subj = subjects.find((s) => s.id === activeSubjectId) ?? subjects[0];
    const topic = subj?.topics.find((t) => t.id === activeTopicId) ?? subj?.topics[0];
    const secs = Math.max(60, timerSeconds);
    const res = await apiFetch<{
      session: { durationMinutes: number; subjectName: string; topicTitle: string };
      workspace: WorkspacePayload;
    }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({
        subjectId: subj?.id ?? '',
        topicTitle: topic?.title ?? 'Focused study block',
        activeSeconds: secs,
      }),
    });
    setTimerRunning(false);
    setTimerSeconds(0);
    applyWorkspace(res.workspace);
    return res.session;
  };

  const logDistraction = async (category: string, durationMinutes: number, note: string) => {
    const res = await apiFetch<{ workspace: WorkspacePayload }>('/api/distractions', {
      method: 'POST',
      body: JSON.stringify({ category, durationMinutes, note }),
    });
    applyWorkspace(res.workspace);
  };

  const updatePlannerRules = async (patch: Partial<PlannerRules>) => {
    setPlannerRules((prev) => ({ ...prev, ...patch }));
    const res = await apiFetch<{ workspace: WorkspacePayload }>('/api/planner/rules', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    applyWorkspace(res.workspace);
  };

  const generateSmartPlan = async () => {
    const res = await apiFetch<{ workspace: WorkspacePayload }>('/api/planner/generate', {
      method: 'POST',
    });
    applyWorkspace(res.workspace);
  };

  const updateTaskStatus = async (blockId: string, status: BlockStatus, timeRange?: string) => {
    const res = await apiFetch<{ workspace: WorkspacePayload }>(
      `/api/planner/tasks/${encodeURIComponent(blockId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, timeRange }),
      }
    );
    applyWorkspace(res.workspace);
  };

  const completePlannerBlock = async (blockId: string) => {
    await updateTaskStatus(blockId, 'completed');
  };

  const missPlannerBlock = async (blockId: string) => {
    await updateTaskStatus(blockId, 'missed');
  };

  const reschedulePlannerBlock = async (blockId: string) => {
    const block = plannerBlocks.find((b) => b.id === blockId);
    const nextRange =
      block?.timeRange === '10:00 – 10:50' ? '13:00 – 13:50' : '10:00 – 10:50';
    await updateTaskStatus(blockId, 'scheduled', nextRange);
  };

  const addGoal = async (title: string) => {
    const res = await apiFetch<{ workspace: WorkspacePayload }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
    applyWorkspace(res.workspace);
  };

  const savePreferences = async (prefs: FocusPreferences) => {
    const res = await apiFetch<{ workspace: WorkspacePayload }>('/api/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs),
    });
    applyWorkspace(res.workspace);
  };

  const exportPdfReport = async (range: 'daily' | 'weekly' | 'monthly') => {
    const res = await apiFetch<{
      reportId: string;
      filename: string;
      downloadUrl: string;
    }>('/api/reports/export', {
      method: 'POST',
      body: JSON.stringify({ range }),
    });
    await apiDownloadBlob(res.downloadUrl, res.filename);
    return res.filename;
  };

  const markNotificationsRead = async () => {
    setUnreadNotifications(false);
    const res = await apiFetch<{ workspace: WorkspacePayload }>(
      '/api/notifications/mark-read',
      { method: 'POST' }
    );
    applyWorkspace(res.workspace);
  };

  const derived = useMemo(() => {
    const ledgerStudy = ledger
      .filter((e) => e.type === 'study')
      .reduce((acc, e) => acc + e.durationMinutes, 0);
    const ledgerDist = ledger
      .filter((e) => e.type === 'distraction')
      .reduce((acc, e) => acc + e.durationMinutes, 0);
    const ledgerDistCount = ledger.filter((e) => e.type === 'distraction').length;

    const todayStudyMinutes = baselines.todayStudyBaseMinutes + ledgerStudy;
    const todayDistractionMinutes = ledgerDist;
    const totalToday = todayStudyMinutes + todayDistractionMinutes;
    const todayFocusRatio =
      totalToday > 0 ? Math.round((todayStudyMinutes / totalToday) * 100) : 100;

    const weeklyStudyMinutes = baselines.weeklyStudyBaseMinutes + todayStudyMinutes;
    const weeklyDistractionMinutes =
      baselines.weeklyDistractionBaseMinutes + todayDistractionMinutes;
    const weeklyInterruptionsCount =
      baselines.weeklyInterruptionsBaseCount + ledgerDistCount;

    return {
      todayStudyMinutes,
      todayDistractionMinutes,
      todayInterruptionsCount: ledgerDistCount,
      todayFocusRatio,
      weeklyStudyMinutes,
      weeklyDistractionMinutes,
      weeklyInterruptionsCount,
    };
  }, [ledger, baselines]);

  return (
    <FocusLedgerContext.Provider
      value={{
        loading,
        authenticated,
        route,
        navigate,
        user,
        signIn,
        registerAccount,
        startDemoStudent,
        signOut,
        subjects,
        addSubject,
        addTopic,
        toggleTopicComplete,
        ledger,
        todayStudyMinutes: derived.todayStudyMinutes,
        todayDistractionMinutes: derived.todayDistractionMinutes,
        todayInterruptionsCount: derived.todayInterruptionsCount,
        todayFocusRatio: derived.todayFocusRatio,
        weeklyStudyMinutes: derived.weeklyStudyMinutes,
        weeklyDistractionMinutes: derived.weeklyDistractionMinutes,
        weeklyInterruptionsCount: derived.weeklyInterruptionsCount,
        timerSeconds,
        timerRunning,
        timerMode,
        activeSubjectId,
        activeTopicId,
        setTimerRunning,
        toggleTimerRunning: () => setTimerRunning((r) => !r),
        setTimerMode,
        setActiveSubjectId,
        setActiveTopicId,
        saveStudySession,
        logDistraction,
        plannerRules,
        updatePlannerRules,
        plannerBlocks,
        generateSmartPlan,
        completePlannerBlock,
        missPlannerBlock,
        reschedulePlannerBlock,
        goals,
        addGoal,
        preferences,
        savePreferences,
        exportPdfReport,
        unreadNotifications,
        notifications,
        markNotificationsRead,
        learningSummary,
        refreshLearningSummary,
        adminStudents,
        setAdminStudents,
      }}
    >
      {children}
    </FocusLedgerContext.Provider>
  );
}

export function useFocusLedger() {
  const ctx = useContext(FocusLedgerContext);
  if (!ctx) throw new Error('useFocusLedger must be used inside FocusLedgerProvider');
  return ctx;
}
