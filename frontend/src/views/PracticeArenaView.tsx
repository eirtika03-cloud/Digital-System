import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';
import { apiFetch } from '../lib/api';
import {
  PracticeCategoryDto,
  PracticeDifficulty,
  PracticeExerciseType,
  PracticeQuestionDto,
  PracticeStatsDto,
  PracticeSubmissionResultDto,
} from '../types';

interface PracticeHistoryItem {
  submissionId: string;
  questionId: string;
  questionTitle: string;
  categoryName: string;
  exerciseType: PracticeExerciseType;
  submissionMode: string;
  status: string;
  scorePercent: number;
  feedback: string;
  submittedAt: string;
}

interface PracticeListResponse {
  categories: PracticeCategoryDto[];
  questions: PracticeQuestionDto[];
  stats: PracticeStatsDto;
  history: PracticeHistoryItem[];
}

export function PracticeArenaView() {
  const { refreshLearningSummary, navigate } = useFocusLedger();

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<PracticeCategoryDto[]>([]);
  const [questions, setQuestions] = useState<PracticeQuestionDto[]>([]);
  const [stats, setStats] = useState<PracticeStatsDto | null>(null);
  const [history, setHistory] = useState<PracticeHistoryItem[]>([]);

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | PracticeDifficulty>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | PracticeExerciseType>('All');

  const [selectedQuestionId, setSelectedQuestionId] = useState<string>('');
  const [answerText, setAnswerText] = useState('');
  const [showExplanation, setShowExplanation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusBanner, setStatusBanner] = useState('');
  const [latestOutcome, setLatestOutcome] = useState<PracticeSubmissionResultDto | null>(null);

  const loadPractice = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<PracticeListResponse>('/api/practice');
      setCategories(data.categories);
      setQuestions(data.questions);
      setStats(data.stats);
      setHistory(data.history);
      setSelectedQuestionId((prev) => {
        if (prev && data.questions.some((q) => q.id === prev)) return prev;
        return data.questions[0]?.id ?? '';
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Practice Arena.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPractice();
  }, [loadPractice]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (categoryFilter !== 'All' && q.categoryName !== categoryFilter) return false;
      if (difficultyFilter !== 'All' && q.difficulty !== difficultyFilter) return false;
      if (typeFilter !== 'All' && q.exerciseType !== typeFilter) return false;
      return true;
    });
  }, [questions, categoryFilter, difficultyFilter, typeFilter]);

  const selectedQuestion = useMemo(() => {
    return (
      filteredQuestions.find((q) => q.id === selectedQuestionId) ??
      questions.find((q) => q.id === selectedQuestionId) ??
      filteredQuestions[0] ??
      null
    );
  }, [filteredQuestions, questions, selectedQuestionId]);

  useEffect(() => {
    if (!selectedQuestion) return;
    setErrorMsg('');
    setStatusBanner('');
    setShowExplanation(false);
    setLatestOutcome(selectedQuestion.latestResult);
    if (selectedQuestion.latestResult?.submittedCodeOrText) {
      setAnswerText(selectedQuestion.latestResult.submittedCodeOrText);
    } else if (selectedQuestion.exerciseType === 'programming') {
      setAnswerText(selectedQuestion.starterCode || '');
    } else {
      setAnswerText('');
    }
  }, [selectedQuestion?.id]);

  const handleSelectQuestion = (q: PracticeQuestionDto) => {
    setSelectedQuestionId(q.id);
  };

  const handleResetStarter = () => {
    if (!selectedQuestion) return;
    setAnswerText(
      selectedQuestion.exerciseType === 'programming' ? selectedQuestion.starterCode : ''
    );
    setStatusBanner('');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuestion) return;
    if (answerText.trim().length < 10) {
      setErrorMsg('Please write a complete solution or explanation (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setStatusBanner('');
    try {
      const res = await apiFetch<{
        result: PracticeSubmissionResultDto;
        questions: PracticeQuestionDto[];
        stats: PracticeStatsDto;
      }>(`/api/practice/questions/${encodeURIComponent(selectedQuestion.id)}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answer: answerText }),
      });

      setQuestions(res.questions);
      setStats(res.stats);
      setLatestOutcome(res.result);
      setStatusBanner(
        selectedQuestion.exerciseType === 'programming'
          ? 'Solution saved in Code-Writing & Manual Evaluation Mode for instructor review.'
          : `Theory response evaluated against rubric criteria (${res.result.scorePercent}%).`
      );
      await loadPractice();
      await refreshLearningSummary();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit response.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Practice Arena
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Work through beginner, intermediate, and advanced programming and theory problems across
            computer science fundamentals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container self-start sm:self-auto"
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

      {statusBanner && (
        <div className="px-gutter-md py-gutter-sm rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-md">
          {statusBanner}
        </div>
      )}

      {/* Top Metrics Strip */}
      {stats && (
        <section
          aria-label="Practice Arena Metrics"
          className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
        >
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Exercises Attempted
            </span>
            <p className="font-headline text-display-md text-light-on-surface tabular-nums">
              {stats.attemptedCount} / {stats.totalQuestions}
            </p>
          </article>
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Completed Exercises
            </span>
            <p className="font-headline text-display-md text-light-secondary tabular-nums">
              {stats.completedCount}
            </p>
          </article>
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Pending Exercises
            </span>
            <p className="font-headline text-display-md text-light-primary tabular-nums">
              {stats.pendingCount}
            </p>
          </article>
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Evaluated Accuracy
            </span>
            <p className="font-headline text-display-md text-light-on-surface tabular-nums">
              {stats.accuracyPercent}%
            </p>
          </article>
        </section>
      )}

      {/* Filter Bar */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-end gap-gutter-md">
        <label className="flex flex-col gap-1 min-w-[210px] flex-1">
          <span className="font-label text-label-md text-light-on-surface-variant">Category</span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface"
          >
            <option value="All">All Categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 min-w-[160px]">
          <span className="font-label text-label-md text-light-on-surface-variant">Difficulty</span>
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as 'All' | PracticeDifficulty)}
            className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface"
          >
            <option value="All">All Levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 min-w-[160px]">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Exercise Type
          </span>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | PracticeExerciseType)}
            className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface"
          >
            <option value="All">Programming &amp; Theory</option>
            <option value="programming">Programming</option>
            <option value="theory">Theory</option>
          </select>
        </label>
      </section>

      {loading ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Loading practice exercises...
        </div>
      ) : (
        <>
          {/* Main Split Workspace */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            {/* Left Problem Selector List */}
            <aside className="xl:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm max-h-[680px] overflow-y-auto">
              <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant">
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Exercises ({filteredQuestions.length})
                </h2>
              </div>

              {filteredQuestions.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant py-gutter-md">
                  No exercises match your selected filters.
                </p>
              ) : (
                filteredQuestions.map((q) => {
                  const isSelected = selectedQuestion?.id === q.id;
                  const status = q.latestResult?.status;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => handleSelectQuestion(q)}
                      className={`text-left p-gutter-sm rounded border transition-colors flex flex-col gap-1 ${
                        isSelected
                          ? 'bg-light-surface-container-low border-light-primary'
                          : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-secondary">
                          {q.categoryName} · {q.difficulty}
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                          {q.exerciseType}
                        </span>
                      </div>
                      <p className="font-label text-label-lg text-light-on-surface">{q.title}</p>
                      <div className="flex items-center justify-between text-label-sm font-label">
                        <span
                          className={
                            status === 'Completed'
                              ? 'text-light-secondary'
                              : status === 'Pending Review'
                              ? 'text-light-primary'
                              : status === 'Needs Improvement'
                              ? 'text-light-error'
                              : 'text-light-on-surface-variant'
                          }
                        >
                          {status ?? 'Not Attempted'}
                        </span>
                        {q.attemptCount > 0 && (
                          <span className="text-light-on-surface-variant tabular-nums">
                            {q.attemptCount} {q.attemptCount === 1 ? 'submission' : 'submissions'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </aside>

            {/* Right Exercise Details + Editor */}
            <section className="xl:col-span-8 flex flex-col gap-gutter-md">
              {selectedQuestion ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-start justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-sm">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-secondary">
                        {selectedQuestion.categoryName} · {selectedQuestion.difficulty} ·{' '}
                        {selectedQuestion.exerciseType === 'programming'
                          ? 'Programming'
                          : 'Theoretical'}
                      </span>
                      <h2 className="font-headline text-headline-md text-light-on-surface">
                        {selectedQuestion.title}
                      </h2>
                    </div>

                    {latestOutcome && (
                      <span
                        className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md ${
                          latestOutcome.status === 'Completed'
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : latestOutcome.status === 'Needs Improvement'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-light-surface-container text-light-primary'
                        }`}
                      >
                        {latestOutcome.status}
                        {latestOutcome.evaluatedBy !== 'manual-pending'
                          ? ` (${latestOutcome.scorePercent}%)`
                          : ''}
                      </span>
                    )}
                  </div>

                  {/* Problem Statement */}
                  <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-label text-label-lg text-light-on-surface">
                      Problem Description
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface whitespace-pre-line">
                      {selectedQuestion.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Input Format
                      </span>
                      <p className="font-body text-body-md text-light-on-surface">
                        {selectedQuestion.inputFormat}
                      </p>
                    </div>
                    <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Expected Output
                      </span>
                      <p className="font-body text-body-md text-light-on-surface">
                        {selectedQuestion.expectedOutput}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Sample Input
                      </span>
                      <pre className="font-mono text-mono-md text-light-on-surface whitespace-pre-wrap">
                        {selectedQuestion.sampleInput}
                      </pre>
                    </div>
                    <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Sample Output
                      </span>
                      <pre className="font-mono text-mono-md text-light-on-surface whitespace-pre-wrap">
                        {selectedQuestion.sampleOutput}
                      </pre>
                    </div>
                  </div>

                  {/* Evaluation Criteria & Explanation */}
                  <div className="flex flex-col gap-gutter-xs p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-label-md text-light-on-surface">
                        Evaluation Criteria
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowExplanation((s) => !s)}
                        className="font-label text-label-md text-light-primary hover:underline"
                      >
                        {showExplanation ? 'Hide Reference Explanation' : 'View Reference Explanation'}
                      </button>
                    </div>
                    <ul className="list-disc pl-5 font-body text-body-md text-light-on-surface-variant flex flex-col gap-1">
                      {selectedQuestion.evaluationCriteria.map((crit, idx) => (
                        <li key={idx}>{crit}</li>
                      ))}
                    </ul>
                    {showExplanation && (
                      <div className="mt-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                        <span className="font-label text-label-md text-light-secondary block mb-1">
                          Explanation &amp; Guidance
                        </span>
                        <p className="font-body text-body-md text-light-on-surface whitespace-pre-line">
                          {selectedQuestion.explanation}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Mode Banner for Programming vs Theory */}
                  {selectedQuestion.exerciseType === 'programming' ? (
                    <div className="p-gutter-sm rounded border border-light-outline bg-light-surface-container-low flex items-start gap-gutter-sm">
                      <span
                        className="material-symbols-outlined text-title-md text-light-primary mt-0.5"
                        aria-hidden="true"
                      >
                        terminal
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-lg text-light-on-surface">
                          Code-Writing &amp; Manual Evaluation Mode (No Local Sandbox Configured)
                        </span>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          Arbitrary student code is never executed on the server for security. Write
                          your complete implementation below and submit it for manual instructor
                          evaluation.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low flex items-start gap-gutter-sm">
                      <span
                        className="material-symbols-outlined text-title-md text-light-secondary mt-0.5"
                        aria-hidden="true"
                      >
                        fact_check
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-lg text-light-on-surface">
                          Theory Rubric Evaluation Mode
                        </span>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          Your written answer is checked automatically against the configured rubric
                          criteria and can also be reviewed manually by an instructor.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Code / Answer Form */}
                  <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="practice-editor"
                        className="font-label text-label-lg text-light-on-surface"
                      >
                        {selectedQuestion.exerciseType === 'programming'
                          ? 'Your Code Solution'
                          : 'Your Written Answer'}
                      </label>
                      <button
                        type="button"
                        onClick={handleResetStarter}
                        className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
                      >
                        {selectedQuestion.exerciseType === 'programming'
                          ? 'Reset Starter Code'
                          : 'Clear Answer'}
                      </button>
                    </div>

                    <textarea
                      id="practice-editor"
                      rows={selectedQuestion.exerciseType === 'programming' ? 11 : 7}
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder={
                        selectedQuestion.exerciseType === 'programming'
                          ? 'Write your code solution here...'
                          : 'Explain your answer clearly covering every evaluation criterion...'
                      }
                      className={`w-full p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none ${
                        selectedQuestion.exerciseType === 'programming'
                          ? 'font-mono text-mono-md'
                          : 'font-body text-body-md'
                      }`}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Submissions are saved permanently to your student attempt history.
                      </span>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60"
                      >
                        {submitting
                          ? 'Saving...'
                          : selectedQuestion.exerciseType === 'programming'
                          ? 'Save & Submit for Manual Evaluation'
                          : 'Submit Answer for Criteria Evaluation'}
                      </button>
                    </div>
                  </form>

                  {/* Latest Evaluation Feedback Box */}
                  {latestOutcome && (
                    <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-headline text-title-md text-light-on-surface">
                          Latest Submission Status: {latestOutcome.status}
                        </span>
                        <span className="font-mono text-mono-md text-light-on-surface-variant">
                          Mode: {latestOutcome.submissionMode} · Score: {latestOutcome.scorePercent}%
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface">
                        {latestOutcome.feedback}
                      </p>

                      {latestOutcome.submissionMode === 'criteria-check' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                          <div>
                            <span className="font-label text-label-md text-light-secondary block mb-1">
                              Matched Criteria ({latestOutcome.matchedCriteria.length})
                            </span>
                            <ul className="list-disc pl-5 font-body text-body-sm text-light-on-surface">
                              {latestOutcome.matchedCriteria.length > 0 ? (
                                latestOutcome.matchedCriteria.map((c, idx) => (
                                  <li key={idx}>{c}</li>
                                ))
                              ) : (
                                <li className="text-light-on-surface-variant">None matched yet</li>
                              )}
                            </ul>
                          </div>
                          <div>
                            <span className="font-label text-label-md text-light-primary block mb-1">
                              Missing / Suggested Criteria ({latestOutcome.missingCriteria.length})
                            </span>
                            <ul className="list-disc pl-5 font-body text-body-sm text-light-on-surface">
                              {latestOutcome.missingCriteria.length > 0 ? (
                                latestOutcome.missingCriteria.map((c, idx) => (
                                  <li key={idx}>{c}</li>
                                ))
                              ) : (
                                <li className="text-light-secondary">All rubric criteria covered</li>
                              )}
                            </ul>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                  Select an exercise from the list to start practising.
                </div>
              )}
            </section>
          </div>

          {/* Topic-wise Performance & Attempt History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            {stats && (
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Topic-wise Performance
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant font-label text-label-md text-light-on-surface-variant">
                        <th className="py-gutter-xs pr-gutter-sm font-medium">Category</th>
                        <th className="py-gutter-xs pr-gutter-sm font-medium">Attempted</th>
                        <th className="py-gutter-xs pr-gutter-sm font-medium">Completed</th>
                        <th className="py-gutter-xs text-right font-medium">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                      {stats.topicPerformance.map((tp) => (
                        <tr key={tp.categoryId}>
                          <td className="py-gutter-xs pr-gutter-sm font-label text-label-lg text-light-on-surface">
                            {tp.categoryName}
                          </td>
                          <td className="py-gutter-xs pr-gutter-sm tabular-nums text-light-on-surface-variant">
                            {tp.attemptedCount} / {tp.totalQuestions}
                          </td>
                          <td className="py-gutter-xs pr-gutter-sm tabular-nums text-light-secondary">
                            {tp.completedCount}
                          </td>
                          <td className="py-gutter-xs text-right tabular-nums text-light-on-surface">
                            {tp.accuracyPercent}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Recent Practice Attempt History
              </h2>
              {history.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant py-gutter-sm">
                  No practice submissions recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-light-outline-variant">
                  {history.slice(0, 8).map((item) => (
                    <li
                      key={item.submissionId}
                      className="py-gutter-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <div className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => setSelectedQuestionId(item.questionId)}
                          className="text-left font-label text-label-lg text-light-on-surface hover:text-light-primary"
                        >
                          {item.questionTitle}
                        </button>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          {item.categoryName} · {item.submittedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <span
                        className={`font-label text-label-md tabular-nums ${
                          item.status === 'Completed'
                            ? 'text-light-secondary'
                            : item.status === 'Needs Improvement'
                            ? 'text-light-error'
                            : 'text-light-primary'
                        }`}
                      >
                        {item.status}
                        {item.scorePercent > 0 ? ` (${item.scorePercent}%)` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
