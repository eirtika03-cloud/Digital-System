import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';
import { apiDownloadBlob, apiFetch } from '../lib/api';
import {
  MockTestAttemptDto,
  MockTestRunnerPayloadDto,
  MockTestSummaryDto,
} from '../types';

interface MockTestListResponse {
  tests: MockTestSummaryDto[];
  history: MockTestAttemptDto[];
}

function formatCountdown(ms: number): string {
  const safeSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationSeconds(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

export function MockTestCentreView() {
  const { navigate, refreshLearningSummary } = useFocusLedger();

  const [loading, setLoading] = useState(true);
  const [tests, setTests] = useState<MockTestSummaryDto[]>([]);
  const [history, setHistory] = useState<MockTestAttemptDto[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [runner, setRunner] = useState<MockTestRunnerPayloadDto | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [confirmSubmitPrompt, setConfirmSubmitPrompt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReviewSection, setShowReviewSection] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const autoSubmitFiredRef = useRef(false);
  const reviewSectionRef = useRef<HTMLDivElement | null>(null);

  const loadLobby = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<MockTestListResponse>('/api/mock-tests');
      setTests(data.tests);
      setHistory(data.history);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load mock tests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLobby();
  }, [loadLobby]);

  const applyRunnerPayload = useCallback((payload: MockTestRunnerPayloadDto) => {
    const serverMs = Date.parse(payload.serverNowIso) || Date.now();
    const offset = serverMs - Date.now();
    setServerOffsetMs(offset);
    const expiresMs = Date.parse(payload.attempt.expiresAt) || Date.now();
    setRemainingMs(Math.max(0, expiresMs - (Date.now() + offset)));
    setRunner(payload);
    setConfirmSubmitPrompt(false);
    autoSubmitFiredRef.current = payload.attempt.status !== 'in_progress';
  }, []);

  const submitCurrentAttempt = useCallback(
    async (attemptId: string, autoSubmit: boolean) => {
      setSubmitting(true);
      setErrorMsg('');
      try {
        const res = await apiFetch<MockTestRunnerPayloadDto>(
          `/api/mock-tests/attempts/${encodeURIComponent(attemptId)}/submit`,
          {
            method: 'POST',
            body: JSON.stringify({ autoSubmit }),
          }
        );
        applyRunnerPayload(res);
        setShowReviewSection(true);
        await loadLobby();
        await refreshLearningSummary();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to submit mock test.');
      } finally {
        setSubmitting(false);
      }
    },
    [applyRunnerPayload, loadLobby, refreshLearningSummary]
  );

  // Synchronized countdown timer while attempt is in_progress
  useEffect(() => {
    if (!runner || runner.attempt.status !== 'in_progress') return;

    const tick = () => {
      const expiresMs = Date.parse(runner.attempt.expiresAt) || Date.now();
      const left = Math.max(0, expiresMs - (Date.now() + serverOffsetMs));
      setRemainingMs(left);
      if (left <= 0 && !autoSubmitFiredRef.current) {
        autoSubmitFiredRef.current = true;
        void submitCurrentAttempt(runner.attempt.id, true);
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [runner, serverOffsetMs, submitCurrentAttempt]);

  const categories = useMemo(() => {
    return ['All', ...Array.from(new Set(tests.map((t) => t.category)))];
  }, [tests]);

  const visibleTests = useMemo(() => {
    if (categoryFilter === 'All') return tests;
    return tests.filter((t) => t.category === categoryFilter);
  }, [tests, categoryFilter]);

  const handleStartOrResume = async (testId: string) => {
    setErrorMsg('');
    try {
      const payload = await apiFetch<MockTestRunnerPayloadDto>(
        `/api/mock-tests/${encodeURIComponent(testId)}/start`,
        { method: 'POST' }
      );
      setCurrentIdx(0);
      setShowReviewSection(false);
      setSaveState('saved');
      applyRunnerPayload(payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start mock test.');
    }
  };

  const handleOpenAttemptResult = async (attemptId: string) => {
    setErrorMsg('');
    try {
      const payload = await apiFetch<MockTestRunnerPayloadDto>(
        `/api/mock-tests/attempts/${encodeURIComponent(attemptId)}`
      );
      setCurrentIdx(0);
      setShowReviewSection(true);
      applyRunnerPayload(payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open attempt result.');
    }
  };

  const persistAnswer = async (
    questionId: string,
    selectedOptionId: string | null,
    markedForReview: boolean
  ) => {
    if (!runner || runner.attempt.status !== 'in_progress') return;

    // Optimistic update
    setRunner((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        responses: prev.responses.map((r) =>
          r.questionId === questionId ? { ...r, selectedOptionId, markedForReview } : r
        ),
      };
    });

    setSaveState('saving');
    try {
      const res = await apiFetch<{
        autoSubmitted: boolean;
        payload?: MockTestRunnerPayloadDto;
      }>(`/api/mock-tests/attempts/${encodeURIComponent(runner.attempt.id)}/answer`, {
        method: 'PUT',
        body: JSON.stringify({ questionId, selectedOptionId, markedForReview }),
      });

      if (res.autoSubmitted && res.payload) {
        applyRunnerPayload(res.payload);
        setShowReviewSection(true);
        await loadLobby();
        await refreshLearningSummary();
      } else {
        setSaveState('saved');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto-save failed.');
      setSaveState('idle');
    }
  };

  const handleDownloadResultPdf = async (attemptId: string) => {
    setDownloadingPdf(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        reportId: string;
        filename: string;
        downloadUrl: string;
      }>(`/api/mock-tests/attempts/${encodeURIComponent(attemptId)}/pdf`, {
        method: 'POST',
      });
      await apiDownloadBlob(res.downloadUrl, res.filename);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to download PDF result.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  /* -------------------- ACTIVE EXAM RUNNER VIEW -------------------- */
  if (runner && runner.attempt.status === 'in_progress') {
    const activeQuestion = runner.questions[currentIdx];
    const activeResponse = runner.responses.find((r) => r.questionId === activeQuestion?.id);
    const answeredCount = runner.responses.filter((r) => r.selectedOptionId !== null).length;
    const markedCount = runner.responses.filter((r) => r.markedForReview).length;
    const unansweredCount = runner.questions.length - answeredCount;
    const isUrgent = remainingMs <= 60_000;

    return (
      <div className="flex flex-col gap-gutter-lg">
        {/* Sticky Top Exam Header */}
        <header className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-md text-light-secondary">
              {runner.attempt.category} · Mock Examination
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {runner.attempt.testTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-md">
            <span className="font-label text-label-md text-light-on-surface-variant">
              {saveState === 'saving' ? 'Saving response...' : 'Auto-saved to server'}
            </span>
            <div
              aria-live="polite"
              className={`px-gutter-md py-gutter-xs rounded border font-mono text-title-md tabular-nums ${
                isUrgent
                  ? 'bg-light-error-container border-light-error text-light-on-error-container'
                  : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
              }`}
            >
              Time Left: {formatCountdown(remainingMs)}
            </div>
            <button
              type="button"
              onClick={() => setConfirmSubmitPrompt(true)}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              Submit Test
            </button>
          </div>
        </header>

        {errorMsg && (
          <div
            role="alert"
            className="px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md"
          >
            {errorMsg}
          </div>
        )}

        {/* Inline Pre-Submit Confirmation */}
        {confirmSubmitPrompt && (
          <div className="bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-1">
              <p className="font-headline text-title-md text-light-on-surface">
                Confirm Exam Submission
              </p>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Answered: {answeredCount} · Unanswered: {unansweredCount} · Marked for Review:{' '}
                {markedCount}. Once submitted, answers cannot be edited.
              </p>
            </div>
            <div className="flex items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                onClick={() => setConfirmSubmitPrompt(false)}
                className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg"
              >
                Continue Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitCurrentAttempt(runner.attempt.id, false)}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Question Card */}
          <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
            {activeQuestion && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-xs border-b border-light-outline-variant">
                  <span className="font-label text-label-lg text-light-on-surface-variant tabular-nums">
                    Question {currentIdx + 1} of {runner.questions.length}
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-variant">
                    +{runner.attempt.marksPerQuestion} marks
                    {runner.attempt.negativeMarkingEnabled
                      ? ` / -${runner.attempt.negativeMarksPerWrong} wrong`
                      : ' / No negative marking'}
                  </span>
                </div>

                <h2 className="font-headline text-headline-md text-light-on-surface">
                  {activeQuestion.questionText}
                </h2>

                <div className="flex flex-col gap-gutter-sm" role="radiogroup">
                  {activeQuestion.options.map((opt, oIdx) => {
                    const checked = activeResponse?.selectedOptionId === opt.id;
                    const letter = String.fromCharCode(65 + oIdx);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() =>
                          void persistAnswer(
                            activeQuestion.id,
                            opt.id,
                            Boolean(activeResponse?.markedForReview)
                          )
                        }
                        className={`w-full text-left p-gutter-md rounded border transition-colors flex items-start gap-gutter-sm ${
                          checked
                            ? 'bg-light-surface-container-low border-light-primary text-light-on-surface'
                            : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low text-light-on-surface'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 font-mono text-mono-md ${
                            checked
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'border-light-outline-variant text-light-on-surface-variant'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="font-body text-body-md pt-0.5">{opt.optionText}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() =>
                        void persistAnswer(
                          activeQuestion.id,
                          activeResponse?.selectedOptionId ?? null,
                          !activeResponse?.markedForReview
                        )
                      }
                      className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md ${
                        activeResponse?.markedForReview
                          ? 'bg-light-primary-container text-light-on-primary-container border-light-primary'
                          : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {activeResponse?.markedForReview
                        ? 'Marked for Review'
                        : 'Mark for Review'}
                    </button>
                    <button
                      type="button"
                      disabled={!activeResponse?.selectedOptionId}
                      onClick={() =>
                        void persistAnswer(
                          activeQuestion.id,
                          null,
                          Boolean(activeResponse?.markedForReview)
                        )
                      }
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface disabled:opacity-40"
                    >
                      Clear Response
                    </button>
                  </div>

                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-lg disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx >= runner.questions.length - 1}
                      onClick={() =>
                        setCurrentIdx((i) => Math.min(runner.questions.length - 1, i + 1))
                      }
                      className="px-gutter-md py-gutter-xs rounded bg-light-secondary text-light-on-secondary font-label text-label-lg disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Question Navigation Panel */}
          <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-md text-light-on-surface">
              Question Navigator
            </h2>

            <div className="grid grid-cols-3 gap-gutter-xs text-center font-label text-label-sm">
              <div className="p-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container">
                <div className="font-headline text-title-md tabular-nums">{answeredCount}</div>
                <div>Answered</div>
              </div>
              <div className="p-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant">
                <div className="font-headline text-title-md tabular-nums">{unansweredCount}</div>
                <div>Unanswered</div>
              </div>
              <div className="p-gutter-xs rounded bg-light-primary-container text-light-on-primary-container">
                <div className="font-headline text-title-md tabular-nums">{markedCount}</div>
                <div>Review</div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-gutter-xs">
              {runner.questions.map((q, idx) => {
                const resp = runner.responses.find((r) => r.questionId === q.id);
                const isCurrent = idx === currentIdx;
                const isMarked = Boolean(resp?.markedForReview);
                const isAnswered = Boolean(resp?.selectedOptionId);

                let styleCls =
                  'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant';
                if (isMarked) {
                  styleCls =
                    'bg-light-primary-container border-light-primary text-light-on-primary-container';
                } else if (isAnswered) {
                  styleCls =
                    'bg-light-secondary-container border-light-secondary text-light-on-secondary-container';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    aria-label={`Question ${idx + 1} ${
                      isMarked ? 'marked for review' : isAnswered ? 'answered' : 'unanswered'
                    }`}
                    className={`h-10 rounded border font-mono text-mono-md tabular-nums ${styleCls} ${
                      isCurrent ? 'ring-2 ring-light-primary' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-gutter-xs border-t border-light-outline-variant flex flex-col gap-1 font-label text-label-sm text-light-on-surface-variant">
              <span>Passing Threshold: {runner.attempt.passingPercentage}%</span>
              <span>Total Marks: {runner.attempt.totalMarks}</span>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  /* -------------------- RESULT & REVIEW VIEW -------------------- */
  if (runner && runner.attempt.status !== 'in_progress') {
    const att = runner.attempt;
    return (
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-secondary">
              {att.category} ·{' '}
              {att.status === 'auto_submitted' ? 'Auto-Submitted on Timer Expiry' : 'Submitted'}
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {att.testTitle} — Result
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setRunner(null);
              void loadLobby();
            }}
            className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container"
          >
            All Mock Tests
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md"
          >
            {errorMsg}
          </div>
        )}

        {/* Result Summary Card */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-sm border-b border-light-outline-variant">
            <div className="flex items-baseline gap-gutter-md">
              <span className="font-headline text-display-lg text-light-on-surface tabular-nums">
                {att.percentage}%
              </span>
              <span className="font-mono text-title-md text-light-on-surface-variant tabular-nums">
                ({att.obtainedMarks} / {att.totalMarks} marks)
              </span>
            </div>
            <span
              className={`px-gutter-md py-gutter-xs rounded font-label text-label-lg ${
                att.passed
                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                  : 'bg-light-error-container text-light-on-error-container'
              }`}
            >
              {att.passed ? 'PASSED' : 'FAILED'} (Required: {att.passingPercentage}%)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
            <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Correct Answers
              </span>
              <p className="font-headline text-headline-md text-light-secondary tabular-nums">
                {att.correctAnswers}
              </p>
            </div>
            <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Incorrect Answers
              </span>
              <p className="font-headline text-headline-md text-light-error tabular-nums">
                {att.incorrectAnswers}
              </p>
            </div>
            <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Unanswered
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {att.unansweredCount}
              </p>
            </div>
            <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Time Taken
              </span>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {formatDurationSeconds(att.timeTakenSeconds)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="button"
              onClick={() => {
                setShowReviewSection(true);
                window.setTimeout(
                  () => reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth' }),
                  50
                );
              }}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container"
            >
              Review Answers
            </button>

            {att.allowRetake && (
              <button
                type="button"
                onClick={() => void handleStartOrResume(att.testId)}
                className="px-gutter-md py-gutter-xs rounded bg-light-secondary text-light-on-secondary font-label text-label-lg"
              >
                Retake Test
              </button>
            )}

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadResultPdf(att.id)}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60"
            >
              {downloadingPdf ? 'Generating PDF...' : 'Download Result as PDF'}
            </button>

            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container"
            >
              Back to Dashboard
            </button>
          </div>
        </section>

        {/* Question-wise Breakdown */}
        {showReviewSection && runner.review && (
          <section
            ref={reviewSectionRef}
            aria-label="Question-wise Answer Review"
            className="flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Question-wise Answer Review
            </h2>
            {runner.review.map((item, idx) => {
              const statusLabel =
                item.selectedOptionId === null
                  ? 'Unanswered'
                  : item.isCorrect
                  ? 'Correct'
                  : 'Incorrect';
              return (
                <article
                  key={item.questionId}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-lg text-light-on-surface-variant">
                      Question {idx + 1}
                    </span>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-sm font-label text-label-md tabular-nums ${
                        item.isCorrect
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : item.selectedOptionId === null
                          ? 'bg-light-surface-container text-light-on-surface-variant'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {statusLabel} ({item.marksAwarded >= 0 ? `+${item.marksAwarded}` : item.marksAwarded} marks)
                    </span>
                  </div>

                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    {item.questionText}
                  </h3>

                  <ul className="flex flex-col gap-1">
                    {item.options.map((opt) => {
                      const isChosen = opt.id === item.selectedOptionId;
                      return (
                        <li
                          key={opt.id}
                          className={`px-gutter-sm py-gutter-xs rounded border font-body text-body-md flex items-center justify-between gap-2 ${
                            opt.isCorrect
                              ? 'bg-light-secondary-container border-light-secondary text-light-on-secondary-container'
                              : isChosen
                              ? 'bg-light-error-container border-light-error text-light-on-error-container'
                              : 'border-light-outline-variant text-light-on-surface'
                          }`}
                        >
                          <span>{opt.optionText}</span>
                          <span className="font-label text-label-sm shrink-0">
                            {opt.isCorrect
                              ? isChosen
                                ? 'Your Answer (Correct)'
                                : 'Correct Answer'
                              : isChosen
                              ? 'Your Answer'
                              : ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  <p className="font-body text-body-md text-light-on-surface-variant pt-gutter-xs border-t border-light-outline-variant">
                    <strong className="font-label text-light-on-surface">Explanation: </strong>
                    {item.explanation}
                  </p>
                </article>
              );
            })}
          </section>
        )}
      </div>
    );
  }

  /* -------------------- LOBBY VIEW -------------------- */
  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Mock Test Centre
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Take timed, exam-style assessments with server-enforced countdowns, auto-save, review
            flags, and downloadable PDF score reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container self-start sm:self-auto"
        >
          Back to Dashboard
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-md"
        >
          {errorMsg}
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-gutter-md py-gutter-xs rounded border font-label text-label-md ${
              categoryFilter === cat
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Loading mock tests...
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {visibleTests.map((t) => {
            const retakeBlocked = t.attemptCount > 0 && !t.allowRetake && !t.activeAttemptId;
            return (
              <article
                key={t.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-secondary">
                      {t.category}
                    </span>
                    <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {t.durationMinutes} min · {t.questionCount} Qs · {t.totalMarks} marks
                    </span>
                  </div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">{t.title}</h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {t.description}
                  </p>
                </div>

                <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-label text-label-sm text-light-on-surface-variant">
                    <span>
                      Pass: {t.passingPercentage}% · +{t.marksPerQuestion}/Q
                    </span>
                    <span>
                      {t.negativeMarkingEnabled
                        ? `Negative marking: -${t.negativeMarksPerWrong}`
                        : 'No negative marking'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      {t.bestPercentage !== null
                        ? `Best: ${t.bestPercentage}% (${t.attemptCount} ${
                            t.attemptCount === 1 ? 'attempt' : 'attempts'
                          })`
                        : 'Not attempted yet'}
                    </span>
                    <button
                      type="button"
                      disabled={retakeBlocked}
                      onClick={() => void handleStartOrResume(t.id)}
                      className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50"
                    >
                      {t.activeAttemptId
                        ? 'Resume Attempt'
                        : retakeBlocked
                        ? 'Attempt Completed'
                        : t.attemptCount > 0
                        ? 'Retake Test'
                        : 'Start Mock Test'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Past Exam Attempts */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-title-lg text-light-on-surface">
          Mock Test Attempt History
        </h2>
        {history.length === 0 ? (
          <p className="font-body text-body-md text-light-on-surface-variant">
            No completed mock test attempts yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
                  <th className="py-gutter-xs pr-gutter-md font-medium">Mock Test</th>
                  <th className="py-gutter-xs pr-gutter-md font-medium">Score</th>
                  <th className="py-gutter-xs pr-gutter-md font-medium">Status</th>
                  <th className="py-gutter-xs pr-gutter-md font-medium">Time</th>
                  <th className="py-gutter-xs text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                {history.map((att) => (
                  <tr key={att.id}>
                    <td className="py-gutter-xs pr-gutter-md">
                      <div className="font-label text-label-lg text-light-on-surface">
                        {att.testTitle}
                      </div>
                      <div className="font-label text-label-sm text-light-on-surface-variant">
                        {att.category} · {(att.submittedAt ?? att.startedAt).slice(0, 16).replace('T', ' ')}
                      </div>
                    </td>
                    <td className="py-gutter-xs pr-gutter-md tabular-nums">
                      {att.obtainedMarks}/{att.totalMarks} ({att.percentage}%)
                    </td>
                    <td className="py-gutter-xs pr-gutter-md">
                      <span
                        className={`font-label text-label-md ${
                          att.passed ? 'text-light-secondary' : 'text-light-error'
                        }`}
                      >
                        {att.passed ? 'Passed' : 'Failed'}
                      </span>
                    </td>
                    <td className="py-gutter-xs pr-gutter-md tabular-nums text-light-on-surface-variant">
                      {formatDurationSeconds(att.timeTakenSeconds)}
                    </td>
                    <td className="py-gutter-xs text-right">
                      <div className="inline-flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => void handleOpenAttemptResult(att.id)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md hover:bg-light-surface-container"
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadResultPdf(att.id)}
                          className="px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-md hover:bg-light-surface-container"
                        >
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
