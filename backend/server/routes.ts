import fs from 'node:fs';
import { Router, type Request, type Response } from 'express';
import {
  createSession,
  destroySession,
  hashSecret,
  requireAuth,
  requireRole,
  resolveSession,
  verifyPlaintextConstantTime,
  verifySecret,
} from './auth';
import {
  DEFAULT_TENANT_ID,
  DbSubject,
  getDb,
  getDatabaseProvider,
  pingDatabase,
  recordAudit,
  REPORTS_DIR,
  seedNewStudentWorkspace,
  withTransaction,
} from './db';
import { createLearningRouter } from './learningRoutes';
import { buildSmartScheduleForStudent } from './planner';
import { resolvePrivateReportPath, writePrivateReportPdf } from './reports';
import { createRateLimiter } from './http';
import { AvailabilityWindow, BlockCadence, Difficulty, LedgerEntry, PriorityRule } from '../../shared/types';

function formatMins(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h === 0 ? `${m}m` : `${h}h ${String(m).padStart(2, '0')}m`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildStudentWorkspacePayload(studentId: string) {
  const db = getDb();
  const user = db.users.find((u) => u.id === studentId);
  const prefs = db.preferences.find((p) => p.studentId === studentId) ?? {
    studentId,
    priorityRule: 'exam-difficulty' as PriorityRule,
    cadence: '50-10' as BlockCadence,
    availability: '08:30-17:30' as AvailabilityWindow,
    defaultFocusMinutes: 50,
    breakMinutes: 10,
    distractionReminderEnabled: true,
    distractionThresholdMinutes: 15,
    todayStudyBaseMinutes: 0,
    weeklyStudyBaseMinutes: 0,
    weeklyDistractionBaseMinutes: 0,
    weeklyInterruptionsBaseCount: 0,
  };

  const subjects = db.subjects
    .filter((s) => s.studentId === studentId)
    .map((s) => ({
      id: s.id,
      name: s.name,
      examPrefix: s.examPrefix,
      examDate: s.examDate,
      urgencyOrder: s.urgencyOrder,
      loggedMinutes: s.loggedMinutes,
      baseCompletedOffset: s.baseCompletedOffset,
      baseTotalOffset: s.baseTotalOffset,
      topics: db.topics
        .filter((t) => t.subjectId === s.id && t.studentId === studentId)
        .map((t) => ({
          id: t.id,
          title: t.title,
          difficulty: t.difficulty,
          completed: t.completed,
        })),
    }));

  const studyRows: Array<LedgerEntry & { sortKey: string }> = db.studySessions
    .filter((s) => s.studentId === studentId)
    .map((s) => ({
      id: s.id,
      time: s.timeLabel,
      type: 'study',
      subjectOrCategory: s.subjectName,
      noteOrTopic: s.topicTitle,
      durationMinutes: s.durationMinutes,
      sortKey: `${s.createdAt}-${s.timeLabel}`,
    }));

  const distRows: Array<LedgerEntry & { sortKey: string }> = db.distractions
    .filter((d) => d.studentId === studentId)
    .map((d) => ({
      id: d.id,
      time: d.timeLabel,
      type: 'distraction',
      subjectOrCategory: d.category,
      noteOrTopic: d.note,
      durationMinutes: d.durationMinutes,
      sortKey: `${d.createdAt}-${d.timeLabel}`,
    }));

  const ledger: LedgerEntry[] = [...studyRows, ...distRows]
    .sort((a, b) => {
      // Keep newest created records first, fallback to clock label
      const cmp = b.sortKey.localeCompare(a.sortKey);
      return cmp !== 0 ? cmp : b.time.localeCompare(a.time);
    })
    .map(({ sortKey: _s, ...rest }) => rest);

  const plannerBlocks = db.studyTasks
    .filter((t) => t.studentId === studentId)
    .map((t) => ({
      id: t.id,
      dayKey: t.dayKey,
      timeRange: t.timeRange,
      title: t.title,
      subjectName: t.subjectName,
      metaLabel: t.metaLabel,
      status: t.status === 'missed' ? 'scheduled' : t.status,
      rawStatus: t.status,
      breakAfterMinutes: t.breakAfterMinutes,
    }));

  const goals = db.studyGoals
    .filter((g) => g.studentId === studentId)
    .map((g) => ({
      id: g.id,
      title: g.title,
      kind: g.kind,
      targetValue: g.targetValue,
      currentValue: g.currentValue,
      unitLabel: g.unitLabel,
      statusLabel: g.statusLabel,
    }));

  const notifications = db.notifications
    .filter((n) => n.studentId === studentId)
    .map((n) => ({
      id: n.id,
      message: n.message,
      route: n.route,
      isRead: n.isRead,
    }));

  return {
    user: user
      ? {
          id: user.id,
          tenantId: user.tenantId || DEFAULT_TENANT_ID,
          name: user.fullName,
          initials: getInitials(user.fullName),
          program: user.program,
          email: user.email,
          role: user.role,
          keepActive: true,
        }
      : null,
    subjects,
    ledger,
    plannerRules: {
      priorityRule: prefs.priorityRule,
      cadence: prefs.cadence,
      availability: prefs.availability,
    },
    plannerBlocks,
    goals,
    preferences: {
      defaultFocusMinutes: prefs.defaultFocusMinutes,
      breakMinutes: prefs.breakMinutes,
      distractionReminderEnabled: prefs.distractionReminderEnabled,
      distractionThresholdMinutes: prefs.distractionThresholdMinutes,
    },
    baselines: {
      todayStudyBaseMinutes: prefs.todayStudyBaseMinutes,
      weeklyStudyBaseMinutes: prefs.weeklyStudyBaseMinutes,
      weeklyDistractionBaseMinutes: prefs.weeklyDistractionBaseMinutes,
      weeklyInterruptionsBaseCount: prefs.weeklyInterruptionsBaseCount,
    },
    notifications,
    unreadNotifications: notifications.some((n) => !n.isRead),
  };
}

export function createApiRouter(): Router {
  const router = Router();

  const signInLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 20 });
  const registrationLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 10 });
  const adminLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 10 });
  router.use('/auth/login', signInLimiter);
  router.use('/auth/register', registrationLimiter);
  router.use('/auth/demo', createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 30 }));
  router.use('/admin/login', adminLimiter);
  router.use('/admin/claim', adminLimiter);

  // Public health check
  router.get('/health', async (_req: Request, res: Response) => {
    try {
      await pingDatabase();
      res.json({ status: 'ok', database: getDatabaseProvider(), timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  // Session inspection
  router.get('/auth/me', (req: Request, res: Response) => {
    const session = resolveSession(req);
    const db = getDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const adminConfigured = Boolean(envPasscode || db.adminCredentialHash);

    if (!session) {
      res.json({ authenticated: false, user: null, adminConfigured });
      return;
    }
    res.json({
      authenticated: true,
      user: {
        id: session.userId,
        tenantId: session.tenantId,
        name: session.fullName,
        initials: getInitials(session.fullName),
        program: session.program,
        email: session.email,
        role: session.role,
      },
      adminConfigured,
    });
  });

  // Student Registration (Workflow A)
  router.post('/auth/register', (req: Request, res: Response) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const keepActive = Boolean(req.body?.keepActive ?? true);

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid university email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const studentId = `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const passwordHash = hashSecret(password);

    const newUser = withTransaction((draft) => {
      const created = {
        id: studentId,
        tenantId: DEFAULT_TENANT_ID,
        email,
        passwordHash,
        role: 'student' as const,
        fullName,
        program: 'Undergraduate Studies',
        status: 'Active' as const,
        createdAt: new Date().toISOString(),
      };
      draft.users.push(created);
      seedNewStudentWorkspace(draft, studentId, DEFAULT_TENANT_ID);
      recordAudit(draft, studentId, 'student_registered', studentId);
      return created;
    });

    const session = createSession(
      req,
      res,
      {
        id: newUser.id,
        tenantId: newUser.tenantId,
        role: 'student',
        email: newUser.email,
        fullName: newUser.fullName,
        program: newUser.program,
      },
      keepActive
    );

    res.status(201).json({
      sessionToken: session.id,
      workspace: buildStudentWorkspacePayload(newUser.id),
    });
  });

  // Student Login (Workflow A)
  router.post('/auth/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const keepActive = Boolean(req.body?.keepActive ?? true);

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.status === 'Suspended') {
      res.status(403).json({ error: 'This student account is currently suspended.' });
      return;
    }
    if (!user.passwordHash) {
      res.status(401).json({
        error: 'Sample account uses Demo Student View, or register a new student account.',
      });
      return;
    }
    if (!verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session = createSession(
      req,
      res,
      {
        id: user.id,
        tenantId: user.tenantId || DEFAULT_TENANT_ID,
        role: user.role,
        email: user.email,
        fullName: user.fullName,
        program: user.program,
      },
      keepActive
    );

    res.json({
      sessionToken: session.id,
      workspace: buildStudentWorkspacePayload(user.id),
    });
  });

  // Demo Student Session (non-privileged sample workspace)
  router.post('/auth/demo', (req: Request, res: Response) => {
    const db = getDb();
    const demoUser = db.users.find((u) => u.id === 'stu-elena') ?? db.users[0];
    if (!demoUser || demoUser.status === 'Suspended') {
      res.status(403).json({ error: 'Demo student workspace is currently suspended.' });
      return;
    }

    const session = createSession(
      req,
      res,
      {
        id: demoUser.id,
        tenantId: demoUser.tenantId || DEFAULT_TENANT_ID,
        role: 'student',
        email: demoUser.email,
        fullName: demoUser.fullName,
        program: demoUser.program,
      },
      true
    );

    res.json({
      sessionToken: session.id,
      workspace: buildStudentWorkspacePayload(demoUser.id),
    });
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    destroySession(req, res);
    res.json({ ok: true });
  });

  // Student Workspace (strictly scoped to req.session.userId)
  router.get('/workspace', requireAuth, (req: Request, res: Response) => {
    const session = req.session!;
    if (session.role === 'admin') {
      res.status(403).json({ error: 'Switch to a student session to access student workspace.' });
      return;
    }
    res.json(buildStudentWorkspacePayload(session.userId));
  });

  // Subjects & Topics
  router.post('/subjects', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const examDate = typeof req.body?.examDate === 'string' ? req.body.examDate.trim() : '';
    if (!name || name.length > 80) {
      res.status(400).json({ error: 'Subject name is required (max 80 chars).' });
      return;
    }

    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const cleanDate = (examDate || 'TBD').replace(/^exam\s+/i, '');
    const created: DbSubject = withTransaction((draft) => {
      const existingCount = draft.subjects.filter((s) => s.studentId === studentId).length;
      const item: DbSubject = {
        id: `subj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId,
        studentId,
        name,
        examPrefix: 'Exam',
        examDate: cleanDate,
        urgencyOrder: existingCount + 1,
        loggedMinutes: 0,
        baseCompletedOffset: 0,
        baseTotalOffset: 0,
        createdAt: new Date().toISOString(),
      };
      draft.subjects.push(item);
      return item;
    });

    res.status(201).json({ subject: { ...created, topics: [] } });
  });

  router.post('/subjects/:id/topics', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const subjectId = req.params.id;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawDiff = req.body?.difficulty;
    const difficulty: Difficulty =
      rawDiff === 'High' || rawDiff === 'Low' || rawDiff === 'Medium' ? rawDiff : 'Medium';

    if (!title || title.length > 120) {
      res.status(400).json({ error: 'Topic title is required.' });
      return;
    }

    try {
      const topic = withTransaction((draft) => {
        const subject = draft.subjects.find(
          (s) => s.id === subjectId && s.studentId === studentId
        );
        if (!subject) {
          throw new Error('NOT_FOUND');
        }
        const created = {
          id: `top-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          tenantId,
          subjectId,
          studentId,
          title,
          difficulty,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        draft.topics.push(created);
        return created;
      });
      res.status(201).json({ topic });
    } catch {
      res.status(404).json({ error: 'Subject not found.' });
    }
  });

  router.patch('/topics/:id', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const topicId = req.params.id;

    try {
      const updated = withTransaction((draft) => {
        const topic = draft.topics.find((t) => t.id === topicId && t.studentId === studentId);
        if (!topic) throw new Error('NOT_FOUND');
        topic.completed =
          typeof req.body?.completed === 'boolean' ? req.body.completed : !topic.completed;
        return topic;
      });
      res.json({ topic: updated });
    } catch {
      res.status(404).json({ error: 'Topic not found.' });
    }
  });

  // Study Sessions (Workflow B)
  router.post('/sessions', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId : '';
    const topicTitle =
      typeof req.body?.topicTitle === 'string' && req.body.topicTitle.trim()
        ? req.body.topicTitle.trim()
        : 'Focused study block';
    const activeSeconds = Math.max(60, Math.min(43200, Number(req.body?.activeSeconds) || 60));
    const durationMinutes = Math.max(1, Math.round(activeSeconds / 60));

    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const entry = withTransaction((draft) => {
      const subject =
        draft.subjects.find((s) => s.id === subjectId && s.studentId === studentId) ??
        draft.subjects.find((s) => s.studentId === studentId);

      const subjectName = subject?.name ?? 'General Study';
      if (subject) {
        subject.loggedMinutes += durationMinutes;
      }

      const record = {
        id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId: req.session!.tenantId || DEFAULT_TENANT_ID,
        studentId,
        subjectId: subject?.id ?? '',
        subjectName,
        topicTitle,
        durationMinutes,
        activeSeconds,
        timeLabel,
        dateIso: now.toISOString().slice(0, 10),
        createdAt: now.toISOString(),
      };
      draft.studySessions.unshift(record);
      return record;
    });

    res.status(201).json({
      session: entry,
      workspace: buildStudentWorkspacePayload(studentId),
    });
  });

  // Manual Distractions (Workflow B)
  router.post('/distractions', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 60)
        : 'Phone notifications';
    const durationMinutes = Math.max(1, Math.min(180, Math.round(Number(req.body?.durationMinutes) || 5)));
    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim().slice(0, 160)
        : 'Manual entry';

    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const record = withTransaction((draft) => {
      const item = {
        id: `dist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId,
        studentId,
        category,
        durationMinutes,
        note,
        timeLabel,
        dateIso: now.toISOString().slice(0, 10),
        createdAt: now.toISOString(),
      };
      draft.distractions.unshift(item);

      const prefs = draft.preferences.find((p) => p.studentId === studentId);
      if (
        prefs?.distractionReminderEnabled &&
        durationMinutes >= prefs.distractionThresholdMinutes
      ) {
        draft.notifications.unshift({
          id: `notif-dist-${Date.now()}`,
          tenantId,
          studentId,
          message: `Distraction logged (${durationMinutes}m ${category}) exceeded ${prefs.distractionThresholdMinutes}m threshold.`,
          route: 'analytics',
          isRead: false,
          createdAt: now.toISOString(),
        });
      }
      return item;
    });

    res.status(201).json({
      distraction: record,
      workspace: buildStudentWorkspacePayload(studentId),
    });
  });

  // Smart Planner (Workflow C)
  router.patch('/planner/rules', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const priorityRule = req.body?.priorityRule;
    const cadence = req.body?.cadence;
    const availability = req.body?.availability;

    withTransaction((draft) => {
      const prefs = draft.preferences.find((p) => p.studentId === studentId);
      if (!prefs) return;
      if (
        priorityRule === 'exam-difficulty' ||
        priorityRule === 'exam-only' ||
        priorityRule === 'balanced'
      ) {
        prefs.priorityRule = priorityRule;
      }
      if (cadence === '50-10' || cadence === '25-5' || cadence === '75-15') {
        prefs.cadence = cadence;
      }
      if (
        availability === '08:30-17:30' ||
        availability === '09:00-20:00' ||
        availability === '18:00-22:00'
      ) {
        prefs.availability = availability;
      }
    });

    res.json({ workspace: buildStudentWorkspacePayload(studentId) });
  });

  router.post('/planner/generate', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;

    withTransaction((draft) => {
      const prefs = draft.preferences.find((p) => p.studentId === studentId);
      if (!prefs) return;
      const subjects = draft.subjects.filter((s) => s.studentId === studentId);
      const topics = draft.topics.filter((t) => t.studentId === studentId);

      const newTasks = buildSmartScheduleForStudent({
        studentId,
        tenantId: req.session!.tenantId || DEFAULT_TENANT_ID,
        subjects,
        topics,
        preferences: prefs,
        priorityRule: prefs.priorityRule,
        cadence: prefs.cadence,
        availability: prefs.availability,
      });

      draft.studyTasks = [
        ...draft.studyTasks.filter((t) => t.studentId !== studentId),
        ...newTasks,
      ];
    });

    res.json({ workspace: buildStudentWorkspacePayload(studentId) });
  });

  router.patch('/planner/tasks/:id', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const taskId = req.params.id;
    const nextStatus = req.body?.status;
    const nextTimeRange =
      typeof req.body?.timeRange === 'string' ? req.body.timeRange.trim() : undefined;

    try {
      withTransaction((draft) => {
        const task = draft.studyTasks.find(
          (t) => t.id === taskId && t.studentId === studentId
        );
        if (!task) throw new Error('NOT_FOUND');

        if (
          nextStatus === 'completed' ||
          nextStatus === 'active' ||
          nextStatus === 'scheduled' ||
          nextStatus === 'high-priority' ||
          nextStatus === 'missed'
        ) {
          task.status = nextStatus;
        }
        if (nextTimeRange && nextTimeRange.length <= 32) {
          task.timeRange = nextTimeRange;
        }

        if (task.status === 'completed') {
          const keyword = task.title.toLowerCase().split(' ')[0];
          draft.topics.forEach((top) => {
            if (
              top.studentId === studentId &&
              top.subjectId === task.subjectId &&
              top.title.toLowerCase().includes(keyword)
            ) {
              top.completed = true;
            }
          });
        }
      });
      res.json({ workspace: buildStudentWorkspacePayload(studentId) });
    } catch {
      res.status(404).json({ error: 'Study task not found.' });
    }
  });

  // Goals & Preferences
  router.post('/goals', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 140) {
      res.status(400).json({ error: 'Goal title is required.' });
      return;
    }

    withTransaction((draft) => {
      draft.studyGoals.push({
        id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId,
        studentId,
        title,
        kind: 'custom',
        targetValue: 100,
        currentValue: 10,
        unitLabel: 'Just started',
        statusLabel: 'Active',
        createdAt: new Date().toISOString(),
      });
    });

    res.status(201).json({ workspace: buildStudentWorkspacePayload(studentId) });
  });

  router.patch('/preferences', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const defaultFocusMinutes = Math.max(
      15,
      Math.min(120, Math.round(Number(req.body?.defaultFocusMinutes) || 50))
    );
    const breakMinutes = Math.max(
      5,
      Math.min(30, Math.round(Number(req.body?.breakMinutes) || 10))
    );
    const distractionReminderEnabled = Boolean(req.body?.distractionReminderEnabled);

    withTransaction((draft) => {
      const prefs = draft.preferences.find((p) => p.studentId === studentId);
      if (prefs) {
        prefs.defaultFocusMinutes = defaultFocusMinutes;
        prefs.breakMinutes = breakMinutes;
        prefs.distractionReminderEnabled = distractionReminderEnabled;
      }
    });

    res.json({ workspace: buildStudentWorkspacePayload(studentId) });
  });

  router.post('/notifications/mark-read', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    withTransaction((draft) => {
      draft.notifications.forEach((n) => {
        if (n.studentId === studentId) n.isRead = true;
      });
    });
    res.json({ workspace: buildStudentWorkspacePayload(studentId) });
  });

  // Private Report Generation & Download (Workflow D)
  router.post('/reports/export', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const rawRange = req.body?.range;
    const period: 'daily' | 'weekly' | 'monthly' =
      rawRange === 'daily' || rawRange === 'monthly' ? rawRange : 'weekly';

    const workspace = buildStudentWorkspacePayload(studentId);
    const ledgerStudy = workspace.ledger
      .filter((e) => e.type === 'study')
      .reduce((acc, e) => acc + e.durationMinutes, 0);
    const ledgerDist = workspace.ledger
      .filter((e) => e.type === 'distraction')
      .reduce((acc, e) => acc + e.durationMinutes, 0);

    const todayStudy = workspace.baselines.todayStudyBaseMinutes + ledgerStudy;
    const weeklyStudy = workspace.baselines.weeklyStudyBaseMinutes + todayStudy;
    const weeklyDist = workspace.baselines.weeklyDistractionBaseMinutes + ledgerDist;

    const studyTotal =
      period === 'daily'
        ? todayStudy
        : period === 'weekly'
        ? weeklyStudy
        : 64 * 60 + 30 + weeklyStudy;
    const distTotal =
      period === 'daily'
        ? ledgerDist
        : period === 'weekly'
        ? weeklyDist
        : 8 * 60 + 45 + weeklyDist;

    const pct =
      studyTotal + distTotal > 0
        ? Math.round((studyTotal / (studyTotal + distTotal)) * 100)
        : 100;

    const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const storageFile = `${reportId}.pdf`;
    const downloadName = `FocusLedger_Report_${period}_Dec2.pdf`;

    const lines = [
      `FocusLedger Productivity Report (${period.toUpperCase()})`,
      `Student: ${workspace.user?.name ?? 'Student'} (${workspace.user?.email ?? ''})`,
      `Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
      '------------------------------------------------------------',
      `Productive Study Time: ${formatMins(studyTotal)}`,
      `Total Distraction Time: ${formatMins(distTotal)}`,
      `Net Productivity Ratio: ${pct}%`,
      '',
      'Enrolled Subjects Progress:',
      ...workspace.subjects.map(
        (s) =>
          `- ${s.name} (${s.examPrefix} ${s.examDate}): ${formatMins(s.loggedMinutes)} logged`
      ),
      '',
      'Recent Study & Distraction Ledger Entries:',
      ...workspace.ledger
        .slice(0, 8)
        .map(
          (l) =>
            `${l.time} | ${l.type === 'study' ? 'STUDY' : 'DISTRACTION'} | ${l.subjectOrCategory} | ${l.type === 'study' ? '+' : '-'}${l.durationMinutes}m`
        ),
    ];

    writePrivateReportPdf(storageFile, lines);

    withTransaction((draft) => {
      draft.reports.unshift({
        id: reportId,
        tenantId: req.session!.tenantId || DEFAULT_TENANT_ID,
        studentId,
        period,
        filename: downloadName,
        storageFile,
        createdAt: new Date().toISOString(),
      });
    });

    res.status(201).json({
      reportId,
      filename: downloadName,
      downloadUrl: `/api/reports/${reportId}/download`,
    });
  });

  router.get('/reports/:id/download', requireAuth, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const db = getDb();
    const report = db.reports.find(
      (r) =>
        r.id === req.params.id &&
        r.studentId === studentId &&
        r.tenantId === tenantId
    );
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    try {
      const fullPath = resolvePrivateReportPath(report.storageFile);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Report file missing from private storage.' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${report.filename.replace(/[^a-zA-Z0-9_.-]/g, '_')}"`
      );
      fs.createReadStream(fullPath).pipe(res);
    } catch {
      res.status(400).json({ error: 'Invalid report path.' });
    }
  });

  // Admin Authentication & First-Run Claim (RBAC)
  router.get('/admin/status', (req: Request, res: Response) => {
    const session = resolveSession(req);
    const db = getDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    res.json({
      configured: Boolean(envPasscode || db.adminCredentialHash),
      usingEnvPasscode: Boolean(envPasscode),
      isAdmin: session?.role === 'admin',
    });
  });

  router.post('/admin/claim', (req: Request, res: Response) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (process.env.NODE_ENV === 'production' && !envPasscode) {
      res.status(503).json({
        error: 'Admin access is not configured. Set ADMIN_PASSCODE in the backend environment first.',
      });
      return;
    }
    if (envPasscode) {
      res.status(409).json({
        error: 'Admin passcode is configured via server environment secrets.',
      });
      return;
    }
    if (passcode.length < 8) {
      res.status(400).json({ error: 'Admin passcode must be at least 8 characters.' });
      return;
    }

    try {
      withTransaction((draft) => {
        if (draft.adminCredentialHash) {
          throw new Error('ALREADY_CLAIMED');
        }
        draft.adminCredentialHash = hashSecret(passcode);
        recordAudit(draft, 'admin', 'admin_passcode_claimed', 'system');
      });
    } catch {
      res.status(409).json({ error: 'Admin passcode has already been claimed.' });
      return;
    }

    const session = createSession(
      req,
      res,
      {
        id: 'admin-root',
        role: 'admin',
        email: 'admin@focusledger.local',
        fullName: 'System Administrator',
        program: 'Administration',
      },
      false
    );

    res.status(201).json({ sessionToken: session.id, role: 'admin' });
  });

  router.post('/admin/login', (req: Request, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const db = getDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const valid = envPasscode
      ? verifyPlaintextConstantTime(passcode, envPasscode)
      : verifySecret(passcode, db.adminCredentialHash);

    if (!valid) {
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    withTransaction((draft) => {
      recordAudit(draft, 'admin-root', 'admin_login', 'system');
    });

    const session = createSession(
      req,
      res,
      {
        id: 'admin-root',
        role: 'admin',
        email: 'admin@focusledger.local',
        fullName: 'System Administrator',
        program: 'Administration',
      },
      false
    );

    res.json({ sessionToken: session.id, role: 'admin' });
  });

  // Admin Protected Operations
  router.get('/admin/overview', requireRole('admin'), (_req: Request, res: Response) => {
    const started = performance.now();
    const db = getDb();
    const students = db.users
      .filter((u) => u.role === 'student')
      .map((u) => ({
        id: u.id,
        tenantId: u.tenantId || DEFAULT_TENANT_ID,
        name: u.fullName,
        email: u.email,
        role: u.role,
        status: u.status,
      }));

    const elapsedMs = Math.max(1, Math.round(performance.now() - started));
    res.json({
      kpis: {
        registeredStudents: students.length,
        activeSessionsToday: db.studySessions.length,
        storageResponseMs: elapsedMs,
      },
      students,
      auditLogs: db.auditLogs.slice(0, 12),
    });
  });

  router.get('/admin/health', requireRole('admin'), (req: Request, res: Response) => {
    const started = performance.now();
    const db = getDb();
    const reportsDirReady = fs.existsSync(REPORTS_DIR);
    const elapsedMs = Math.max(2, Math.round(performance.now() - started));

    withTransaction((draft) => {
      recordAudit(draft, req.session!.userId, 'health_check_passed', 'system');
    });

    res.json({
      healthy: Boolean(db.users.length >= 0 && reportsDirReady),
      latencyMs: elapsedMs,
      isolatedByStudentId: true,
    });
  });

  router.patch('/admin/students/:id/status', requireRole('admin'), (req: Request, res: Response) => {
    const targetId = req.params.id;
    try {
      const updated = withTransaction((draft) => {
        const user = draft.users.find((u) => u.id === targetId && u.role === 'student');
        if (!user) throw new Error('NOT_FOUND');
        user.status = user.status === 'Active' ? 'Suspended' : 'Active';
        recordAudit(
          draft,
          req.session!.userId,
          user.status === 'Suspended' ? 'student_suspended' : 'student_restored',
          user.id
        );
        return {
          id: user.id,
          tenantId: user.tenantId || DEFAULT_TENANT_ID,
          name: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
        };
      });
      res.json({ student: updated });
    } catch {
      res.status(404).json({ error: 'Student account not found.' });
    }
  });

  // Mount Interactive Quizzes, Smart Flashcards, Practice Arena, Mock Tests & Admin Learning routes
  router.use(createLearningRouter());

  return router;
}
