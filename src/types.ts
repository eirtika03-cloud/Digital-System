export type RouteKey =
  | 'login'
  | 'dashboard'
  | 'timer'
  | 'planner'
  | 'subjects'
  | 'analytics'
  | 'goals'
  | 'quizzes'
  | 'flashcards'
  | 'practice'
  | 'mock-tests'
  | 'admin';

export type Difficulty = 'High' | 'Medium' | 'Low';

export interface TopicItem {
  id: string;
  title: string;
  difficulty: Difficulty;
  completed: boolean;
}

export interface SubjectItem {
  id: string;
  name: string;
  examPrefix: string;
  examDate: string;
  urgencyOrder: number;
  loggedMinutes: number;
  baseCompletedOffset: number;
  baseTotalOffset: number;
  topics: TopicItem[];
}

export interface LedgerEntry {
  id: string;
  time: string;
  type: 'study' | 'distraction';
  subjectOrCategory: string;
  noteOrTopic: string;
  durationMinutes: number;
}

export type BlockStatus = 'completed' | 'active' | 'scheduled' | 'high-priority' | 'missed';

export interface StudyBlock {
  id: string;
  dayKey: 'wed' | 'thu' | 'fri';
  timeRange: string;
  title: string;
  subjectName: string;
  metaLabel: string;
  status: BlockStatus;
  breakAfterMinutes?: number;
}

export type PriorityRule = 'exam-difficulty' | 'exam-only' | 'balanced';
export type BlockCadence = '50-10' | '25-5' | '75-15';
export type AvailabilityWindow = '08:30-17:30' | '09:00-20:00' | '18:00-22:00';

export interface PlannerRules {
  priorityRule: PriorityRule;
  cadence: BlockCadence;
  availability: AvailabilityWindow;
}

export interface StudyGoal {
  id: string;
  title: string;
  kind: 'weekly-hours' | 'distraction-cap' | 'custom';
  targetValue: number;
  currentValue: number;
  unitLabel: string;
  statusLabel: string;
}

export interface FocusPreferences {
  defaultFocusMinutes: number;
  breakMinutes: number;
  distractionReminderEnabled: boolean;
  distractionThresholdMinutes: number;
}

export interface AdminStudentAccount {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: 'student';
  status: 'Active' | 'Suspended';
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  timestamp: string;
}

export interface UserSession {
  id?: string;
  tenantId?: string;
  name: string;
  initials: string;
  program: string;
  email: string;
  role: 'student' | 'admin';
  keepActive: boolean;
}

export interface NotificationItem {
  id: string;
  message: string;
  route: RouteKey;
  isRead?: boolean;
}

/* ---------------- Module 1: Interactive Quiz System ---------------- */

export interface QuizOptionDto {
  id: string;
  questionId: string;
  optionText: string;
  orderIndex: number;
  isCorrect?: boolean;
}

export interface QuizQuestionDto {
  id: string;
  quizId: string;
  questionText: string;
  orderIndex: number;
  options: QuizOptionDto[];
  explanation?: string;
}

export interface QuizSummaryDto {
  id: string;
  title: string;
  category: string;
  topic: string;
  description: string;
  questionCount: number;
  attemptCount: number;
  bestScorePercent: number | null;
  lastAttemptAt: string | null;
}

export interface QuizAttemptDto {
  id: string;
  quizId: string;
  quizTitle: string;
  category: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredCount: number;
  scorePercent: number;
  performanceStatus: string;
  submittedAt: string;
}

