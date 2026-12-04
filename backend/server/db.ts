import fs from 'node:fs';
import path from 'node:path';
import type { RequestHandler, Response } from 'express';
import { BSON, MongoClient, type Collection } from 'mongodb';
import {
  AvailabilityWindow,
  BlockCadence,
  BlockStatus,
  Difficulty,
  PriorityRule,
} from '../../shared/types';
import {
  createLearningSeedData,
  type DbFlashcard,
  type DbFlashcardDeck,
  type DbFlashcardReview,
  type DbMockTest,
  type DbMockTestAttempt,
  type DbMockTestOption,
  type DbMockTestQuestion,
  type DbMockTestResponse,
  type DbPracticeCategory,
  type DbPracticeQuestion,
  type DbPracticeResult,
  type DbPracticeSubmission,
  type DbQuiz,
  type DbQuizAttempt,
  type DbQuizOption,
  type DbQuizQuestion,
  type DbQuizResponse,
} from './learningSeed';

export type {
  DbFlashcard,
  DbFlashcardDeck,
  DbFlashcardReview,
  DbMockTest,
  DbMockTestAttempt,
  DbMockTestOption,
  DbMockTestQuestion,
  DbMockTestResponse,
  DbPracticeCategory,
  DbPracticeQuestion,
  DbPracticeResult,
  DbPracticeSubmission,
  DbQuiz,
  DbQuizAttempt,
  DbQuizOption,
  DbQuizQuestion,
  DbQuizResponse,
};

export const DEFAULT_TENANT_ID = 'tenant-default';

export interface DbUser {
  id: string;
  tenantId: string;
  email: string;
  passwordHash: string | null;
  role: 'student' | 'admin';
  fullName: string;
  program: string;
  status: 'Active' | 'Suspended';
  createdAt: string;
}

export interface DbSubject {
  id: string;
  tenantId: string;
  studentId: string;
  name: string;
  examPrefix: string;
  examDate: string;
  urgencyOrder: number;
  loggedMinutes: number;
  baseCompletedOffset: number;
  baseTotalOffset: number;
  createdAt: string;
}

export interface DbTopic {
  id: string;
  tenantId: string;
  subjectId: string;
  studentId: string;
  title: string;
  difficulty: Difficulty;
  completed: boolean;
  createdAt: string;
}

export interface DbStudySessionRecord {
  id: string;
  tenantId: string;
  studentId: string;
  subjectId: string;
  subjectName: string;
  topicTitle: string;
  durationMinutes: number;
  activeSeconds: number;
  timeLabel: string;
  dateIso: string;
  createdAt: string;
}

export interface DbDistractionRecord {
  id: string;
  tenantId: string;
  studentId: string;
  category: string;
  durationMinutes: number;
  note: string;
  timeLabel: string;
  dateIso: string;
  createdAt: string;
}

export interface DbStudyTask {
  id: string;
  tenantId: string;
  studentId: string;
  subjectId: string;
  dayKey: 'wed' | 'thu' | 'fri';
  timeRange: string;
  title: string;
  subjectName: string;
  metaLabel: string;
  status: BlockStatus | 'missed';
  breakAfterMinutes?: number;
  createdAt: string;
}

export interface DbStudyGoal {
  id: string;
  tenantId: string;
  studentId: string;
  title: string;
  kind: 'weekly-hours' | 'distraction-cap' | 'custom';
  targetValue: number;
  currentValue: number;
  unitLabel: string;
  statusLabel: string;
  createdAt: string;
}

export interface DbStudentPreferences {
  tenantId: string;
  studentId: string;
  priorityRule: PriorityRule;
  cadence: BlockCadence;
  availability: AvailabilityWindow;
  defaultFocusMinutes: number;
  breakMinutes: number;
  distractionReminderEnabled: boolean;
  distractionThresholdMinutes: number;
  todayStudyBaseMinutes: number;
  weeklyStudyBaseMinutes: number;
  weeklyDistractionBaseMinutes: number;
  weeklyInterruptionsBaseCount: number;
}

