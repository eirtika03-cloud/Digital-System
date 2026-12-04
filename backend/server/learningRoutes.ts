import { Router, type Request, type Response } from 'express';
import { requireRole } from './auth';
import {
  DEFAULT_TENANT_ID,
  DbFlashcard,
  DbFlashcardDeck,
  DbMockTest,
  DbMockTestAttempt,
  DbMockTestOption,
  DbMockTestQuestion,
  DbMockTestResponse,
  DbPracticeQuestion,
  DbQuiz,
  DbQuizOption,
  DbQuizQuestion,
  getDb,
  recordAudit,
  withTransaction,
  type FocusLedgerDatabase,
} from './db';
import { writePrivateReportPdf } from './reports';
import type {
  FlashcardDeckDto,
  FlashcardDto,
  FlashcardRating,
  FlashcardStatsDto,
  LearningZoneSummaryDto,
  MockTestAttemptDto,
  MockTestQuestionReviewDto,
  MockTestRunnerPayloadDto,
  MockTestSummaryDto,
  PracticeDifficulty,
  PracticeExerciseType,
  PracticeQuestionDto,
  PracticeStatsDto,
  QuizAttemptDto,
  QuizQuestionResultDto,
  QuizResultDetailDto,
  QuizSummaryDto,
} from '../../shared/types';