export interface QuizQuestionResultDto {
  questionId: string;
  questionText: string;
  options: Array<{ id: string; optionText: string; isCorrect: boolean }>;
  selectedOptionId: string | null;
  correctOptionId: string;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizResultDetailDto {
  attempt: QuizAttemptDto;
  breakdown: QuizQuestionResultDto[];
}

/* ---------------- Module 2: Smart Flashcards ---------------- */

export type FlashcardRating = 'easy' | 'medium' | 'difficult';

export interface FlashcardDeckDto {
  id: string;
  title: string;
  subject: string;
  description: string;
  isTemplate: boolean;
  cardCount: number;
  dueCount: number;
  learnedCount: number;
  createdAt: string;
}

export interface FlashcardDto {
  id: string;
  deckId: string;
  deckTitle: string;
  title: string;
  subject: string;
  topic: string;
  frontQuestion: string;
  backAnswer: string;
  easeLevel: 'new' | 'easy' | 'medium' | 'difficult';
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  isDueToday: boolean;
}

export interface FlashcardStatsDto {
  totalCards: number;
  learnedCards: number;
  pendingCards: number;
  difficultCards: number;
  dueTodayCount: number;
  progressPercent: number;
}

/* ---------------- Module 3: Practice Arena ---------------- */

export type PracticeDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type PracticeExerciseType = 'programming' | 'theory';

export interface PracticeCategoryDto {
  id: string;
  name: string;
  slug: string;
  kind: 'programming' | 'theory' | 'hybrid';
  description: string;
}

export interface PracticeSubmissionResultDto {
  submissionId: string;
  questionId: string;
  submittedCodeOrText: string;
  submissionMode: 'manual-code-review' | 'criteria-check' | 'instructor-review';
  status: 'Completed' | 'Pending Review' | 'Needs Improvement';
  scorePercent: number;
  matchedCriteria: string[];
  missingCriteria: string[];
  feedback: string;
  evaluatedBy: 'criteria-engine' | 'admin' | 'manual-pending';
  submittedAt: string;
  evaluatedAt: string;
}

export interface PracticeQuestionDto {
  id: string;
  categoryId: string;
  categoryName: string;
  exerciseType: PracticeExerciseType;
  difficulty: PracticeDifficulty;
  title: string;
  description: string;
  inputFormat: string;
  expectedOutput: string;
  sampleInput: string;
  sampleOutput: string;
  explanation: string;
  starterCode: string;
  evaluationCriteria: string[];
  latestResult: PracticeSubmissionResultDto | null;
  attemptCount: number;
}

export interface PracticeTopicStatsDto {
  categoryId: string;
  categoryName: string;
  totalQuestions: number;
  attemptedCount: number;
  completedCount: number;
  accuracyPercent: number;
}

export interface PracticeStatsDto {
  totalQuestions: number;
  attemptedCount: number;
  completedCount: number;
  pendingCount: number;
  accuracyPercent: number;
  topicPerformance: PracticeTopicStatsDto[];
}

/* ---------------- Module 4: Mock Test Centre ---------------- */

export interface MockTestOptionDto {
  id: string;
  questionId: string;
  optionText: string;
  orderIndex: number;
  isCorrect?: boolean;
}

export interface MockTestQuestionDto {
  id: string;
  testId: string;
  questionText: string;
  orderIndex: number;
  options: MockTestOptionDto[];
  explanation?: string;
}

export interface MockTestSummaryDto {
  id: string;
  title: string;
  description: string;
  category: string;
  durationMinutes: number;
  questionCount: number;
  marksPerQuestion: number;
  totalMarks: number;
  passingPercentage: number;
  negativeMarkingEnabled: boolean;
  negativeMarksPerWrong: number;
  allowRetake: boolean;
  isPublished: boolean;
  activeAttemptId: string | null;
  attemptCount: number;
  bestPercentage: number | null;
}

export interface MockTestAttemptResponseDto {
  questionId: string;
  selectedOptionId: string | null;
  markedForReview: boolean;
}

export interface MockTestAttemptDto {
  id: string;
  testId: string;
  testTitle: string;
  category: string;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  timeTakenSeconds: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredCount: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  passed: boolean;
  passingPercentage: number;
  negativeMarkingEnabled: boolean;
  negativeMarksPerWrong: number;
  marksPerQuestion: number;
  allowRetake: boolean;
}

export interface MockTestQuestionReviewDto {
  questionId: string;
  questionText: string;
  options: Array<{ id: string; optionText: string; isCorrect: boolean }>;
  selectedOptionId: string | null;
  correctOptionId: string;
  markedForReview: boolean;
  isCorrect: boolean;
  marksAwarded: number;
  explanation: string;
}

export interface MockTestRunnerPayloadDto {
  attempt: MockTestAttemptDto;
  serverNowIso: string;
  questions: MockTestQuestionDto[];
  responses: MockTestAttemptResponseDto[];
  review?: MockTestQuestionReviewDto[];
}

/* ---------------- Learning Zone Summary ---------------- */

export interface LearningZoneSummaryDto {
  quizzes: {
    availableCount: number;
    attemptsCount: number;
    averageScorePercent: number | null;
  };
  flashcards: FlashcardStatsDto;
  practice: {
    totalQuestions: number;
    completedCount: number;
    pendingCount: number;
    accuracyPercent: number;
  };
  mockTests: {
    publishedCount: number;
    attemptsCount: number;
    bestPercentage: number | null;
    passedCount: number;
  };
}