export interface DbNotification {
  id: string;
  tenantId: string;
  studentId: string;
  message: string;
  route: 'timer' | 'subjects' | 'planner' | 'goals' | 'analytics' | 'quizzes' | 'flashcards' | 'practice' | 'mock-tests';
  isRead: boolean;
  createdAt: string;
}

export interface DbReportRecord {
  id: string;
  tenantId: string;
  studentId: string;
  period: 'daily' | 'weekly' | 'monthly' | 'mock-test';
  filename: string;
  storageFile: string;
  createdAt: string;
}

export interface DbAuditLog {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  timestamp: string;
}

export interface DbAuthSession {
  tokenHash: string;
  userId: string;
  tenantId: string;
  role: 'student' | 'admin';
  email: string;
  fullName: string;
  program: string;
  csrfToken: string;
  expiresAt: number;
}

export interface FocusLedgerDatabase {
  adminCredentialHash: string | null;
  sessions: DbAuthSession[];
  users: DbUser[];
  subjects: DbSubject[];
  topics: DbTopic[];
  studySessions: DbStudySessionRecord[];
  distractions: DbDistractionRecord[];
  studyTasks: DbStudyTask[];
  studyGoals: DbStudyGoal[];
  preferences: DbStudentPreferences[];
  notifications: DbNotification[];
  reports: DbReportRecord[];
  auditLogs: DbAuditLog[];

  // Learning Zone tables
  quizzes: DbQuiz[];
  quizQuestions: DbQuizQuestion[];
  quizOptions: DbQuizOption[];
  quizAttempts: DbQuizAttempt[];
  quizResponses: DbQuizResponse[];

  flashcardDecks: DbFlashcardDeck[];
  flashcards: DbFlashcard[];
  flashcardReviews: DbFlashcardReview[];

  practiceCategories: DbPracticeCategory[];
  practiceQuestions: DbPracticeQuestion[];
  practiceSubmissions: DbPracticeSubmission[];
  practiceResults: DbPracticeResult[];

  mockTests: DbMockTest[];
  mockTestQuestions: DbMockTestQuestion[];
  mockTestOptions: DbMockTestOption[];
  mockTestAttempts: DbMockTestAttempt[];
  mockTestResponses: DbMockTestResponse[];
}

interface FocusLedgerStateDocument {
  _id: 'primary';
  data: FocusLedgerDatabase;
}

function createMongoStateDocument(data: FocusLedgerDatabase): FocusLedgerStateDocument {
  const document: FocusLedgerStateDocument = { _id: 'primary', data };
  const maxSafeDocumentSize = 15 * 1024 * 1024;
  if (BSON.calculateObjectSize(document) > maxSafeDocumentSize) {
    throw new Error('Application data exceeds the MongoDB state document limit.');
  }
  return document;
}

// Vercel's deployment filesystem is read-only. Its /tmp directory is writable,
// so use it for the current serverless instance while keeping local data in ./data.
const DATA_DIR = process.env.FOCUSLEDGER_DATA_DIR
  ? path.resolve(process.env.FOCUSLEDGER_DATA_DIR)
  : process.env.VERCEL
    ? path.resolve('/tmp/focusledger-data')
    : path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'focusledger.json');
export const REPORTS_DIR = path.resolve(DATA_DIR, 'reports');

let mongoCollection: Collection<FocusLedgerStateDocument> | null = null;
let mongoClient: MongoClient | null = null;
let mongoInitialization: Promise<void> | null = null;
let mongoWriteQueue: Promise<void> = Promise.resolve();
let mongoWriteError: unknown = null;
let databaseReady = false;