function endOfTodayTimestamp(): number {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

function computeFlashcardStats(cards: DbFlashcard[]): FlashcardStatsDto {
  const endToday = endOfTodayTimestamp();
  const totalCards = cards.length;
  const pendingCards = cards.filter((c) => c.easeLevel === 'new').length;
  const difficultCards = cards.filter((c) => c.easeLevel === 'difficult').length;
  const learnedCards = cards.filter(
    (c) => c.easeLevel === 'easy' || c.easeLevel === 'medium'
  ).length;
  const dueTodayCount = cards.filter((c) => {
    const dueMs = Date.parse(c.nextReviewAt);
    return Number.isNaN(dueMs) || dueMs <= endToday;
  }).length;
  const progressPercent = totalCards > 0 ? Math.round((learnedCards / totalCards) * 100) : 0;
  return {
    totalCards,
    learnedCards,
    pendingCards,
    difficultCards,
    dueTodayCount,
    progressPercent,
  };
}

function computePracticeData(
  db: FocusLedgerDatabase,
  studentId: string,
  tenantId: string
): {
  questions: PracticeQuestionDto[];
  stats: PracticeStatsDto;
} {
  const categories = db.practiceCategories.filter((c) => c.tenantId === tenantId);
  const questionsRaw = db.practiceQuestions.filter((q) => q.tenantId === tenantId);
  const studentSubs = db.practiceSubmissions.filter(
    (s) => s.studentId === studentId && s.tenantId === tenantId
  );
  const studentResults = db.practiceResults.filter(
    (r) => r.studentId === studentId && r.tenantId === tenantId
  );

  const questions: PracticeQuestionDto[] = questionsRaw.map((q) => {
    const qSubs = studentSubs
      .filter((s) => s.questionId === q.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    const latestSub = qSubs[0] ?? null;
    const latestRes = latestSub
      ? studentResults.find((r) => r.submissionId === latestSub.id) ?? null
      : null;

    return {
      id: q.id,
      categoryId: q.categoryId,
      categoryName: q.categoryName,
      exerciseType: q.exerciseType,
      difficulty: q.difficulty,
      title: q.title,
      description: q.description,
      inputFormat: q.inputFormat,
      expectedOutput: q.expectedOutput,
      sampleInput: q.sampleInput,
      sampleOutput: q.sampleOutput,
      explanation: q.explanation,
      starterCode: q.starterCode,
      evaluationCriteria: q.evaluationCriteria,
      attemptCount: qSubs.length,
      latestResult:
        latestSub && latestRes
          ? {
              submissionId: latestSub.id,
              questionId: q.id,
              submittedCodeOrText: latestSub.submittedCodeOrText,
              submissionMode: latestSub.submissionMode,
              status: latestRes.status,
              scorePercent: latestRes.scorePercent,
              matchedCriteria: latestRes.matchedCriteria,
              missingCriteria: latestRes.missingCriteria,
              feedback: latestRes.feedback,
              evaluatedBy: latestRes.evaluatedBy,
              submittedAt: latestSub.submittedAt,
              evaluatedAt: latestRes.evaluatedAt,
            }
          : null,
    };
  });

  const attemptedQuestions = questions.filter((q) => q.attemptCount > 0);
  const completedQuestions = questions.filter((q) => q.latestResult?.status === 'Completed');
  const evaluatedResults = questions
    .map((q) => q.latestResult)
    .filter(
      (r): r is NonNullable<PracticeQuestionDto['latestResult']> =>
        Boolean(r && r.evaluatedBy !== 'manual-pending')
    );

  const accuracyPercent =
    evaluatedResults.length > 0
      ? Math.round(
          evaluatedResults.reduce((acc, r) => acc + r.scorePercent, 0) / evaluatedResults.length
        )
      : 0;

  const topicPerformance = categories.map((cat) => {
    const catQs = questions.filter((q) => q.categoryId === cat.id);
    const catAttempted = catQs.filter((q) => q.attemptCount > 0);
    const catCompleted = catQs.filter((q) => q.latestResult?.status === 'Completed');
    const catEval = catQs
      .map((q) => q.latestResult)
      .filter(
        (r): r is NonNullable<PracticeQuestionDto['latestResult']> =>
          Boolean(r && r.evaluatedBy !== 'manual-pending')
      );
    const catAcc =
      catEval.length > 0
        ? Math.round(catEval.reduce((acc, r) => acc + r.scorePercent, 0) / catEval.length)
        : 0;
    return {
      categoryId: cat.id,
      categoryName: cat.name,
      totalQuestions: catQs.length,
      attemptedCount: catAttempted.length,
      completedCount: catCompleted.length,
      accuracyPercent: catAcc,
    };
  });

  return {
    questions,
    stats: {
      totalQuestions: questions.length,
      attemptedCount: attemptedQuestions.length,
      completedCount: completedQuestions.length,
      pendingCount: Math.max(0, questions.length - completedQuestions.length),
      accuracyPercent,
      topicPerformance,
    },
  };
}

function finalizeMockTestAttemptInDraft(
  draft: FocusLedgerDatabase,
  attempt: DbMockTestAttempt,
  autoSubmit: boolean
): DbMockTestAttempt {
  if (attempt.status !== 'in_progress') return attempt;

  const test = draft.mockTests.find((t) => t.id === attempt.testId);
  const questions = draft.mockTestQuestions
    .filter((q) => q.testId === attempt.testId)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const options = draft.mockTestOptions.filter((o) => o.testId === attempt.testId);
  const responses = draft.mockTestResponses.filter(
    (r) => r.attemptId === attempt.id && r.studentId === attempt.studentId
  );

  const nowMs = Date.now();
  const startedMs = Date.parse(attempt.startedAt) || nowMs;
  const expiresMs = Date.parse(attempt.expiresAt) || nowMs;
  const expired = nowMs >= expiresMs;
  const effectiveEndMs = expired ? expiresMs : nowMs;
  const maxDurationSec = (test?.durationMinutes ?? 15) * 60;
  const timeTakenSeconds = Math.min(
    maxDurationSec,
    Math.max(1, Math.round((effectiveEndMs - startedMs) / 1000))
  );

  let correctAnswers = 0;
  let incorrectAnswers = 0;
  let unansweredCount = 0;
  let obtainedMarks = 0;

  for (const q of questions) {
    const qOpts = options.filter((o) => o.questionId === q.id);
    const correctOpt = qOpts.find((o) => o.isCorrect);
    let resp = responses.find((r) => r.questionId === q.id);

    if (!resp) {
      resp = {
        id: `mtres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: attempt.tenantId,
        studentId: attempt.studentId,
        attemptId: attempt.id,
        questionId: q.id,
        selectedOptionId: null,
        markedForReview: false,
        isCorrect: false,
        marksAwarded: 0,
        updatedAt: new Date().toISOString(),
      };
      draft.mockTestResponses.push(resp);
    }

    if (!resp.selectedOptionId) {
      unansweredCount += 1;
      resp.isCorrect = false;
      resp.marksAwarded = 0;
    } else if (correctOpt && resp.selectedOptionId === correctOpt.id) {
      correctAnswers += 1;
      resp.isCorrect = true;
      resp.marksAwarded = attempt.marksPerQuestion;
      obtainedMarks += attempt.marksPerQuestion;
    } else {
      incorrectAnswers += 1;
      resp.isCorrect = false;
      const deduction = attempt.negativeMarkingEnabled ? attempt.negativeMarksPerWrong : 0;
      resp.marksAwarded = deduction > 0 ? -deduction : 0;
      obtainedMarks -= deduction;
    }
  }

  const roundedMarks = Math.round(obtainedMarks * 100) / 100;
  const rawPct =
    attempt.totalMarks > 0 ? (roundedMarks / attempt.totalMarks) * 100 : 0;
  const percentage = Math.max(0, Math.round(rawPct * 100) / 100);

  attempt.status = autoSubmit || expired ? 'auto_submitted' : 'submitted';
  attempt.submittedAt = new Date(effectiveEndMs).toISOString();
  attempt.timeTakenSeconds = timeTakenSeconds;
  attempt.totalQuestions = questions.length;
  attempt.correctAnswers = correctAnswers;
  attempt.incorrectAnswers = incorrectAnswers;
  attempt.unansweredCount = unansweredCount;
  attempt.obtainedMarks = roundedMarks;
  attempt.percentage = percentage;
  attempt.passed = percentage >= attempt.passingPercentage;

  return attempt;
}

function buildMockRunnerPayload(
  db: FocusLedgerDatabase,
  attempt: DbMockTestAttempt
): MockTestRunnerPayloadDto {
  const questionsRaw = db.mockTestQuestions
    .filter((q) => q.testId === attempt.testId)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const optionsRaw = db.mockTestOptions.filter((o) => o.testId === attempt.testId);
  const responsesRaw = db.mockTestResponses.filter(
    (r) => r.attemptId === attempt.id && r.studentId === attempt.studentId
  );

  const isFinished = attempt.status !== 'in_progress';

  // SECURITY: Strip isCorrect and explanation while attempt is in_progress
  const questions = questionsRaw.map((q) => ({
    id: q.id,
    testId: q.testId,
    questionText: q.questionText,
    orderIndex: q.orderIndex,
    ...(isFinished ? { explanation: q.explanation } : {}),
    options: optionsRaw
      .filter((o) => o.questionId === q.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((o) => ({
        id: o.id,
        questionId: o.questionId,
        optionText: o.optionText,
        orderIndex: o.orderIndex,
        ...(isFinished ? { isCorrect: o.isCorrect } : {}),
      })),
  }));

  const responses = questionsRaw.map((q) => {
    const found = responsesRaw.find((r) => r.questionId === q.id);
    return {
      questionId: q.id,
      selectedOptionId: found?.selectedOptionId ?? null,
      markedForReview: found?.markedForReview ?? false,
    };
  });

  const review: MockTestQuestionReviewDto[] | undefined = isFinished
    ? questionsRaw.map((q) => {
        const qOpts = optionsRaw
          .filter((o) => o.questionId === q.id)
          .sort((a, b) => a.orderIndex - b.orderIndex);
        const correctOpt = qOpts.find((o) => o.isCorrect);
        const resp = responsesRaw.find((r) => r.questionId === q.id);
        return {
          questionId: q.id,
          questionText: q.questionText,
          options: qOpts.map((o) => ({
            id: o.id,
            optionText: o.optionText,
            isCorrect: o.isCorrect,
          })),
          selectedOptionId: resp?.selectedOptionId ?? null,
          correctOptionId: correctOpt?.id ?? '',
          markedForReview: resp?.markedForReview ?? false,
          isCorrect: Boolean(resp?.isCorrect),
          marksAwarded: resp?.marksAwarded ?? 0,
          explanation: q.explanation,
        };
      })
    : undefined;

  const attemptDto: MockTestAttemptDto = {
    id: attempt.id,
    testId: attempt.testId,
    testTitle: attempt.testTitle,
    category: attempt.category,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    submittedAt: attempt.submittedAt,
    timeTakenSeconds: attempt.timeTakenSeconds,
    totalQuestions: attempt.totalQuestions,
    correctAnswers: attempt.correctAnswers,
    incorrectAnswers: attempt.incorrectAnswers,
    unansweredCount: attempt.unansweredCount,
    obtainedMarks: attempt.obtainedMarks,
    totalMarks: attempt.totalMarks,
    percentage: attempt.percentage,
    passed: attempt.passed,
    passingPercentage: attempt.passingPercentage,
    negativeMarkingEnabled: attempt.negativeMarkingEnabled,
    negativeMarksPerWrong: attempt.negativeMarksPerWrong,
    marksPerQuestion: attempt.marksPerQuestion,
    allowRetake: attempt.allowRetake,
  };

  return {
    attempt: attemptDto,
    serverNowIso: new Date().toISOString(),
    questions,
    responses,
    review,
  };
}

function buildQuizResultDetail(
  db: FocusLedgerDatabase,
  attempt: QuizAttemptDto & { studentId?: string }
): QuizResultDetailDto {
  const questions = db.quizQuestions
    .filter((q) => q.quizId === attempt.quizId)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const options = db.quizOptions.filter((o) => o.quizId === attempt.quizId);
  const responses = db.quizResponses.filter((r) => r.attemptId === attempt.id);

  const breakdown: QuizQuestionResultDto[] = questions.map((q) => {
    const qOpts = options
      .filter((o) => o.questionId === q.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const correctOpt = qOpts.find((o) => o.isCorrect);
    const resp = responses.find((r) => r.questionId === q.id);
    return {
      questionId: q.id,
      questionText: q.questionText,
      options: qOpts.map((o) => ({
        id: o.id,
        optionText: o.optionText,
        isCorrect: o.isCorrect,
      })),
      selectedOptionId: resp?.selectedOptionId ?? null,
      correctOptionId: correctOpt?.id ?? '',
      isCorrect: Boolean(resp?.isCorrect),
      explanation: q.explanation,
    };
  });

  return {
    attempt: {
      id: attempt.id,
      quizId: attempt.quizId,
      quizTitle: attempt.quizTitle,
      category: attempt.category,
      totalQuestions: attempt.totalQuestions,
      correctAnswers: attempt.correctAnswers,
      incorrectAnswers: attempt.incorrectAnswers,
      unansweredCount: attempt.unansweredCount,
      scorePercent: attempt.scorePercent,
      performanceStatus: attempt.performanceStatus,
      submittedAt: attempt.submittedAt,
    },
    breakdown,
  };
}

export function createLearningRouter(): Router {
  const router = Router();
  const requireStudent = requireRole('student');
  const requireAdmin = requireRole('admin');

  /* ================================================================
   * DASHBOARD LEARNING ZONE SUMMARY
   * ================================================================ */
  router.get('/learning/summary', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const db = getDb();

    const quizzes = db.quizzes.filter((q) => q.tenantId === tenantId);
    const quizAttempts = db.quizAttempts.filter(
      (a) => a.studentId === studentId && a.tenantId === tenantId
    );
    const avgQuiz =
      quizAttempts.length > 0
        ? Math.round(
            quizAttempts.reduce((acc, a) => acc + a.scorePercent, 0) / quizAttempts.length
          )
        : null;

    const studentCards = db.flashcards.filter(
      (c) => c.studentId === studentId && c.tenantId === tenantId
    );
    const flashStats = computeFlashcardStats(studentCards);

    const practice = computePracticeData(db, studentId, tenantId);

    const publishedTests = db.mockTests.filter(
      (t) => t.tenantId === tenantId && t.isPublished
    );
    const submittedMocks = db.mockTestAttempts.filter(
      (a) => a.studentId === studentId && a.tenantId === tenantId && a.status !== 'in_progress'
    );
    const bestMock =
      submittedMocks.length > 0
        ? Math.max(...submittedMocks.map((a) => a.percentage))
        : null;

    const summary: LearningZoneSummaryDto = {
      quizzes: {
        availableCount: quizzes.length,
        attemptsCount: quizAttempts.length,
        averageScorePercent: avgQuiz,
      },
      flashcards: flashStats,
      practice: {
        totalQuestions: practice.stats.totalQuestions,
        completedCount: practice.stats.completedCount,
        pendingCount: practice.stats.pendingCount,
        accuracyPercent: practice.stats.accuracyPercent,
      },
      mockTests: {
        publishedCount: publishedTests.length,
        attemptsCount: submittedMocks.length,
        bestPercentage: bestMock,
        passedCount: submittedMocks.filter((a) => a.passed).length,
      },
    };

    res.json(summary);
  });

  /* ================================================================
   * MODULE 1: INTERACTIVE QUIZ SYSTEM
   * ================================================================ */
  router.get('/quizzes', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const db = getDb();

    const attempts = db.quizAttempts
      .filter((a) => a.studentId === studentId && a.tenantId === tenantId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    const quizzes: QuizSummaryDto[] = db.quizzes
      .filter((q) => q.tenantId === tenantId)
      .map((q) => {
        const qCount = db.quizQuestions.filter((qq) => qq.quizId === q.id).length;
        const qAtts = attempts.filter((a) => a.quizId === q.id);
        return {
          id: q.id,
          title: q.title,
          category: q.category,
          topic: q.topic,
          description: q.description,
          questionCount: qCount,
          attemptCount: qAtts.length,
          bestScorePercent:
            qAtts.length > 0 ? Math.max(...qAtts.map((a) => a.scorePercent)) : null,
          lastAttemptAt: qAtts[0]?.submittedAt ?? null,
        };
      });

    res.json({
      quizzes,
      history: attempts.map((a) => ({
        id: a.id,
        quizId: a.quizId,
        quizTitle: a.quizTitle,
        category: a.category,
        totalQuestions: a.totalQuestions,
        correctAnswers: a.correctAnswers,
        incorrectAnswers: a.incorrectAnswers,
        unansweredCount: a.unansweredCount,
        scorePercent: a.scorePercent,
        performanceStatus: a.performanceStatus,
        submittedAt: a.submittedAt,
      })),
    });
  });

  router.get('/quizzes/:id', requireStudent, (req: Request, res: Response) => {
    const tenantId = req.session!.tenantId;
    const db = getDb();
    const quiz = db.quizzes.find((q) => q.id === req.params.id && q.tenantId === tenantId);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    // SECURITY: Do not send isCorrect or explanation before submission
    const questions = db.quizQuestions
      .filter((qq) => qq.quizId === quiz.id)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((qq) => ({
        id: qq.id,
        quizId: qq.quizId,
        questionText: qq.questionText,
        orderIndex: qq.orderIndex,
        options: db.quizOptions
          .filter((o) => o.questionId === qq.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((o) => ({
            id: o.id,
            questionId: o.questionId,
            optionText: o.optionText,
            orderIndex: o.orderIndex,
          })),
      }));

    res.json({ quiz, questions });
  });

  router.post('/quizzes/:id/submit', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const quizId = req.params.id;
    const rawAnswers =
      req.body?.answers && typeof req.body.answers === 'object'
        ? (req.body.answers as Record<string, string | null>)
        : {};
    const startedAt =
      typeof req.body?.startedAt === 'string' && req.body.startedAt
        ? req.body.startedAt
        : new Date().toISOString();

    const db = getDb();
    const quiz = db.quizzes.find((q) => q.id === quizId && q.tenantId === tenantId);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const questions = db.quizQuestions
      .filter((qq) => qq.quizId === quiz.id)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    if (questions.length === 0) {
      res.status(400).json({ error: 'Quiz has no questions.' });
      return;
    }

    const resultDetail = withTransaction((draft) => {
      const attemptId = `qatt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();

      let correctAnswers = 0;
      let incorrectAnswers = 0;
      let unansweredCount = 0;

      for (const q of questions) {
        const qOpts = draft.quizOptions.filter((o) => o.questionId === q.id);
        const chosenRaw = rawAnswers[q.id];
        const validOption =
          typeof chosenRaw === 'string'
            ? qOpts.find((o) => o.id === chosenRaw) ?? null
            : null;
        const isCorrect = Boolean(validOption?.isCorrect);

        if (!validOption) {
          unansweredCount += 1;
        } else if (isCorrect) {
          correctAnswers += 1;
        } else {
          incorrectAnswers += 1;
        }

        draft.quizResponses.push({
          id: `qres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          attemptId,
          questionId: q.id,
          selectedOptionId: validOption?.id ?? null,
          isCorrect,
        });
      }

      const totalQuestions = questions.length;
      const scorePercent =
        Math.round(((correctAnswers / totalQuestions) * 100) * 100) / 100;
      const performanceStatus =
        scorePercent >= 85
          ? 'Excellent'
          : scorePercent >= 70
          ? 'Strong'
          : scorePercent >= 50
          ? 'Needs Review'
          : 'Needs Practice';

      const attempt = {
        id: attemptId,
        tenantId,
        studentId,
        quizId: quiz.id,
        quizTitle: quiz.title,
        category: quiz.category,
        totalQuestions,
        correctAnswers,
        incorrectAnswers,
        unansweredCount,
        scorePercent,
        performanceStatus,
        startedAt,
        submittedAt: nowIso,
      };
      draft.quizAttempts.unshift(attempt);
      return buildQuizResultDetail(draft, attempt);
    });

    res.status(201).json(resultDetail);
  });

  router.get('/quizzes/attempts/:attemptId', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const db = getDb();
    const attempt = db.quizAttempts.find(
      (a) =>
        a.id === req.params.attemptId &&
        a.studentId === studentId &&
        a.tenantId === tenantId
    );
    if (!attempt) {
      res.status(404).json({ error: 'Quiz attempt not found.' });
      return;
    }
    res.json(buildQuizResultDetail(db, attempt));
  });

  /* ================================================================
   * MODULE 2: SMART FLASHCARDS (Spaced Repetition)
   * ================================================================ */
  router.get('/flashcards', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const db = getDb();
    const endToday = endOfTodayTimestamp();

    const personalDecks = db.flashcardDecks.filter(
      (d) => d.studentId === studentId && d.tenantId === tenantId && !d.isTemplate
    );
    const templateDecks = db.flashcardDecks.filter(
      (d) => d.tenantId === tenantId && d.isTemplate
    );
    const personalCards = db.flashcards.filter(
      (c) => c.studentId === studentId && c.tenantId === tenantId
    );

    const mapDeck = (d: DbFlashcardDeck, cardsSource: DbFlashcard[]): FlashcardDeckDto => {
      const dCards = cardsSource.filter((c) => c.deckId === d.id);
      return {
        id: d.id,
        title: d.title,
        subject: d.subject,
        description: d.description,
        isTemplate: d.isTemplate,
        cardCount: dCards.length,
        dueCount: dCards.filter((c) => {
          const ms = Date.parse(c.nextReviewAt);
          return Number.isNaN(ms) || ms <= endToday;
        }).length,
        learnedCount: dCards.filter(
          (c) => c.easeLevel === 'easy' || c.easeLevel === 'medium'
        ).length,
        createdAt: d.createdAt,
      };
    };

    const cardsDto: FlashcardDto[] = personalCards.map((c) => {
      const deck = personalDecks.find((d) => d.id === c.deckId);
      const dueMs = Date.parse(c.nextReviewAt);
      return {
        id: c.id,
        deckId: c.deckId,
        deckTitle: deck?.title ?? c.subject,
        title: c.title,
        subject: c.subject,
        topic: c.topic,
        frontQuestion: c.frontQuestion,
        backAnswer: c.backAnswer,
        easeLevel: c.easeLevel,
        intervalDays: c.intervalDays,
        repetitions: c.repetitions,
        nextReviewAt: c.nextReviewAt,
        lastReviewedAt: c.lastReviewedAt,
        isDueToday: Number.isNaN(dueMs) || dueMs <= endToday,
      };
    });

    const templateDecksDto: FlashcardDeckDto[] = templateDecks.map((d) =>
      mapDeck(
        d,
        db.flashcards.filter((c) => c.deckId === d.id && c.tenantId === tenantId)
      )
    );

    res.json({
      decks: personalDecks.map((d) => mapDeck(d, personalCards)),
      templateDecks: templateDecksDto,
      cards: cardsDto,
      stats: computeFlashcardStats(personalCards),
    });
  });

  router.post('/flashcards/decks', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!title || title.length > 100 || !subject || subject.length > 80) {
      res.status(400).json({ error: 'Collection title and subject are required.' });
      return;
    }

    const deck = withTransaction((draft) => {
      const now = new Date().toISOString();
      const created: DbFlashcardDeck = {
        id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId,
        studentId,
        title,
        subject,
        description: description.slice(0, 240),
        isTemplate: false,
        createdAt: now,
        updatedAt: now,
      };
      draft.flashcardDecks.unshift(created);
      return created;
    });

    res.status(201).json({ deck });
  });

  router.delete('/flashcards/decks/:id', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const deckId = req.params.id;

    try {
      withTransaction((draft) => {
        const idx = draft.flashcardDecks.findIndex(
          (d) =>
            d.id === deckId &&
            d.studentId === studentId &&
            d.tenantId === tenantId &&
            !d.isTemplate
        );
        if (idx === -1) throw new Error('NOT_FOUND');
        draft.flashcardDecks.splice(idx, 1);
        draft.flashcards = draft.flashcards.filter(
          (c) => !(c.deckId === deckId && c.studentId === studentId)
        );
        draft.flashcardReviews = draft.flashcardReviews.filter(
          (r) => !(r.deckId === deckId && r.studentId === studentId)
        );
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'Collection not found.' });
    }
  });

  router.post(
    '/flashcards/templates/:deckId/import',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const templateId = req.params.deckId;

      try {
        const importedDeck = withTransaction((draft) => {
          const tpl = draft.flashcardDecks.find(
            (d) => d.id === templateId && d.tenantId === tenantId && d.isTemplate
          );
          if (!tpl) throw new Error('NOT_FOUND');

          const now = new Date().toISOString();
          const newDeckId = `deck-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          const newDeck: DbFlashcardDeck = {
            id: newDeckId,
            tenantId,
            studentId,
            title: tpl.title,
            subject: tpl.subject,
            description: tpl.description,
            isTemplate: false,
            createdAt: now,
            updatedAt: now,
          };
          draft.flashcardDecks.unshift(newDeck);

          const tplCards = draft.flashcards.filter(
            (c) => c.deckId === tpl.id && c.tenantId === tenantId
          );
          for (const tc of tplCards) {
            draft.flashcards.push({
              id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              tenantId,
              studentId,
              deckId: newDeckId,
              title: tc.title,
              subject: tc.subject,
              topic: tc.topic,
              frontQuestion: tc.frontQuestion,
              backAnswer: tc.backAnswer,
              easeLevel: 'new',
              intervalDays: 0,
              repetitions: 0,
              nextReviewAt: now,
              lastReviewedAt: null,
              createdAt: now,
              updatedAt: now,
            });
          }
          return newDeck;
        });
        res.status(201).json({ deck: importedDeck });
      } catch {
        res.status(404).json({ error: 'Template deck not found.' });
      }
    }
  );

  router.post('/flashcards/cards', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const deckId = typeof req.body?.deckId === 'string' ? req.body.deckId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const frontQuestion =
      typeof req.body?.frontQuestion === 'string' ? req.body.frontQuestion.trim() : '';
    const backAnswer =
      typeof req.body?.backAnswer === 'string' ? req.body.backAnswer.trim() : '';

    if (!title || !subject || !topic || !frontQuestion || !backAnswer) {
      res.status(400).json({
        error: 'Title, subject, topic, question, and answer are all required.',
      });
      return;
    }

    try {
      const card = withTransaction((draft) => {
        let targetDeck = draft.flashcardDecks.find(
          (d) =>
            d.id === deckId &&
            d.studentId === studentId &&
            d.tenantId === tenantId &&
            !d.isTemplate
        );
        const now = new Date().toISOString();

        if (!targetDeck) {
          targetDeck = draft.flashcardDecks.find(
            (d) => d.studentId === studentId && d.tenantId === tenantId && !d.isTemplate
          );
        }
        if (!targetDeck) {
          targetDeck = {
            id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            tenantId,
            studentId,
            title: `${subject} Collection`,
            subject,
            description: 'Personal flashcard collection',
            isTemplate: false,
            createdAt: now,
            updatedAt: now,
          };
          draft.flashcardDecks.unshift(targetDeck);
        }

        const created: DbFlashcard = {
          id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          deckId: targetDeck.id,
          title: title.slice(0, 120),
          subject: subject.slice(0, 80),
          topic: topic.slice(0, 80),
          frontQuestion: frontQuestion.slice(0, 1000),
          backAnswer: backAnswer.slice(0, 2000),
          easeLevel: 'new',
          intervalDays: 0,
          repetitions: 0,
          nextReviewAt: now,
          lastReviewedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        draft.flashcards.unshift(created);
        return created;
      });
      res.status(201).json({ card });
    } catch {
      res.status(400).json({ error: 'Unable to create flashcard.' });
    }
  });

  router.patch('/flashcards/cards/:id', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const cardId = req.params.id;

    try {
      const updated = withTransaction((draft) => {
        const card = draft.flashcards.find(
          (c) => c.id === cardId && c.studentId === studentId && c.tenantId === tenantId
        );
        if (!card) throw new Error('NOT_FOUND');

        if (typeof req.body?.deckId === 'string' && req.body.deckId.trim()) {
          const deck = draft.flashcardDecks.find(
            (d) =>
              d.id === req.body.deckId.trim() &&
              d.studentId === studentId &&
              d.tenantId === tenantId &&
              !d.isTemplate
          );
          if (deck) card.deckId = deck.id;
        }
        if (typeof req.body?.title === 'string' && req.body.title.trim()) {
          card.title = req.body.title.trim().slice(0, 120);
        }
        if (typeof req.body?.subject === 'string' && req.body.subject.trim()) {
          card.subject = req.body.subject.trim().slice(0, 80);
        }
        if (typeof req.body?.topic === 'string' && req.body.topic.trim()) {
          card.topic = req.body.topic.trim().slice(0, 80);
        }
        if (typeof req.body?.frontQuestion === 'string' && req.body.frontQuestion.trim()) {
          card.frontQuestion = req.body.frontQuestion.trim().slice(0, 1000);
        }
        if (typeof req.body?.backAnswer === 'string' && req.body.backAnswer.trim()) {
          card.backAnswer = req.body.backAnswer.trim().slice(0, 2000);
        }
        card.updatedAt = new Date().toISOString();
        return card;
      });
      res.json({ card: updated });
    } catch {
      res.status(404).json({ error: 'Flashcard not found.' });
    }
  });

  router.delete('/flashcards/cards/:id', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const cardId = req.params.id;

    try {
      withTransaction((draft) => {
        const idx = draft.flashcards.findIndex(
          (c) => c.id === cardId && c.studentId === studentId && c.tenantId === tenantId
        );
        if (idx === -1) throw new Error('NOT_FOUND');
        draft.flashcards.splice(idx, 1);
        draft.flashcardReviews = draft.flashcardReviews.filter(
          (r) => !(r.cardId === cardId && r.studentId === studentId)
        );
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'Flashcard not found.' });
    }
  });

  router.post(
    '/flashcards/cards/:id/review',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const cardId = req.params.id;
      const rating = req.body?.rating as FlashcardRating;

      if (rating !== 'easy' && rating !== 'medium' && rating !== 'difficult') {
        res.status(400).json({ error: 'Rating must be easy, medium, or difficult.' });
        return;
      }

      const scheduledDays = rating === 'difficult' ? 1 : rating === 'medium' ? 3 : 7;

      try {
        const result = withTransaction((draft) => {
          const card = draft.flashcards.find(
            (c) => c.id === cardId && c.studentId === studentId && c.tenantId === tenantId
          );
          if (!card) throw new Error('NOT_FOUND');

          const now = new Date();
          const nextDate = new Date(
            now.getTime() + scheduledDays * 24 * 60 * 60 * 1000
          );
          const nowIso = now.toISOString();
          const nextIso = nextDate.toISOString();

          card.easeLevel = rating;
          card.intervalDays = scheduledDays;
          card.repetitions += 1;
          card.lastReviewedAt = nowIso;
          card.nextReviewAt = nextIso;
          card.updatedAt = nowIso;

          draft.flashcardReviews.unshift({
            id: `fcr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenantId,
            studentId,
            cardId: card.id,
            deckId: card.deckId,
            rating,
            scheduledDays,
            reviewedAt: nowIso,
            nextReviewAt: nextIso,
          });

          return { card, scheduledDays };
        });

        res.json(result);
      } catch {
        res.status(404).json({ error: 'Flashcard not found.' });
      }
    }
  );

  /* ================================================================
   * MODULE 3: PRACTICE ARENA (Safe Manual Code Mode + Theory Rubric)
   * ================================================================ */
  router.get('/practice', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const db = getDb();

    const categories = db.practiceCategories.filter((c) => c.tenantId === tenantId);
    const { questions, stats } = computePracticeData(db, studentId, tenantId);

    const history = db.practiceSubmissions
      .filter((s) => s.studentId === studentId && s.tenantId === tenantId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 30)
      .map((s) => {
        const q = db.practiceQuestions.find((qq) => qq.id === s.questionId);
        const r = db.practiceResults.find((rr) => rr.submissionId === s.id);
        return {
          submissionId: s.id,
          questionId: s.questionId,
          questionTitle: q?.title ?? 'Practice Exercise',
          categoryName: q?.categoryName ?? '',
          exerciseType: s.exerciseType,
          submissionMode: s.submissionMode,
          status: r?.status ?? 'Pending Review',
          scorePercent: r?.scorePercent ?? 0,
          feedback: r?.feedback ?? '',
          submittedAt: s.submittedAt,
        };
      });

    res.json({ categories, questions, stats, history });
  });

  router.post(
    '/practice/questions/:id/submit',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const questionId = req.params.id;
      const answer =
        typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';

      if (answer.length < 10) {
        res.status(400).json({
          error: 'Please write a complete solution or response (at least 10 characters).',
        });
        return;
      }

      const db = getDb();
      const question = db.practiceQuestions.find(
        (q) => q.id === questionId && q.tenantId === tenantId
      );
      if (!question) {
        res.status(404).json({ error: 'Practice question not found.' });
        return;
      }

      const outcome = withTransaction((draft) => {
        const nowIso = new Date().toISOString();
        const submissionId = `psub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        if (question.exerciseType === 'programming') {
          // SECURITY: Never execute arbitrary student-submitted code on the main server.
          // No external sandbox is configured, so save cleanly under manual evaluation mode.
          const codeText = answer.slice(0, 12000);
          draft.practiceSubmissions.unshift({
            id: submissionId,
            tenantId,
            studentId,
            questionId: question.id,
            exerciseType: 'programming',
            submittedCodeOrText: codeText,
            submissionMode: 'manual-code-review',
            submittedAt: nowIso,
          });

          const resultRecord = {
            id: `pres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenantId,
            studentId,
            submissionId,
            questionId: question.id,
            status: 'Pending Review' as const,
            scorePercent: 0,
            matchedCriteria: [],
            missingCriteria: question.evaluationCriteria,
            feedback:
              'Saved in Code-Writing & Manual Evaluation Mode. No local code execution sandbox is active, so arbitrary code is not executed on the server; an instructor can review and mark this submission in the Admin Portal.',
            evaluatedBy: 'manual-pending' as const,
            evaluatedAt: nowIso,
          };
          draft.practiceResults.unshift(resultRecord);
          return {
            submissionId,
            questionId: question.id,
            submittedCodeOrText: codeText,
            submissionMode: 'manual-code-review' as const,
            status: resultRecord.status,
            scorePercent: resultRecord.scorePercent,
            matchedCriteria: resultRecord.matchedCriteria,
            missingCriteria: resultRecord.missingCriteria,
            feedback: resultRecord.feedback,
            evaluatedBy: resultRecord.evaluatedBy,
            submittedAt: nowIso,
            evaluatedAt: resultRecord.evaluatedAt,
          };
        }

        // Theory exercise: evaluate strictly against configured rubric criteria & keywords
        const lowerAnswer = answer.toLowerCase();
        const criteria = question.evaluationCriteria;
        const matchedCriteria: string[] = [];
        const missingCriteria: string[] = [];

        criteria.forEach((criterion, idx) => {
          const criterionWords = criterion
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 4);
          const keywordAtIdx = question.keywords[idx]?.toLowerCase();
          const hasCriterionWord = criterionWords.some((w) => lowerAnswer.includes(w));
          const hasKeyword = keywordAtIdx ? lowerAnswer.includes(keywordAtIdx) : false;

          if (hasCriterionWord || hasKeyword) {
            matchedCriteria.push(criterion);
          } else {
            missingCriteria.push(criterion);
          }
        });

        const totalCrit = Math.max(1, criteria.length);
        const scorePercent = Math.round((matchedCriteria.length / totalCrit) * 100);
        const status =
          scorePercent >= 70 ? ('Completed' as const) : ('Needs Improvement' as const);
        const theoryText = answer.slice(0, 12000);

        draft.practiceSubmissions.unshift({
          id: submissionId,
          tenantId,
          studentId,
          questionId: question.id,
          exerciseType: 'theory',
          submittedCodeOrText: theoryText,
          submissionMode: 'criteria-check',
          submittedAt: nowIso,
        });

        const resultRecord = {
          id: `pres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          submissionId,
          questionId: question.id,
          status,
          scorePercent,
          matchedCriteria,
          missingCriteria,
          feedback:
            status === 'Completed'
              ? `Addressed ${matchedCriteria.length} of ${criteria.length} rubric criteria (${scorePercent}%).`
              : `Addressed ${matchedCriteria.length} of ${criteria.length} rubric criteria. Expand on the missing criteria and resubmit.`,
          evaluatedBy: 'criteria-engine' as const,
          evaluatedAt: nowIso,
        };
        draft.practiceResults.unshift(resultRecord);
        return {
          submissionId,
          questionId: question.id,
          submittedCodeOrText: theoryText,
          submissionMode: 'criteria-check' as const,
          status: resultRecord.status,
          scorePercent: resultRecord.scorePercent,
          matchedCriteria: resultRecord.matchedCriteria,
          missingCriteria: resultRecord.missingCriteria,
          feedback: resultRecord.feedback,
          evaluatedBy: resultRecord.evaluatedBy,
          submittedAt: nowIso,
          evaluatedAt: resultRecord.evaluatedAt,
        };
      });

      const refreshed = computePracticeData(getDb(), studentId, tenantId);
      res.status(201).json({
        result: outcome,
        questions: refreshed.questions,
        stats: refreshed.stats,
      });
    }
  );

  /* ================================================================
   * MODULE 4: MOCK TEST CENTRE (Server-Timed & Server-Graded)
   * ================================================================ */
  router.get('/mock-tests', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;

    // Auto-finalize any expired in_progress attempts for this student
    withTransaction((draft) => {
      const nowMs = Date.now();
      for (const att of draft.mockTestAttempts) {
        if (
          att.studentId === studentId &&
          att.tenantId === tenantId &&
          att.status === 'in_progress' &&
          nowMs >= Date.parse(att.expiresAt)
        ) {
          finalizeMockTestAttemptInDraft(draft, att, true);
        }
      }
    });

    const db = getDb();
    const studentAttempts = db.mockTestAttempts
      .filter((a) => a.studentId === studentId && a.tenantId === tenantId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

    const tests: MockTestSummaryDto[] = db.mockTests
      .filter((t) => t.tenantId === tenantId && t.isPublished)
      .map((t) => {
        const qCount = db.mockTestQuestions.filter((q) => q.testId === t.id).length;
        const myAtts = studentAttempts.filter((a) => a.testId === t.id);
        const activeAtt = myAtts.find((a) => a.status === 'in_progress');
        const finished = myAtts.filter((a) => a.status !== 'in_progress');
        return {
          id: t.id,
          title: t.title,
          description: t.description,
          category: t.category,
          durationMinutes: t.durationMinutes,
          questionCount: qCount,
          marksPerQuestion: t.marksPerQuestion,
          totalMarks: t.totalMarks,
          passingPercentage: t.passingPercentage,
          negativeMarkingEnabled: t.negativeMarkingEnabled,
          negativeMarksPerWrong: t.negativeMarksPerWrong,
          allowRetake: t.allowRetake,
          isPublished: t.isPublished,
          activeAttemptId: activeAtt?.id ?? null,
          attemptCount: finished.length,
          bestPercentage:
            finished.length > 0 ? Math.max(...finished.map((a) => a.percentage)) : null,
        };
      });

    const history: MockTestAttemptDto[] = studentAttempts
      .filter((a) => a.status !== 'in_progress')
      .map((a) => ({
        id: a.id,
        testId: a.testId,
        testTitle: a.testTitle,
        category: a.category,
        status: a.status,
        startedAt: a.startedAt,
        expiresAt: a.expiresAt,
        submittedAt: a.submittedAt,
        timeTakenSeconds: a.timeTakenSeconds,
        totalQuestions: a.totalQuestions,
        correctAnswers: a.correctAnswers,
        incorrectAnswers: a.incorrectAnswers,
        unansweredCount: a.unansweredCount,
        obtainedMarks: a.obtainedMarks,
        totalMarks: a.totalMarks,
        percentage: a.percentage,
        passed: a.passed,
        passingPercentage: a.passingPercentage,
        negativeMarkingEnabled: a.negativeMarkingEnabled,
        negativeMarksPerWrong: a.negativeMarksPerWrong,
        marksPerQuestion: a.marksPerQuestion,
        allowRetake: a.allowRetake,
      }));

    res.json({ tests, history });
  });

  router.post('/mock-tests/:id/start', requireStudent, (req: Request, res: Response) => {
    const studentId = req.session!.userId;
    const tenantId = req.session!.tenantId;
    const testId = req.params.id;

    const db = getDb();
    const test = db.mockTests.find(
      (t) => t.id === testId && t.tenantId === tenantId && t.isPublished
    );
    if (!test) {
      res.status(404).json({ error: 'Mock test not found.' });
      return;
    }

    const qCount = db.mockTestQuestions.filter((q) => q.testId === test.id).length;
    if (qCount === 0) {
      res.status(400).json({ error: 'This mock test has no questions configured.' });
      return;
    }

    try {
      const payload = withTransaction((draft) => {
        const nowMs = Date.now();
        // Finalize any expired in-progress attempt first
        const existingActive = draft.mockTestAttempts.find(
          (a) =>
            a.testId === test.id &&
            a.studentId === studentId &&
            a.tenantId === tenantId &&
            a.status === 'in_progress'
        );
        if (existingActive) {
          if (nowMs >= Date.parse(existingActive.expiresAt)) {
            finalizeMockTestAttemptInDraft(draft, existingActive, true);
          } else {
            return buildMockRunnerPayload(draft, existingActive);
          }
        }

        const alreadySubmitted = draft.mockTestAttempts.some(
          (a) =>
            a.testId === test.id &&
            a.studentId === studentId &&
            a.tenantId === tenantId &&
            a.status !== 'in_progress'
        );
        if (alreadySubmitted && !test.allowRetake) {
          throw new Error('RETAKE_DISABLED');
        }

        const startedIso = new Date(nowMs).toISOString();
        const expiresIso = new Date(
          nowMs + test.durationMinutes * 60 * 1000
        ).toISOString();

        const attempt: DbMockTestAttempt = {
          id: `mtatt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          testId: test.id,
          testTitle: test.title,
          category: test.category,
          status: 'in_progress',
          startedAt: startedIso,
          expiresAt: expiresIso,
          submittedAt: null,
          timeTakenSeconds: 0,
          totalQuestions: qCount,
          correctAnswers: 0,
          incorrectAnswers: 0,
          unansweredCount: qCount,
          obtainedMarks: 0,
          totalMarks: test.totalMarks,
          percentage: 0,
          passed: false,
          passingPercentage: test.passingPercentage,
          negativeMarkingEnabled: test.negativeMarkingEnabled,
          negativeMarksPerWrong: test.negativeMarksPerWrong,
          marksPerQuestion: test.marksPerQuestion,
          allowRetake: test.allowRetake,
        };
        draft.mockTestAttempts.unshift(attempt);
        return buildMockRunnerPayload(draft, attempt);
      });

      res.status(201).json(payload);
    } catch (err) {
      if (err instanceof Error && err.message === 'RETAKE_DISABLED') {
        res.status(409).json({ error: 'Retake is not permitted for this mock test.' });
        return;
      }
      res.status(400).json({ error: 'Unable to start mock test.' });
    }
  });

  router.get(
    '/mock-tests/attempts/:attemptId',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const attemptId = req.params.attemptId;

      try {
        const payload = withTransaction((draft) => {
          const attempt = draft.mockTestAttempts.find(
            (a) =>
              a.id === attemptId && a.studentId === studentId && a.tenantId === tenantId
          );
          if (!attempt) throw new Error('NOT_FOUND');

          if (
            attempt.status === 'in_progress' &&
            Date.now() >= Date.parse(attempt.expiresAt)
          ) {
            finalizeMockTestAttemptInDraft(draft, attempt, true);
          }

          return buildMockRunnerPayload(draft, attempt);
        });
        res.json(payload);
      } catch {
        res.status(404).json({ error: 'Mock test attempt not found.' });
      }
    }
  );

  router.put(
    '/mock-tests/attempts/:attemptId/answer',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const attemptId = req.params.attemptId;
      const questionId =
        typeof req.body?.questionId === 'string' ? req.body.questionId : '';
      const selectedOptionId =
        typeof req.body?.selectedOptionId === 'string' && req.body.selectedOptionId
          ? req.body.selectedOptionId
          : null;
      const markedForReview = Boolean(req.body?.markedForReview);

      try {
        const result = withTransaction((draft) => {
          const attempt = draft.mockTestAttempts.find(
            (a) =>
              a.id === attemptId && a.studentId === studentId && a.tenantId === tenantId
          );
          if (!attempt) throw new Error('NOT_FOUND');

          if (attempt.status !== 'in_progress') {
            return {
              autoSubmitted: true,
              payload: buildMockRunnerPayload(draft, attempt),
            };
          }

          if (Date.now() >= Date.parse(attempt.expiresAt)) {
            finalizeMockTestAttemptInDraft(draft, attempt, true);
            return {
              autoSubmitted: true,
              payload: buildMockRunnerPayload(draft, attempt),
            };
          }

          const question = draft.mockTestQuestions.find(
            (q) => q.id === questionId && q.testId === attempt.testId
          );
          if (!question) throw new Error('INVALID_QUESTION');

          const validOption = selectedOptionId
            ? draft.mockTestOptions.find(
                (o) =>
                  o.id === selectedOptionId &&
                  o.questionId === question.id &&
                  o.testId === attempt.testId
              ) ?? null
            : null;

          const existing = draft.mockTestResponses.find(
            (r) =>
              r.attemptId === attempt.id &&
              r.questionId === question.id &&
              r.studentId === studentId
          );
          const nowIso = new Date().toISOString();
          if (existing) {
            existing.selectedOptionId = validOption?.id ?? null;
            existing.markedForReview = markedForReview;
            existing.updatedAt = nowIso;
          } else {
            draft.mockTestResponses.push({
              id: `mtres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              tenantId,
              studentId,
              attemptId: attempt.id,
              questionId: question.id,
              selectedOptionId: validOption?.id ?? null,
              markedForReview,
              isCorrect: null,
              marksAwarded: 0,
              updatedAt: nowIso,
            });
          }

          return {
            autoSubmitted: false,
            savedAt: nowIso,
          };
        });

        res.json(result);
      } catch (err) {
        if (err instanceof Error && err.message === 'INVALID_QUESTION') {
          res.status(400).json({ error: 'Invalid question for this test.' });
          return;
        }
        res.status(404).json({ error: 'Mock test attempt not found.' });
      }
    }
  );

  router.post(
    '/mock-tests/attempts/:attemptId/submit',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const attemptId = req.params.attemptId;
      const autoSubmit = Boolean(req.body?.autoSubmit);

      try {
        const payload = withTransaction((draft) => {
          const attempt = draft.mockTestAttempts.find(
            (a) =>
              a.id === attemptId && a.studentId === studentId && a.tenantId === tenantId
          );
          if (!attempt) throw new Error('NOT_FOUND');

          finalizeMockTestAttemptInDraft(draft, attempt, autoSubmit);
          return buildMockRunnerPayload(draft, attempt);
        });
        res.json(payload);
      } catch {
        res.status(404).json({ error: 'Mock test attempt not found.' });
      }
    }
  );

  router.post(
    '/mock-tests/attempts/:attemptId/pdf',
    requireStudent,
    (req: Request, res: Response) => {
      const studentId = req.session!.userId;
      const tenantId = req.session!.tenantId;
      const attemptId = req.params.attemptId;
      const db = getDb();

      const attempt = db.mockTestAttempts.find(
        (a) =>
          a.id === attemptId && a.studentId === studentId && a.tenantId === tenantId
      );
      if (!attempt || attempt.status === 'in_progress') {
        res.status(404).json({ error: 'Submitted mock test result not found.' });
        return;
      }

      const payload = buildMockRunnerPayload(db, attempt);
      const user = db.users.find((u) => u.id === studentId);

      const mins = Math.floor(attempt.timeTakenSeconds / 60);
      const secs = attempt.timeTakenSeconds % 60;
      const lines = [
        `FocusLedger Mock Test Result Report`,
        `Test: ${attempt.testTitle} (${attempt.category})`,
        `Student: ${user?.fullName ?? req.session!.fullName} (${user?.email ?? req.session!.email})`,
        `Submitted: ${attempt.submittedAt ?? ''}`,
        `Result Status: ${attempt.passed ? 'PASSED' : 'FAILED'} (Pass Threshold: ${attempt.passingPercentage}%)`,
        '------------------------------------------------------------------------',
        `Score: ${attempt.obtainedMarks} / ${attempt.totalMarks} marks (${attempt.percentage}%)`,
        `Correct: ${attempt.correctAnswers} | Incorrect: ${attempt.incorrectAnswers} | Unanswered: ${attempt.unansweredCount}`,
        `Time Taken: ${mins}m ${secs}s | Negative Marking: ${
          attempt.negativeMarkingEnabled
            ? `Enabled (-${attempt.negativeMarksPerWrong} per wrong)`
            : 'Disabled'
        }`,
        '',
        'Question-wise Answer Review:',
      ];

      (payload.review ?? []).forEach((item, idx) => {
        const chosenText =
          item.options.find((o) => o.id === item.selectedOptionId)?.optionText ??
          'Unanswered';
        const correctText =
          item.options.find((o) => o.id === item.correctOptionId)?.optionText ?? '';
        const verdict =
          item.selectedOptionId === null
            ? 'UNANSWERED'
            : item.isCorrect
            ? 'CORRECT'
            : 'INCORRECT';
        lines.push(
          `Q${idx + 1}. ${item.questionText}`,
          `   Result: ${verdict} (${item.marksAwarded >= 0 ? `+${item.marksAwarded}` : item.marksAwarded} marks)`,
          `   Your Answer: ${chosenText}`,
          `   Correct Answer: ${correctText}`,
          `   Explanation: ${item.explanation}`,
          ''
        );
      });

      const reportId = `rep-mt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const storageFile = `${reportId}.pdf`;
      const downloadName = `FocusLedger_MockTest_${attempt.testTitle
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .slice(0, 32)}.pdf`;

      writePrivateReportPdf(storageFile, lines);

      withTransaction((draft) => {
        draft.reports.unshift({
          id: reportId,
          tenantId,
          studentId,
          period: 'mock-test',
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
    }
  );

  /* ================================================================
   * ADMIN PORTAL: LEARNING CONTENT, EVALUATION & STUDENT PROGRESS
   * ================================================================ */
  router.get('/admin/learning/overview', requireAdmin, (req: Request, res: Response) => {
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const db = getDb();

    const quizzes = db.quizzes
      .filter((q) => q.tenantId === tenantId)
      .map((q) => ({
        ...q,
        questionCount: db.quizQuestions.filter((qq) => qq.quizId === q.id).length,
        attemptCount: db.quizAttempts.filter((a) => a.quizId === q.id).length,
      }));

    const templateDecks = db.flashcardDecks
      .filter((d) => d.tenantId === tenantId && d.isTemplate)
      .map((d) => ({
        ...d,
        cards: db.flashcards.filter((c) => c.deckId === d.id),
      }));

    const practiceQuestions = db.practiceQuestions.filter((q) => q.tenantId === tenantId);
    const practiceSubmissions = db.practiceSubmissions
      .filter((s) => s.tenantId === tenantId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 40)
      .map((s) => {
        const student = db.users.find((u) => u.id === s.studentId);
        const question = db.practiceQuestions.find((q) => q.id === s.questionId);
        const result = db.practiceResults.find((r) => r.submissionId === s.id);
        return {
          submissionId: s.id,
          studentId: s.studentId,
          studentName: student?.fullName ?? 'Student',
          questionId: s.questionId,
          questionTitle: question?.title ?? 'Question',
          categoryName: question?.categoryName ?? '',
          exerciseType: s.exerciseType,
          submittedCodeOrText: s.submittedCodeOrText,
          submissionMode: s.submissionMode,
          status: result?.status ?? 'Pending Review',
          scorePercent: result?.scorePercent ?? 0,
          feedback: result?.feedback ?? '',
          submittedAt: s.submittedAt,
        };
      });

    const mockTests = db.mockTests
      .filter((t) => t.tenantId === tenantId)
      .map((t) => ({
        ...t,
        questionCount: db.mockTestQuestions.filter((q) => q.testId === t.id).length,
        attemptCount: db.mockTestAttempts.filter(
          (a) => a.testId === t.id && a.status !== 'in_progress'
        ).length,
      }));

    const studentProgress = db.users
      .filter((u) => u.role === 'student' && u.tenantId === tenantId)
      .map((u) => {
        const qAtts = db.quizAttempts.filter((a) => a.studentId === u.id);
        const avgQuiz =
          qAtts.length > 0
            ? Math.round(qAtts.reduce((acc, a) => acc + a.scorePercent, 0) / qAtts.length)
            : null;
        const fStats = computeFlashcardStats(
          db.flashcards.filter((c) => c.studentId === u.id)
        );
        const pStats = computePracticeData(db, u.id, tenantId).stats;
        const mAtts = db.mockTestAttempts.filter(
          (a) => a.studentId === u.id && a.status !== 'in_progress'
        );
        const avgMock =
          mAtts.length > 0
            ? Math.round(mAtts.reduce((acc, a) => acc + a.percentage, 0) / mAtts.length)
            : null;
        return {
          studentId: u.id,
          name: u.fullName,
          email: u.email,
          status: u.status,
          quizAttempts: qAtts.length,
          avgQuizPercent: avgQuiz,
          flashcardsTotal: fStats.totalCards,
          flashcardsLearned: fStats.learnedCards,
          practiceCompleted: pStats.completedCount,
          practiceAccuracyPercent: pStats.accuracyPercent,
          mockAttempts: mAtts.length,
          avgMockPercent: avgMock,
          mockPassedCount: mAtts.filter((a) => a.passed).length,
        };
      });

    res.json({
      quizzes,
      templateDecks,
      practiceCategories: db.practiceCategories.filter((c) => c.tenantId === tenantId),
      practiceQuestions,
      practiceSubmissions,
      mockTests,
      studentProgress,
    });
  });

  // Admin: Create Quiz with Questions & 4 Options
  router.post('/admin/learning/quizzes', requireAdmin, (req: Request, res: Response) => {
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];

    if (!title || !category || !topic || rawQuestions.length === 0) {
      res.status(400).json({
        error: 'Quiz title, category, topic, and at least one question are required.',
      });
      return;
    }

    for (const q of rawQuestions) {
      if (
        !q ||
        typeof q.questionText !== 'string' ||
        !q.questionText.trim() ||
        !Array.isArray(q.options) ||
        q.options.length !== 4 ||
        q.options.some((opt: unknown) => typeof opt !== 'string' || !opt.trim())
      ) {
        res.status(400).json({
          error: 'Each question must have question text and 4 non-empty options.',
        });
        return;
      }
    }

    const created = withTransaction((draft) => {
      const quizId = `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const quiz: DbQuiz = {
        id: quizId,
        tenantId,
        title: title.slice(0, 120),
        category: category.slice(0, 60),
        topic: topic.slice(0, 80),
        description: description.slice(0, 300),
        createdBy: req.session!.userId,
        createdAt: new Date().toISOString(),
      };
      draft.quizzes.unshift(quiz);

      rawQuestions.forEach(
        (
          q: {
            questionText: string;
            options: string[];
            correctIndex: number;
            explanation?: string;
          },
          qIdx: number
        ) => {
          const questionId = `qq-${Date.now()}-${qIdx}-${Math.random().toString(36).slice(2, 5)}`;
          const qq: DbQuizQuestion = {
            id: questionId,
            tenantId,
            quizId,
            questionText: q.questionText.trim(),
            explanation:
              typeof q.explanation === 'string' && q.explanation.trim()
                ? q.explanation.trim()
                : 'Reviewed by course instructor.',
            orderIndex: qIdx + 1,
          };
          draft.quizQuestions.push(qq);

          const correctIdx = Math.max(0, Math.min(3, Number(q.correctIndex) || 0));
          q.options.forEach((optText, oIdx) => {
            const opt: DbQuizOption = {
              id: `${questionId}-opt-${oIdx + 1}`,
              quizId,
              questionId,
              optionText: optText.trim(),
              isCorrect: oIdx === correctIdx,
              orderIndex: oIdx + 1,
            };
            draft.quizOptions.push(opt);
          });
        }
      );

      recordAudit(draft, req.session!.userId, 'admin_created_quiz', quizId);
      return quiz;
    });

    res.status(201).json({ quiz: created });
  });

  router.delete('/admin/learning/quizzes/:id', requireAdmin, (req: Request, res: Response) => {
    const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
    const quizId = req.params.id;
    withTransaction((draft) => {
      draft.quizzes = draft.quizzes.filter(
        (q) => !(q.id === quizId && q.tenantId === tenantId)
      );
      draft.quizQuestions = draft.quizQuestions.filter((q) => q.quizId !== quizId);
      draft.quizOptions = draft.quizOptions.filter((o) => o.quizId !== quizId);
      recordAudit(draft, req.session!.userId, 'admin_deleted_quiz', quizId);
    });
    res.json({ ok: true });
  });

  // Admin: Authorized Template Flashcard Decks & Cards
  router.post(
    '/admin/learning/flashcards/decks',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';

      if (!title || !subject) {
        res.status(400).json({ error: 'Template deck title and subject are required.' });
        return;
      }

      const deck = withTransaction((draft) => {
        const now = new Date().toISOString();
        const created: DbFlashcardDeck = {
          id: `deck-tpl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          tenantId,
          studentId: 'system-template',
          title: title.slice(0, 100),
          subject: subject.slice(0, 80),
          description: description.slice(0, 240),
          isTemplate: true,
          createdAt: now,
          updatedAt: now,
        };
        draft.flashcardDecks.unshift(created);
        recordAudit(draft, req.session!.userId, 'admin_created_flashcard_deck', created.id);
        return created;
      });
      res.status(201).json({ deck });
    }
  );

  router.post(
    '/admin/learning/flashcards/cards',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const deckId = typeof req.body?.deckId === 'string' ? req.body.deckId.trim() : '';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const frontQuestion =
        typeof req.body?.frontQuestion === 'string' ? req.body.frontQuestion.trim() : '';
      const backAnswer =
        typeof req.body?.backAnswer === 'string' ? req.body.backAnswer.trim() : '';

      if (!deckId || !title || !topic || !frontQuestion || !backAnswer) {
        res.status(400).json({ error: 'All template flashcard fields are required.' });
        return;
      }

      try {
        const card = withTransaction((draft) => {
          const deck = draft.flashcardDecks.find(
            (d) => d.id === deckId && d.tenantId === tenantId && d.isTemplate
          );
          if (!deck) throw new Error('NOT_FOUND');
          const now = new Date().toISOString();
          const created: DbFlashcard = {
            id: `fc-tpl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            tenantId,
            studentId: 'system-template',
            deckId: deck.id,
            title: title.slice(0, 120),
            subject: deck.subject,
            topic: topic.slice(0, 80),
            frontQuestion: frontQuestion.slice(0, 1000),
            backAnswer: backAnswer.slice(0, 2000),
            easeLevel: 'new',
            intervalDays: 0,
            repetitions: 0,
            nextReviewAt: now,
            lastReviewedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          draft.flashcards.push(created);
          recordAudit(draft, req.session!.userId, 'admin_added_template_card', created.id);
          return created;
        });
        res.status(201).json({ card });
      } catch {
        res.status(404).json({ error: 'Template deck not found.' });
      }
    }
  );

  // Admin: Create & Evaluate Practice Questions
  router.post(
    '/admin/learning/practice/questions',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const categoryId = typeof req.body?.categoryId === 'string' ? req.body.categoryId : '';
      const exerciseType: PracticeExerciseType =
        req.body?.exerciseType === 'theory' ? 'theory' : 'programming';
      const difficulty: PracticeDifficulty =
        req.body?.difficulty === 'Intermediate' || req.body?.difficulty === 'Advanced'
          ? req.body.difficulty
          : 'Beginner';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const inputFormat =
        typeof req.body?.inputFormat === 'string' ? req.body.inputFormat.trim() : '';
      const expectedOutput =
        typeof req.body?.expectedOutput === 'string' ? req.body.expectedOutput.trim() : '';
      const sampleInput =
        typeof req.body?.sampleInput === 'string' ? req.body.sampleInput.trim() : '';
      const sampleOutput =
        typeof req.body?.sampleOutput === 'string' ? req.body.sampleOutput.trim() : '';
      const explanation =
        typeof req.body?.explanation === 'string' ? req.body.explanation.trim() : '';
      const starterCode =
        typeof req.body?.starterCode === 'string' ? req.body.starterCode : '';
      const rawCriteria = Array.isArray(req.body?.evaluationCriteria)
        ? req.body.evaluationCriteria.filter((c: unknown) => typeof c === 'string' && c.trim())
        : typeof req.body?.evaluationCriteria === 'string'
        ? req.body.evaluationCriteria
            .split('\n')
            .map((s: string) => s.trim())
            .filter(Boolean)
        : [];

      if (!categoryId || !title || !description) {
        res.status(400).json({ error: 'Category, title, and problem description are required.' });
        return;
      }

      try {
        const created = withTransaction((draft) => {
          const cat = draft.practiceCategories.find(
            (c) => c.id === categoryId && c.tenantId === tenantId
          );
          if (!cat) throw new Error('CAT_NOT_FOUND');

          const item: DbPracticeQuestion = {
            id: `pq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            tenantId,
            categoryId: cat.id,
            categoryName: cat.name,
            exerciseType,
            difficulty,
            title: title.slice(0, 140),
            description: description.slice(0, 2000),
            inputFormat: inputFormat || 'Standard input or structured explanation',
            expectedOutput: expectedOutput || 'Accurate output matching problem specification',
            sampleInput: sampleInput || 'N/A',
            sampleOutput: sampleOutput || 'N/A',
            explanation: explanation || 'Evaluated against configured rubric criteria.',
            starterCode: starterCode || '',
            evaluationCriteria:
              rawCriteria.length > 0
                ? rawCriteria
                : ['Addresses core problem requirements clearly'],
            keywords: [],
            createdBy: req.session!.userId,
            createdAt: new Date().toISOString(),
          };
          draft.practiceQuestions.unshift(item);
          recordAudit(draft, req.session!.userId, 'admin_created_practice_question', item.id);
          return item;
        });
        res.status(201).json({ question: created });
      } catch {
        res.status(400).json({ error: 'Invalid practice category.' });
      }
    }
  );

  router.delete(
    '/admin/learning/practice/questions/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const qId = req.params.id;
      withTransaction((draft) => {
        draft.practiceQuestions = draft.practiceQuestions.filter(
          (q) => !(q.id === qId && q.tenantId === tenantId)
        );
        recordAudit(draft, req.session!.userId, 'admin_deleted_practice_question', qId);
      });
      res.json({ ok: true });
    }
  );

  router.patch(
    '/admin/learning/practice/submissions/:submissionId/evaluate',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const submissionId = req.params.submissionId;
      const status =
        req.body?.status === 'Completed' ? 'Completed' : 'Needs Improvement';
      const scorePercent = Math.max(
        0,
        Math.min(100, Math.round(Number(req.body?.scorePercent) || (status === 'Completed' ? 100 : 50)))
      );
      const feedback =
        typeof req.body?.feedback === 'string' && req.body.feedback.trim()
          ? req.body.feedback.trim()
          : status === 'Completed'
          ? 'Reviewed and approved by instructor.'
          : 'Reviewed by instructor; please revise and resubmit.';

      try {
        const updated = withTransaction((draft) => {
          const sub = draft.practiceSubmissions.find(
            (s) => s.id === submissionId && s.tenantId === tenantId
          );
          if (!sub) throw new Error('NOT_FOUND');

          const existing = draft.practiceResults.find(
            (r) => r.submissionId === submissionId && r.tenantId === tenantId
          );
          const nowIso = new Date().toISOString();
          if (existing) {
            existing.status = status;
            existing.scorePercent = scorePercent;
            existing.feedback = feedback;
            existing.evaluatedBy = 'admin';
            existing.evaluatedAt = nowIso;
            recordAudit(draft, req.session!.userId, 'admin_evaluated_practice', submissionId);
            return existing;
          }
          const created = {
            id: `pres-${Date.now()}`,
            tenantId,
            studentId: sub.studentId,
            submissionId: sub.id,
            questionId: sub.questionId,
            status: status as 'Completed' | 'Needs Improvement',
            scorePercent,
            matchedCriteria: [],
            missingCriteria: [],
            feedback,
            evaluatedBy: 'admin' as const,
            evaluatedAt: nowIso,
          };
          draft.practiceResults.unshift(created);
          recordAudit(draft, req.session!.userId, 'admin_evaluated_practice', submissionId);
          return created;
        });
        res.json({ result: updated });
      } catch {
        res.status(404).json({ error: 'Practice submission not found.' });
      }
    }
  );

  // Admin: Create & Manage Mock Tests
  router.post(
    '/admin/learning/mock-tests',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      const durationMinutes = Math.max(
        1,
        Math.min(180, Math.round(Number(req.body?.durationMinutes) || 15))
      );
      const marksPerQuestion = Math.max(
        1,
        Math.min(20, Number(req.body?.marksPerQuestion) || 2)
      );
      const passingPercentage = Math.max(
        10,
        Math.min(100, Math.round(Number(req.body?.passingPercentage) || 60))
      );
      const negativeMarkingEnabled = Boolean(req.body?.negativeMarkingEnabled);
      const negativeMarksPerWrong = negativeMarkingEnabled
        ? Math.max(0.25, Math.min(marksPerQuestion, Number(req.body?.negativeMarksPerWrong) || 0.5))
        : 0;
      const allowRetake = req.body?.allowRetake !== false;
      const isPublished = req.body?.isPublished !== false;
      const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];

      if (!title || !category || rawQuestions.length === 0) {
        res.status(400).json({
          error: 'Test title, category, and at least one question are required.',
        });
        return;
      }

      for (const q of rawQuestions) {
        if (
          !q ||
          typeof q.questionText !== 'string' ||
          !q.questionText.trim() ||
          !Array.isArray(q.options) ||
          q.options.length !== 4 ||
          q.options.some((opt: unknown) => typeof opt !== 'string' || !opt.trim())
        ) {
          res.status(400).json({
            error: 'Each mock test question requires question text and 4 non-empty options.',
          });
          return;
        }
      }

      const explicitTotal = Number(req.body?.totalMarks);
      const computedTotal = rawQuestions.length * marksPerQuestion;
      const totalMarks =
        Number.isFinite(explicitTotal) && explicitTotal > 0 ? explicitTotal : computedTotal;

      const created = withTransaction((draft) => {
        const testId = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const test: DbMockTest = {
          id: testId,
          tenantId,
          title: title.slice(0, 140),
          description: description.slice(0, 400),
          category: category.slice(0, 60),
          durationMinutes,
          marksPerQuestion,
          totalMarks,
          passingPercentage,
          negativeMarkingEnabled,
          negativeMarksPerWrong,
          allowRetake,
          isPublished,
          createdBy: req.session!.userId,
          createdAt: new Date().toISOString(),
        };
        draft.mockTests.unshift(test);

        rawQuestions.forEach(
          (
            q: {
              questionText: string;
              options: string[];
              correctIndex: number;
              explanation?: string;
            },
            qIdx: number
          ) => {
            const questionId = `mtq-${Date.now()}-${qIdx}-${Math.random().toString(36).slice(2, 5)}`;
            const mtq: DbMockTestQuestion = {
              id: questionId,
              tenantId,
              testId,
              questionText: q.questionText.trim(),
              explanation:
                typeof q.explanation === 'string' && q.explanation.trim()
                  ? q.explanation.trim()
                  : 'Reviewed against exam key.',
              orderIndex: qIdx + 1,
            };
            draft.mockTestQuestions.push(mtq);

            const correctIdx = Math.max(0, Math.min(3, Number(q.correctIndex) || 0));
            q.options.forEach((optText, oIdx) => {
              const mto: DbMockTestOption = {
                id: `${questionId}-opt-${oIdx + 1}`,
                testId,
                questionId,
                optionText: optText.trim(),
                isCorrect: oIdx === correctIdx,
                orderIndex: oIdx + 1,
              };
              draft.mockTestOptions.push(mto);
            });
          }
        );

        recordAudit(draft, req.session!.userId, 'admin_created_mock_test', testId);
        return test;
      });

      res.status(201).json({ mockTest: created });
    }
  );

  router.patch(
    '/admin/learning/mock-tests/:id/publish',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const testId = req.params.id;
      try {
        const updated = withTransaction((draft) => {
          const test = draft.mockTests.find(
            (t) => t.id === testId && t.tenantId === tenantId
          );
          if (!test) throw new Error('NOT_FOUND');
          test.isPublished = !test.isPublished;
          recordAudit(draft, req.session!.userId, 'admin_toggled_mock_test', testId);
          return test;
        });
        res.json({ mockTest: updated });
      } catch {
        res.status(404).json({ error: 'Mock test not found.' });
      }
    }
  );

  router.delete(
    '/admin/learning/mock-tests/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      const tenantId = req.session!.tenantId || DEFAULT_TENANT_ID;
      const testId = req.params.id;
      withTransaction((draft) => {
        draft.mockTests = draft.mockTests.filter(
          (t) => !(t.id === testId && t.tenantId === tenantId)
        );
        draft.mockTestQuestions = draft.mockTestQuestions.filter((q) => q.testId !== testId);
        draft.mockTestOptions = draft.mockTestOptions.filter((o) => o.testId !== testId);
        recordAudit(draft, req.session!.userId, 'admin_deleted_mock_test', testId);
      });
      res.json({ ok: true });
    }
  );

  return router;
}
