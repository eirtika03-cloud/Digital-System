import React, { useEffect } from 'react';
import {
  formatMinutesAsHoursMinutes,
  formatSecondsHMS,
  useFocusLedger,
} from '../context/FocusLedgerContext';

export function DashboardView() {
  const {
    navigate,
    subjects,
    ledger,
    todayStudyMinutes,
    todayDistractionMinutes,
    todayInterruptionsCount,
    todayFocusRatio,
    weeklyStudyMinutes,
    timerSeconds,
    timerRunning,
    toggleTimerRunning,
    activeSubjectId,
    activeTopicId,
    plannerBlocks,
    preferences,
    learningSummary,
    refreshLearningSummary,
  } = useFocusLedger();

  useEffect(() => {
    void refreshLearningSummary();
  }, [refreshLearningSummary]);

  const activeSubject = subjects.find((s) => s.id === activeSubjectId) ?? subjects[0];
  const activeTopic =
    activeSubject?.topics.find((t) => t.id === activeTopicId) ?? activeSubject?.topics[0];

  const targetSeconds = preferences.defaultFocusMinutes * 60;
  const blockProgressPct = Math.min(100, Math.round((timerSeconds / targetSeconds) * 100));

  const studySessionsTodayCount =
    1 + ledger.filter((e) => e.type === 'study').length;
  const dailyTargetPct = Math.min(100, Math.round((todayStudyMinutes / 300) * 100));

  const todayBlocks = plannerBlocks.filter((b) => b.dayKey === 'wed');
  const recentDistractions = ledger.filter((e) => e.type === 'distraction').slice(0, 3);
  const topDistractionCategory = recentDistractions[0]?.subjectOrCategory.split(' ')[0] || 'Phone';

  const displayedSubjects = subjects.slice(0, 3);

  return (
    <>
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Wednesday, Dec 2 — Focus Ledger
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            {formatMinutesAsHoursMinutes(todayStudyMinutes)} deep focus logged today across{' '}
            {studySessionsTodayCount} sessions, with {todayDistractionMinutes}m lost to logged
            interruptions.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => navigate('timer')}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              play_arrow
            </span>
            <span>Open Study Timer</span>
          </button>
        </div>
      </header>

      {/* Top Productivity Self-Audit Strip */}
      <section
        aria-label="Daily Productivity Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Focus Ratio
            </span>
            <span
              role="status"
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md shrink-0"
            >
              +4%
            </span>
          </div>
          <p className="font-headline text-display-lg text-light-secondary tabular-nums">
            {todayFocusRatio}%
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            Active study vs. total time
          </span>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Active Study Today
            </span>
            <span
              className="material-symbols-outlined text-title-lg text-light-primary"
              aria-hidden="true"
            >
              schedule
            </span>
          </div>
          <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
            {formatMinutesAsHoursMinutes(todayStudyMinutes)}
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            Daily target: 5h 00m ({dailyTargetPct}%)
          </span>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Distraction Time
            </span>
            <span
              className="material-symbols-outlined text-title-lg text-light-error"
              aria-hidden="true"
            >
              notifications_off
            </span>
          </div>
          <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
            {todayDistractionMinutes}m
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            {todayInterruptionsCount} interruptions · Top: {topDistractionCategory}
          </span>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Weekly Goal Streak
            </span>
            <span
              className="material-symbols-outlined text-title-lg text-light-tertiary"
              aria-hidden="true"
            >
              local_fire_department
            </span>
          </div>
          <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
            6 days
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            {formatMinutesAsHoursMinutes(weeklyStudyMinutes)} / 25h weekly goal
          </span>
        </article>
      </section>

      {/* Active Focus Hero + Quick Distraction Logger */}
      <section
        aria-label="Active Focus Session"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center"
      >
        <div className="lg:col-span-7 flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span
              role="status"
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-variant text-light-on-surface-variant font-label text-label-md shrink-0"
            >
              {timerRunning ? 'Active Session' : 'Session Paused'}
            </span>
            <span className="font-label text-label-md text-light-on-surface-variant">
              {activeSubject?.name || 'Statistical Inference'} ·{' '}
              {activeTopic?.title.replace(' & Conjugates', '') || 'Bayesian Priors'}
            </span>
          </div>
          <div className="flex items-center gap-gutter-md">
            <span className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {formatSecondsHMS(timerSeconds)}
            </span>
            <span className="font-label text-label-md text-light-on-surface-variant">
              of {preferences.defaultFocusMinutes}m block
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
            <div
              className="h-full bg-light-primary rounded-full transition-all duration-300"
              style={{ width: `${blockProgressPct}%` }}
            />
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-wrap items-center lg:justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={toggleTimerRunning}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {timerRunning ? 'pause' : 'play_arrow'}
            </span>
            <span>{timerRunning ? 'Pause' : 'Resume'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('timer')}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
          >
            <span
              className="material-symbols-outlined text-title-lg text-light-primary"
              aria-hidden="true"
            >
              edit_note
            </span>
            <span>Log Distraction</span>
          </button>
        </div>
      </section>

      {/* Two-Column Workspace: Today's Smart Plan + Subject Exam Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Today's Smart Plan */}
        <section
          aria-label="Today's Smart Plan"
          className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Today&apos;s Smart Plan
              </h2>
              <p className="font-label text-label-md text-light-on-surface-variant">
                Prioritized by exam proximity &amp; topic difficulty
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('planner')}
              className="font-label text-label-lg text-light-primary hover:underline shrink-0"
            >
              View timetable
            </button>
          </header>

          <div className="flex flex-col gap-gutter-sm">
            {todayBlocks.length === 0 ? (
              <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-md">
                <span className="font-body text-body-md text-light-on-surface-variant">
                  No study blocks scheduled yet. Generate a Smart Plan after adding your subjects.
                </span>
                <button
                  type="button"
                  onClick={() => navigate('planner')}
                  className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap"
                >
                  Open Planner
                </button>
              </div>
            ) : (
              todayBlocks.map((block) => {
                const isDone = block.status === 'completed';
                const isActive = block.status === 'active';
                return (
                  <div
                    key={block.id}
                    className={`flex items-center justify-between gap-gutter-md p-gutter-md rounded border ${
                      isActive
                        ? 'bg-light-surface-variant border-light-primary'
                        : isDone
                        ? 'bg-light-surface-container-low border-light-outline-variant'
                        : 'bg-light-surface-container-lowest border-light-outline-variant'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-md min-w-0">
                      <span
                        className={`font-mono text-mono-md tabular-nums shrink-0 ${
                          isActive ? 'text-light-primary' : 'text-light-on-surface-variant'
                        }`}
                      >
                        {block.timeRange.replace(' – ', '–')}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-headline text-title-md text-light-on-surface truncate">
                          {block.title}
                        </span>
                        <span className="font-label text-label-md text-light-on-surface-variant truncate">
                          {block.metaLabel}
                        </span>
                      </div>
                    </div>
                    {isDone ? (
                      <span
                        role="status"
                        className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md shrink-0"
                      >
                        Completed
                      </span>
                    ) : isActive ? (
                      <span className="font-label text-label-md text-light-primary shrink-0">
                        In progress
                      </span>
                    ) : (
                      <span className="font-label text-label-md text-light-on-surface-variant shrink-0">
                        Scheduled
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Subject Exam Progress & Recent Distractions */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <section
            aria-label="Subjects and Exam Proximity"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Subjects &amp; Exam Dates
              </h2>
              <button
                type="button"
                onClick={() => navigate('subjects')}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Manage
              </button>
            </div>
            <div className="flex flex-col gap-gutter-md">
              {displayedSubjects.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No subjects added yet. Click Manage to add your first course and exam date.
                </p>
              ) : (
                displayedSubjects.map((subj, idx) => {
                  const completedTopics =
                    subj.baseCompletedOffset + subj.topics.filter((t) => t.completed).length;
                  const totalTopics = subj.baseTotalOffset + subj.topics.length;
                  const pct =
                    totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
                  return (
                    <div key={subj.id} className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-headline text-title-md text-light-on-surface">
                          {subj.name}
                        </span>
                        <span
                          className={`font-label text-label-md ${
                            idx === 0 ? 'text-light-primary' : 'text-light-on-surface-variant'
                          }`}
                        >
                          {subj.examPrefix} {subj.examDate}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                        <div
                          className="h-full bg-light-secondary rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                        {completedTopics} of {totalTopics} topics ·{' '}
                        {formatMinutesAsHoursMinutes(subj.loggedMinutes)} logged
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section
            aria-label="Recent Distractions"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Recent Distractions
              </h2>
              <span className="font-mono text-mono-md text-light-error tabular-nums">
                {todayDistractionMinutes}m today
              </span>
            </div>
            {recentDistractions.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant">
                No distractions logged today.
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {recentDistractions.map((item, idx) => (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-gutter-sm py-gutter-xs ${
                      idx < recentDistractions.length - 1
                        ? 'border-b border-light-outline-variant'
                        : ''
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface">
                        {item.subjectOrCategory}
                      </span>
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        {item.noteOrTopic} · {item.time}
                      </span>
                    </div>
                    <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {item.durationMinutes}m
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Learning Zone: Integrated Learning Modules */}
      <section aria-label="Learning Zone" className="flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Learning Zone
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Quizzes, spaced-repetition flashcards, hands-on practice exercises, and timed mock exams.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Interactive Quizzes
                </span>
                <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
                  quiz
                </span>
              </div>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {learningSummary?.quizzes.averageScorePercent !== null &&
                learningSummary?.quizzes.averageScorePercent !== undefined
                  ? `${learningSummary.quizzes.averageScorePercent}% avg`
                  : `${learningSummary?.quizzes.availableCount ?? 0} quizzes`}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                {learningSummary?.quizzes.availableCount ?? 0} available ·{' '}
                {learningSummary?.quizzes.attemptsCount ?? 0} attempts
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('quizzes')}
              className="w-full px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change whitespace-nowrap"
            >
              Open Quizzes
            </button>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Smart Flashcards
                </span>
                <span className="material-symbols-outlined text-title-lg text-light-secondary" aria-hidden="true">
                  style
                </span>
              </div>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {learningSummary?.flashcards.dueTodayCount ?? 0} due today
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                {learningSummary?.flashcards.learnedCards ?? 0} of{' '}
                {learningSummary?.flashcards.totalCards ?? 0} learned (
                {learningSummary?.flashcards.progressPercent ?? 0}%)
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('flashcards')}
              className="w-full px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change whitespace-nowrap"
            >
              Study Flashcards
            </button>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Practice Arena
                </span>
                <span className="material-symbols-outlined text-title-lg text-light-tertiary" aria-hidden="true">
                  code
                </span>
              </div>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {learningSummary?.practice.completedCount ?? 0} /{' '}
                {learningSummary?.practice.totalQuestions ?? 0} solved
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                {learningSummary?.practice.pendingCount ?? 0} pending ·{' '}
                {learningSummary?.practice.accuracyPercent ?? 0}% accuracy
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('practice')}
              className="w-full px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change whitespace-nowrap"
            >
              Open Practice Arena
            </button>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Mock Test Centre
                </span>
                <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
                  assignment
                </span>
              </div>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {learningSummary?.mockTests.bestPercentage !== null &&
                learningSummary?.mockTests.bestPercentage !== undefined
                  ? `${learningSummary.mockTests.bestPercentage}% best`
                  : `${learningSummary?.mockTests.publishedCount ?? 0} exams`}
              </p>
              <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                {learningSummary?.mockTests.publishedCount ?? 0} exams ·{' '}
                {learningSummary?.mockTests.passedCount ?? 0} passed
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('mock-tests')}
              className="w-full px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
            >
              Enter Exam Hall
            </button>
          </article>
        </div>
      </section>
    </>
  );
}