function createSeedDatabase(): FocusLedgerDatabase {
  const now = new Date().toISOString();
  const elenaId = 'stu-elena';
  const learning = createLearningSeedData(DEFAULT_TENANT_ID, elenaId);

  return {
    adminCredentialHash: null,
    sessions: [],
    users: [
      {
        id: elenaId,
        tenantId: DEFAULT_TENANT_ID,
        email: 'elena.rostova@university.edu',
        passwordHash: null, // Demo workspace accessed via /api/auth/demo
        role: 'student',
        fullName: 'Elena Rostova',
        program: 'Data Science',
        status: 'Active',
        createdAt: now,
      },
      {
        id: 'stu-marcus',
        tenantId: DEFAULT_TENANT_ID,
        email: 'm.chen@university.edu',
        passwordHash: null,
        role: 'student',
        fullName: 'Marcus Chen',
        program: 'Computer Science',
        status: 'Active',
        createdAt: now,
      },
      {
        id: 'stu-priya',
        tenantId: DEFAULT_TENANT_ID,
        email: 'priya.nair@university.edu',
        passwordHash: null,
        role: 'student',
        fullName: 'Priya Nair',
        program: 'Applied Mathematics',
        status: 'Suspended',
        createdAt: now,
      },
    ],
    subjects: [
      {
        id: 'subj-stat',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        name: 'Statistical Inference',
        examPrefix: 'Exam',
        examDate: 'Dec 14',
        urgencyOrder: 1,
        loggedMinutes: 11 * 60 + 20,
        baseCompletedOffset: 5,
        baseTotalOffset: 6,
        createdAt: now,
      },
      {
        id: 'subj-dist',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        name: 'Distributed Systems',
        examPrefix: 'Exam',
        examDate: 'Dec 18',
        urgencyOrder: 2,
        loggedMinutes: 8 * 60 + 45,
        baseCompletedOffset: 3,
        baseTotalOffset: 5,
        createdAt: now,
      },
      {
        id: 'subj-thesis',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        name: 'Thesis Methodology',
        examPrefix: 'Draft',
        examDate: 'Dec 22',
        urgencyOrder: 3,
        loggedMinutes: 14 * 60 + 10,
        baseCompletedOffset: 7,
        baseTotalOffset: 8,
        createdAt: now,
      },
      {
        id: 'subj-opt',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        name: 'Optimization Theory',
        examPrefix: 'Exam',
        examDate: 'Dec 27',
        urgencyOrder: 4,
        loggedMinutes: 6 * 60 + 30,
        baseCompletedOffset: 2,
        baseTotalOffset: 4,
        createdAt: now,
      },
    ],
    topics: [
      { id: 'top-mle', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-stat', studentId: elenaId, title: 'Maximum Likelihood Estimation', difficulty: 'Medium', completed: true, createdAt: now },
      { id: 'top-bayes', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-stat', studentId: elenaId, title: 'Bayesian Priors & Conjugates', difficulty: 'High', completed: false, createdAt: now },
      { id: 'top-mcmc', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-stat', studentId: elenaId, title: 'MCMC Sampling Lab', difficulty: 'High', completed: false, createdAt: now },
      { id: 'top-vec', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-dist', studentId: elenaId, title: 'Vector Clocks & Lamport Timestamps', difficulty: 'Medium', completed: true, createdAt: now },
      { id: 'top-raft', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-dist', studentId: elenaId, title: 'Raft Consensus Proofs', difficulty: 'High', completed: false, createdAt: now },
      { id: 'top-bft', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-dist', studentId: elenaId, title: 'Byzantine Fault Tolerance', difficulty: 'High', completed: false, createdAt: now },
      { id: 'top-lit', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-thesis', studentId: elenaId, title: 'Literature Review — Ch. 2', difficulty: 'High', completed: true, createdAt: now },
      { id: 'top-adv', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-thesis', studentId: elenaId, title: 'Advisor Check-in Prep', difficulty: 'Medium', completed: false, createdAt: now },
      { id: 'top-gd', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-opt', studentId: elenaId, title: 'Gradient Descent Notes', difficulty: 'Medium', completed: false, createdAt: now },
      { id: 'top-kkt', tenantId: DEFAULT_TENANT_ID, subjectId: 'subj-opt', studentId: elenaId, title: 'Convexity & KKT', difficulty: 'Medium', completed: false, createdAt: now },
    ],
    studySessions: [
      {
        id: 'sess-2',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        subjectId: 'subj-thesis',
        subjectName: 'Thesis Methodology',
        topicTitle: 'Literature Review — Ch. 2 Synthesis',
        durationMinutes: 50,
        activeSeconds: 3000,
        timeLabel: '09:50',
        dateIso: '2026-12-02',
        createdAt: now,
      },
      {
        id: 'sess-5',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        subjectId: 'subj-dist',
        subjectName: 'Distributed Systems',
        topicTitle: 'Vector Clocks & Lamport Timestamps',
        durationMinutes: 75,
        activeSeconds: 4500,
        timeLabel: '08:00',
        dateIso: '2026-12-02',
        createdAt: now,
      },
    ],
    distractions: [
      {
        id: 'dist-1',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        category: 'Phone notifications',
        durationMinutes: 12,
        note: 'During Bayesian Priors',
        timeLabel: '10:24',
        dateIso: '2026-12-02',
        createdAt: now,
      },
      {
        id: 'dist-3',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        category: 'Email & Slack check',
        durationMinutes: 9,
        note: 'During Literature Review',
        timeLabel: '09:35',
        dateIso: '2026-12-02',
        createdAt: now,
      },
      {
        id: 'dist-4',
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        category: 'Environment noise',
        durationMinutes: 7,
        note: 'Moved to reading room',
        timeLabel: '08:50',
        dateIso: '2026-12-02',
        createdAt: now,
      },
    ],
    studyTasks: [
      { id: 'blk-w1', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-thesis', dayKey: 'wed', timeRange: '09:00 – 09:50', title: 'Literature Review — Ch. 2', subjectName: 'Thesis Methodology', metaLabel: 'Thesis Methodology · High', status: 'completed', breakAfterMinutes: 10, createdAt: now },
      { id: 'blk-w2', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-stat', dayKey: 'wed', timeRange: '10:00 – 10:50', title: 'Bayesian Priors & Models', subjectName: 'Statistical Inference', metaLabel: 'Statistical Inference · Dec 14', status: 'active', createdAt: now },
      { id: 'blk-w3', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-dist', dayKey: 'wed', timeRange: '11:10 – 12:00', title: 'Raft Consensus Proofs', subjectName: 'Distributed Systems', metaLabel: 'Distributed Systems · Dec 18', status: 'scheduled', createdAt: now },
      { id: 'blk-w4', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-opt', dayKey: 'wed', timeRange: '14:00 – 14:50', title: 'Gradient Descent Notes', subjectName: 'Optimization Theory', metaLabel: 'Optimization Theory · Medium', status: 'scheduled', createdAt: now },
      { id: 'blk-t1', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-stat', dayKey: 'thu', timeRange: '09:00 – 09:50', title: 'MCMC Sampling Lab', subjectName: 'Statistical Inference', metaLabel: 'Statistical Inference · Dec 14', status: 'high-priority', breakAfterMinutes: 10, createdAt: now },
      { id: 'blk-t2', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-dist', dayKey: 'thu', timeRange: '10:00 – 10:50', title: 'Byzantine Fault Tolerance', subjectName: 'Distributed Systems', metaLabel: 'Distributed Systems · Dec 18', status: 'scheduled', createdAt: now },
      { id: 'blk-t3', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-opt', dayKey: 'thu', timeRange: '14:30 – 15:20', title: 'Convexity & KKT', subjectName: 'Optimization Theory', metaLabel: 'Optimization Theory · Medium', status: 'scheduled', createdAt: now },
      { id: 'blk-f1', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-stat', dayKey: 'fri', timeRange: '09:00 – 09:50', title: 'Asymptotic Efficiency', subjectName: 'Statistical Inference', metaLabel: 'Statistical Inference · Dec 14', status: 'high-priority', breakAfterMinutes: 10, createdAt: now },
      { id: 'blk-f2', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-thesis', dayKey: 'fri', timeRange: '10:00 – 10:50', title: 'Advisor Check-in Prep', subjectName: 'Thesis Methodology', metaLabel: 'Thesis Methodology · Dec 22', status: 'scheduled', createdAt: now },
      { id: 'blk-f3', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, subjectId: 'subj-stat', dayKey: 'fri', timeRange: '13:30 – 14:20', title: 'Mock Problem Set — Ch. 4', subjectName: 'Statistical Inference', metaLabel: 'Statistical Inference · High', status: 'scheduled', createdAt: now },
    ],
    studyGoals: [
      { id: 'goal-weekly', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, title: '25h Weekly Deep Study', kind: 'weekly-hours', targetValue: 25 * 60, currentValue: 21 * 60 + 40, unitLabel: '25h 00m', statusLabel: 'On track', createdAt: now },
      { id: 'goal-cap', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, title: 'Keep Daily Distractions Under 35m', kind: 'distraction-cap', targetValue: 35, currentValue: 28, unitLabel: '35m cap', statusLabel: 'Achieved today', createdAt: now },
    ],
    preferences: [
      {
        tenantId: DEFAULT_TENANT_ID,
        studentId: elenaId,
        priorityRule: 'exam-difficulty',
        cadence: '50-10',
        availability: '08:30-17:30',
        defaultFocusMinutes: 50,
        breakMinutes: 10,
        distractionReminderEnabled: true,
        distractionThresholdMinutes: 15,
        todayStudyBaseMinutes: 130,
        weeklyStudyBaseMinutes: 1045,
        weeklyDistractionBaseMinutes: 127,
        weeklyInterruptionsBaseCount: 16,
      },
    ],
    notifications: [
      { id: 'notif-1', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, message: 'Bayesian Priors block ends in 8m.', route: 'timer', isRead: false, createdAt: now },
      { id: 'notif-2', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, message: 'Statistical Inference exam is in 12 days.', route: 'subjects', isRead: false, createdAt: now },
      { id: 'notif-3', tenantId: DEFAULT_TENANT_ID, studentId: elenaId, message: 'Timetable has 0 overlapping blocks.', route: 'planner', isRead: false, createdAt: now },
    ],
    reports: [],
    auditLogs: [],
    ...learning,
  };
}

let dbCache: FocusLedgerDatabase | null = null;

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

function migrateDatabaseIfNeeded(rawDb: Partial<FocusLedgerDatabase>): {
  db: FocusLedgerDatabase;
  changed: boolean;
} {
  let changed = false;
  const seed = createSeedDatabase();

  const db = rawDb as FocusLedgerDatabase;

  if (!Array.isArray(db.sessions)) {
    db.sessions = [];
    changed = true;
  }

  const ensureTenant = <T extends { tenantId?: string }>(items: T[] | undefined, fallback: T[]): T[] => {
    if (!Array.isArray(items)) {
      changed = true;
      return fallback;
    }
    for (const item of items) {
      if (!item.tenantId) {
        item.tenantId = DEFAULT_TENANT_ID;
        changed = true;
      }
    }
    return items;
  };

  db.users = ensureTenant(db.users, seed.users);
  db.subjects = ensureTenant(db.subjects, seed.subjects);
  db.topics = ensureTenant(db.topics, seed.topics);
  db.studySessions = ensureTenant(db.studySessions, seed.studySessions);
  db.distractions = ensureTenant(db.distractions, seed.distractions);
  db.studyTasks = ensureTenant(db.studyTasks, seed.studyTasks);
  db.studyGoals = ensureTenant(db.studyGoals, seed.studyGoals);
  db.preferences = ensureTenant(db.preferences, seed.preferences);
  db.notifications = ensureTenant(db.notifications, seed.notifications);
  db.reports = ensureTenant(db.reports, seed.reports);
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
    changed = true;
  }

  const learningKeys: Array<keyof ReturnType<typeof createLearningSeedData>> = [
    'quizzes',
    'quizQuestions',
    'quizOptions',
    'quizAttempts',
    'quizResponses',
    'flashcardDecks',
    'flashcards',
    'flashcardReviews',
    'practiceCategories',
    'practiceQuestions',
    'practiceSubmissions',
    'practiceResults',
    'mockTests',
    'mockTestQuestions',
    'mockTestOptions',
    'mockTestAttempts',
    'mockTestResponses',
  ];

  for (const key of learningKeys) {
    if (!Array.isArray(db[key])) {
      (db[key] as unknown[]) = seed[key] as unknown[];
      changed = true;
    }
  }

  return { db, changed };
}

function copyLegacyReportsIfNeeded(): void {
  const legacyDataDir = path.resolve(process.cwd(), 'data');
  if (legacyDataDir === path.resolve(DATA_DIR)) return;
  const legacyReportsDir = path.resolve(legacyDataDir, 'reports');
  if (!fs.existsSync(legacyReportsDir) || fs.readdirSync(REPORTS_DIR).length > 0) return;

  for (const entry of fs.readdirSync(legacyReportsDir, { withFileTypes: true })) {
    if (entry.isFile()) {
      fs.copyFileSync(
        path.resolve(legacyReportsDir, entry.name),
        path.resolve(REPORTS_DIR, entry.name),
      );
    }
  }
}

function loadJsonDatabase(): FocusLedgerDatabase {
  ensureDirectories();
  copyLegacyReportsIfNeeded();

  if (fs.existsSync(DB_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<FocusLedgerDatabase>;
    return migrateDatabaseIfNeeded(parsed).db;
  }

  const legacyDataDir = path.resolve(process.cwd(), 'data');
  const legacyDbFile = path.resolve(legacyDataDir, 'focusledger.json');
  if (
    process.env.FOCUSLEDGER_SKIP_LEGACY_MIGRATION !== '1' &&
    path.resolve(legacyDataDir) !== path.resolve(DATA_DIR) &&
    fs.existsSync(legacyDbFile)
  ) {
    const parsed = JSON.parse(fs.readFileSync(legacyDbFile, 'utf8')) as Partial<FocusLedgerDatabase>;
    return migrateDatabaseIfNeeded(parsed).db;
  }

  return createSeedDatabase();
}

export async function initializeDatabase(): Promise<void> {
  if (databaseReady) return;
  if (mongoInitialization) return mongoInitialization;

  mongoInitialization = (async () => {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      if (process.env.NODE_ENV === 'production') {
        console.warn('MONGODB_URI is not configured; using the existing JSON data store.');
      }
      dbCache = loadJsonDatabase();
      databaseReady = true;
      return;
    }

    const client = new MongoClient(uri, {
      appName: 'Digital-System',
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
    });
    try {
      await client.connect();
      await client.db('admin').command({ ping: 1 });
      const mongoDb = client.db(process.env.MONGODB_DB_NAME?.trim() || 'digital_system');
      const collection = mongoDb.collection<FocusLedgerStateDocument>('application_state');
      const stored = await collection.findOne({ _id: 'primary' });

      if (stored) {
        dbCache = migrateDatabaseIfNeeded(stored.data).db;
        const migrated = createMongoStateDocument(dbCache);
        await collection.replaceOne({ _id: 'primary' }, migrated);
      } else {
        // Import the existing JSON database once when this Mongo collection is empty.
        dbCache = loadJsonDatabase();
        await collection.insertOne(createMongoStateDocument(dbCache));
      }

      mongoCollection = collection;
      mongoClient = client;
      databaseReady = true;
    } catch (error) {
      await client.close().catch(() => undefined);
      throw error;
    }
  })();

  try {
    await mongoInitialization;
  } catch (error) {
    mongoInitialization = null;
    throw error;
  }
}

export function getDb(): FocusLedgerDatabase {
  if (dbCache) return dbCache;
  if (process.env.MONGODB_URI && !databaseReady) {
    throw new Error('MongoDB must be initialized before API routes use the database.');
  }
  dbCache = loadJsonDatabase();
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(nextDb: FocusLedgerDatabase): void {
  ensureDirectories();
  if (mongoCollection) {
    const snapshot = structuredClone(nextDb);
    const document = createMongoStateDocument(snapshot);
    dbCache = nextDb;
    const operation = mongoWriteQueue.catch(() => undefined).then(async () => {
      await mongoCollection!.replaceOne({ _id: 'primary' }, document, { upsert: true });
      mongoWriteError = null;
    });
    mongoWriteQueue = operation.catch((error) => {
      mongoWriteError = error;
    });
    return;
  }

  dbCache = nextDb;
  const tmpPath = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextDb, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

export async function flushDatabaseWrites(): Promise<void> {
  await mongoWriteQueue;
  if (mongoWriteError) throw mongoWriteError;
}

export function getDatabaseProvider(): 'mongodb' | 'json' {
  return mongoCollection ? 'mongodb' : 'json';
}

export async function pingDatabase(): Promise<void> {
  if (mongoClient) {
    await mongoClient.db(process.env.MONGODB_DB_NAME?.trim() || 'digital_system').command({ ping: 1 });
  }
}

export const flushDatabaseWritesMiddleware: RequestHandler = (_req, res, next) => {
  const originalEnd = res.end.bind(res);
  let endStarted = false;

  res.end = ((...args: unknown[]) => {
    if (endStarted) return res;
    endStarted = true;
    void flushDatabaseWrites()
      .then(() => originalEnd(...(args as Parameters<Response['end']>)))
      .catch(() => {
        console.error('database_write_failed');
        if (res.headersSent) {
          res.destroy();
          return;
        }
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        originalEnd(JSON.stringify({ error: 'Database write failed. Please retry.' }));
      });
    return res;
  }) as Response['end'];

  next();
};

export function withTransaction<T>(mutator: (db: FocusLedgerDatabase) => T): T {
  const db = getDb();
  const snapshot = structuredClone(db);
  const result = mutator(snapshot);
  saveDb(snapshot);
  return result;
}

export function seedNewStudentWorkspace(
  db: FocusLedgerDatabase,
  studentId: string,
  tenantId: string = DEFAULT_TENANT_ID
): void {
  const now = new Date().toISOString();
  db.preferences.push({
    tenantId,
    studentId,
    priorityRule: 'exam-difficulty',
    cadence: '50-10',
    availability: '08:30-17:30',
    defaultFocusMinutes: 50,
    breakMinutes: 10,
    distractionReminderEnabled: true,
    distractionThresholdMinutes: 15,
    todayStudyBaseMinutes: 0,
    weeklyStudyBaseMinutes: 0,
    weeklyDistractionBaseMinutes: 0,
    weeklyInterruptionsBaseCount: 0,
  });
  db.studyGoals.push(
    {
      id: `goal-wk-${studentId}`,
      tenantId,
      studentId,
      title: '20h Weekly Deep Study',
      kind: 'weekly-hours',
      targetValue: 20 * 60,
      currentValue: 0,
      unitLabel: '20h 00m',
      statusLabel: 'Active',
      createdAt: now,
    },
    {
      id: `goal-cap-${studentId}`,
      tenantId,
      studentId,
      title: 'Keep Daily Distractions Under 30m',
      kind: 'distraction-cap',
      targetValue: 30,
      currentValue: 0,
      unitLabel: '30m cap',
      statusLabel: 'On track',
      createdAt: now,
    }
  );
  db.notifications.push({
    id: `notif-welcome-${studentId}`,
    tenantId,
    studentId,
    message: 'Welcome to FocusLedger. Explore the Learning Zone or add your first subject.',
    route: 'subjects',
    isRead: false,
    createdAt: now,
  });
}

export function recordAudit(
  db: FocusLedgerDatabase,
  actorId: string,
  action: string,
  targetId: string
): void {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId,
    action,
    targetId,
    timestamp: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
}
