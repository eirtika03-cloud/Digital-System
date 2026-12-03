import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';
import { apiFetch } from '../lib/api';
import {
  QuizAttemptDto,
  QuizQuestionDto,
  QuizResultDetailDto,
  QuizSummaryDto,
} from '../types';

type QuizScreenMode = 'browse' | 'attempt' | 'result';

interface ActiveQuizPayload {
  quiz: {
    id: string;
    title: string;
    category: string;
    topic: string;
    description: string;
  };
  questions: QuizQuestionDto[];
}

export function QuizzesView() {
  const { navigate, refreshLearningSummary } = useFocusLedger();

  const [mode, setMode] = useState<QuizScreenMode>('browse');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [quizzes, setQuizzes] = useState<QuizSummaryDto[]>([]);
  const [history, setHistory] = useState<QuizAttemptDto[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTopic, setSelectedTopic] = useState<string>('All');

  // Attempt state
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizPayload | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [startedAt, setStartedAt] = useState<string>('');
  const [reviewUnansweredPrompt, setReviewUnansweredPrompt] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Result state
  const [resultDetail, setResultDetail] = useState<QuizResultDetailDto | null>(null);
  const [showAnswersSection, setShowAnswersSection] = useState(true);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await apiFetch<{
        quizzes: QuizSummaryDto[];
        history: QuizAttemptDto[];
      }>('/api/quizzes');
      setQuizzes(data.quizzes);
      setHistory(data.history);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load quizzes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(quizzes.map((q) => q.category)))],
    [quizzes]
  );

  const topics = useMemo(() => {
    const filteredByCat =
      selectedCategory === 'All'
        ? quizzes
        : quizzes.filter((q) => q.category === selectedCategory);
    return ['All', ...Array.from(new Set(filteredByCat.map((q) => q.topic)))];
  }, [quizzes, selectedCategory]);

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      if (selectedCategory !== 'All' && q.category !== selectedCategory) return false;
      if (selectedTopic !== 'All' && q.topic !== selectedTopic) return false;
      return true;
    });
  }, [quizzes, selectedCategory, selectedTopic]);

  const startQuiz = async (quizId: string) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const payload = await apiFetch<ActiveQuizPayload>(
        `/api/quizzes/${encodeURIComponent(quizId)}`
      );
      setActiveQuiz(payload);
      setCurrentIndex(0);
      setAnswers({});
      setStartedAt(new Date().toISOString());
      setReviewUnansweredPrompt(false);
      setMode('attempt');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start quiz.');
    } finally {
      setLoading(false);
    }
  };

  const viewPastAttempt = async (attemptId: string) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const detail = await apiFetch<QuizResultDetailDto>(
        `/api/quizzes/attempts/${encodeURIComponent(attemptId)}`
      );
      setResultDetail(detail);
      setShowAnswersSection(true);
      setMode('result');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load quiz attempt.');
    } finally {
      setLoading(false);
    }
  };

  const submitQuizNow = async () => {
    if (!activeQuiz) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const detail = await apiFetch<QuizResultDetailDto>(
        `/api/quizzes/${encodeURIComponent(activeQuiz.quiz.id)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers, startedAt }),
        }
      );
      setResultDetail(detail);
      setShowAnswersSection(true);
      setReviewUnansweredPrompt(false);
      setMode('result');
      await Promise.all([loadQuizzes(), refreshLearningSummary()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAttemptClick = () => {
    if (!activeQuiz) return;
    const unansweredIndices = activeQuiz.questions
      .map((q, idx) => (!answers[q.id] ? idx : -1))
      .filter((idx) => idx !== -1);

    if (unansweredIndices.length > 0 && !reviewUnansweredPrompt) {
      setReviewUnansweredPrompt(true);
      return;
    }
    void submitQuizNow();
  };

  if (loading && mode === 'browse' && quizzes.length === 0) {
    return (
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
        Loading interactive quizzes...
      </div>
    );
  }

  /* ---------------- Mode: Active Quiz Runner ---------------- */
  if (mode === 'attempt' && activeQuiz) {
    const questions = activeQuiz.questions;
    const currentQ = questions[currentIndex];
    const total = questions.length;
    const answeredCount = questions.filter((q) => Boolean(answers[q.id])).length;
    const progressPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;
    const unansweredIndices = questions
      .map((q, idx) => (!answers[q.id] ? idx : -1))
      .filter((idx) => idx !== -1);

    return (
      <>
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-primary">
              {activeQuiz.quiz.category} · {activeQuiz.quiz.topic}
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {activeQuiz.quiz.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setMode('browse')}
            className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap shrink-0"
          >
            Exit Quiz
          </button>
        </header>

        {/* Progress Bar */}
        <section
          aria-label="Quiz progress"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-lg text-light-on-surface tabular-nums">
              Question {currentIndex + 1} of {total}
            </span>
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
              {answeredCount} of {total} answered ({progressPct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
            <div
              className="h-full bg-light-secondary rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>

        {errorMsg && (
          <p role="alert" className="font-label text-label-md text-light-error">
            {errorMsg}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Question Card (One Question at a Time) */}
          <section
            aria-label="Current question"
            className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
          >
            {currentQ ? (
              <>
                <div className="flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Select one option
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    {currentIndex + 1}. {currentQ.questionText}
                  </h2>
                </div>

                <div role="radiogroup" aria-label="Answer options" className="flex flex-col gap-gutter-sm">
                  {currentQ.options.map((opt, oIdx) => {
                    const selected = answers[currentQ.id] === opt.id;
                    const letter = String.fromCharCode(65 + oIdx);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setAnswers((prev) => ({ ...prev, [currentQ.id]: opt.id }));
                          setReviewUnansweredPrompt(false);
                        }}
                        className={`w-full text-left p-gutter-md rounded border flex items-center gap-gutter-md transition-colors duration-state-change ${
                          selected
                            ? 'bg-light-surface-variant border-light-primary text-light-on-surface'
                            : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-sm flex items-center justify-center font-mono text-mono-md shrink-0 ${
                            selected
                              ? 'bg-light-primary text-light-on-primary'
                              : 'bg-light-surface-container text-light-on-surface-variant'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="font-body text-body-md flex-1">{opt.optionText}</span>
                      </button>
                    );
                  })}
                </div>

                {answers[currentQ.id] && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [currentQ.id]: null }))
                      }
                      className="font-label text-label-md text-light-on-surface-variant hover:text-light-primary hover:underline"
                    >
                      Clear selection
                    </button>
                  </div>
                )}

                {reviewUnansweredPrompt && unansweredIndices.length > 0 && (
                  <div
                    role="alert"
                    className="p-gutter-md rounded bg-light-surface-container-low border border-light-primary flex flex-col gap-gutter-sm"
                  >
                    <p className="font-label text-label-lg text-light-primary">
                      You have {unansweredIndices.length} unanswered question
                      {unansweredIndices.length > 1 ? 's' : ''} (Q
                      {unansweredIndices.map((i) => i + 1).join(', Q')}).
                    </p>
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentIndex(unansweredIndices[0]);
                          setReviewUnansweredPrompt(false);
                        }}
                        className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
                      >
                        Review First Unanswered (Q{unansweredIndices[0] + 1})
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void submitQuizNow()}
                        className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60"
                      >
                        {submitting ? 'Submitting...' : 'Confirm & Submit Quiz'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Navigation Controls */}
                <div className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50 whitespace-nowrap"
                  >
                    Previous
                  </button>

                  <div className="flex items-center gap-gutter-sm">
                    {currentIndex < total - 1 && (
                      <button
                        type="button"
                        onClick={() => setCurrentIndex((i) => Math.min(total - 1, i + 1))}
                        className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                      >
                        Next
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSubmitAttemptClick}
                      className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap"
                    >
                      {submitting ? 'Submitting...' : 'Submit Quiz'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant">
                This quiz has no questions.
              </p>
            )}
          </section>

          {/* Question Navigation Panel */}
          <aside
            aria-label="Question navigation"
            className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Question Navigator
            </h2>
            <div className="grid grid-cols-5 gap-gutter-xs">
              {questions.map((q, idx) => {
                const isAnswered = Boolean(answers[q.id]);
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-sm font-mono text-mono-md tabular-nums border transition-colors ${
                      isCurrent
                        ? 'border-light-primary bg-light-surface-variant text-light-primary font-semibold'
                        : isAnswered
                        ? 'border-light-secondary bg-light-secondary-container text-light-on-secondary-container'
                        : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
              <span>Answered: {answeredCount}</span>
              <span>Unanswered: {total - answeredCount}</span>
            </div>
          </aside>
        </div>
      </>
    );
  }

  /* ---------------- Mode: Quiz Result & Answer Review ---------------- */
  if (mode === 'result' && resultDetail) {
    const { attempt, breakdown } = resultDetail;
    const isPassing = attempt.scorePercent >= 70;
    return (
      <>
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-primary">
              {attempt.category} · Quiz Result
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {attempt.quizTitle}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => void startQuiz(attempt.quizId)}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container whitespace-nowrap"
            >
              Retry Quiz
            </button>
            <button
              type="button"
              onClick={() => setShowAnswersSection((v) => !v)}
              className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
            >
              {showAnswersSection ? 'Hide Answers' : 'View Answers'}
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
            >
              Back to Dashboard
            </button>
          </div>
        </header>

        {/* Summary KPI Strip */}
        <section
          aria-label="Quiz Score Summary"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
        >
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Final Percentage
            </span>
            <p
              className={`font-headline text-display-lg tabular-nums ${
                isPassing ? 'text-light-secondary' : 'text-light-primary'
              }`}
            >
              {attempt.scorePercent}%
            </p>
            <span className="font-label text-label-md text-light-on-surface-variant">
              Status: {attempt.performanceStatus}
            </span>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Correct Answers
            </span>
            <p className="font-headline text-display-lg text-light-secondary tabular-nums">
              {attempt.correctAnswers}
            </p>
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
              Out of {attempt.totalQuestions} questions
            </span>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Incorrect Answers
            </span>
            <p className="font-headline text-display-lg text-light-error tabular-nums">
              {attempt.incorrectAnswers}
            </p>
            <span className="font-label text-label-md text-light-on-surface-variant">
              Wrong selections
            </span>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Unanswered
            </span>
            <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
              {attempt.unansweredCount}
            </p>
            <span className="font-label text-label-md text-light-on-surface-variant">
              Formula: ({attempt.correctAnswers}/{attempt.totalQuestions}) × 100
            </span>
          </article>
        </section>

        {showAnswersSection && (
          <section aria-label="Question-by-question explanations" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Answer Breakdown &amp; Explanations
              </h2>
              <button
                type="button"
                onClick={() => setMode('browse')}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Browse All Quizzes
              </button>
            </div>

            {breakdown.map((item, idx) => (
              <article
                key={item.questionId}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-headline text-title-md text-light-on-surface">
                    Q{idx + 1}. {item.questionText}
                  </span>
                  <span
                    className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md ${
                      item.isCorrect
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : item.selectedOptionId === null
                        ? 'bg-light-surface-container text-light-on-surface-variant'
                        : 'bg-light-error-container text-light-on-error-container'
                    }`}
                  >
                    {item.isCorrect
                      ? 'Correct'
                      : item.selectedOptionId === null
                      ? 'Unanswered'
                      : 'Incorrect'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                  {item.options.map((opt) => {
                    const isChosen = opt.id === item.selectedOptionId;
                    const isRight = opt.isCorrect;
                    return (
                      <div
                        key={opt.id}
                        className={`p-gutter-sm rounded border font-body text-body-md flex items-center justify-between gap-gutter-sm ${
                          isRight
                            ? 'bg-light-secondary-container/40 border-light-secondary text-light-on-surface'
                            : isChosen
                            ? 'bg-light-error-container/50 border-light-error text-light-on-surface'
                            : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        <span>{opt.optionText}</span>
                        <span className="font-label text-label-sm shrink-0">
                          {isRight ? 'Correct Answer' : isChosen ? 'Your Choice' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <p className="font-body text-body-md text-light-on-surface-variant pt-gutter-xs border-t border-light-outline-variant">
                  <strong className="font-label text-label-md text-light-on-surface">
                    Explanation:{' '}
                  </strong>
                  {item.explanation}
                </p>
              </article>
            ))}
          </section>
        )}
      </>
    );
  }

  /* ---------------- Mode: Browse Quizzes & History ---------------- */
  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Interactive Quiz System
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Select a category or topic to practise multiple-choice questions with instant grading and detailed explanations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap shrink-0"
        >
          Back to Dashboard
        </button>
      </header>

      {errorMsg && (
        <p role="alert" className="font-label text-label-md text-light-error">
          {errorMsg}
        </p>
      )}

      {/* Category & Topic Filters */}
      <section
        aria-label="Quiz filters"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-wrap items-center gap-gutter-md"
      >
        <div className="flex flex-wrap items-center gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant mr-gutter-xs">
            Category:
          </span>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setSelectedTopic('All');
              }}
              className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-gutter-xs ml-auto">
          <span className="font-label text-label-md text-light-on-surface-variant">Topic:</span>
          <select
            value={selectedTopic}
            onChange={(e) => setSelectedTopic(e.target.value)}
            className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-on-surface"
          >
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </section>

      {/* Quiz Grid */}
      <section aria-label="Available quizzes" className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {filteredQuizzes.length === 0 ? (
          <div className="md:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
            No quizzes match the selected category and topic.
          </div>
        ) : (
          filteredQuizzes.map((q) => (
            <article
              key={q.id}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-primary">
                  {q.category} · {q.topic}
                </span>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  {q.title}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {q.description}
                </p>
              </div>
              <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                  {q.questionCount} questions ·{' '}
                  {q.bestScorePercent !== null ? `Best: ${q.bestScorePercent}%` : 'Not attempted'}
                </span>
                <button
                  type="button"
                  onClick={() => void startQuiz(q.id)}
                  className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors whitespace-nowrap"
                >
                  Start Quiz
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Student Quiz Attempt History */}
      <section
        aria-label="Quiz Attempt History"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
      >
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Quiz Attempt History
        </h2>
        {history.length === 0 ? (
          <p className="font-body text-body-md text-light-on-surface-variant">
            You have not completed any quizzes yet. Start any quiz above to track your scores here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
                  <th className="py-gutter-sm pr-gutter-md font-medium">Quiz</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Category</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Score</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Percentage</th>
                  <th className="py-gutter-sm pr-gutter-md font-medium">Status</th>
                  <th className="py-gutter-sm text-right font-medium">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                {history.map((att) => (
                  <tr key={att.id}>
                    <td className="py-gutter-sm pr-gutter-md font-label text-label-lg text-light-on-surface">
                      {att.quizTitle}
                    </td>
                    <td className="py-gutter-sm pr-gutter-md text-light-on-surface-variant">
                      {att.category}
                    </td>
                    <td className="py-gutter-sm pr-gutter-md font-mono text-mono-md tabular-nums">
                      {att.correctAnswers} / {att.totalQuestions}
                    </td>
                    <td className="py-gutter-sm pr-gutter-md font-mono text-mono-md tabular-nums text-light-secondary">
                      {att.scorePercent}%
                    </td>
                    <td className="py-gutter-sm pr-gutter-md font-label text-label-md text-light-on-surface-variant">
                      {att.performanceStatus}
                    </td>
                    <td className="py-gutter-sm text-right">
                      <button
                        type="button"
                        onClick={() => void viewPastAttempt(att.id)}
                        className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-low border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container whitespace-nowrap"
                      >
                        View Answers
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
