import React, { useState } from 'react';
import {
  formatMinutesAsHoursMinutes,
  formatSecondsHMS,
  useFocusLedger,
} from '../context/FocusLedgerContext';

export function StudyTimerView() {
  const {
    subjects,
    ledger,
    timerSeconds,
    timerRunning,
    timerMode,
    activeSubjectId,
    activeTopicId,
    toggleTimerRunning,
    setTimerMode,
    setActiveSubjectId,
    setActiveTopicId,
    saveStudySession,
    logDistraction,
    preferences,
  } = useFocusLedger();

  const [timerFeedback, setTimerFeedback] = useState('');
  const [distCategory, setDistCategory] = useState('Phone notifications');
  const [distDuration, setDistDuration] = useState('8');
  const [distNote, setDistNote] = useState('');
  const [distSavedNote, setDistSavedNote] = useState('');

  const selectedSubject = subjects.find((s) => s.id === activeSubjectId) ?? subjects[0];
  const topicsForSubject = selectedSubject?.topics ?? [];

  const handleStopAndSave = async () => {
    try {
      const saved = await saveStudySession();
      setTimerFeedback(
        `Session saved (+${saved.durationMinutes}m logged to ${saved.subjectName})`
      );
    } catch (err) {
      setTimerFeedback(err instanceof Error ? err.message : 'Unable to save session.');
    }
  };

  const handleDistractionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseInt(distDuration, 10) || 5;
    try {
      await logDistraction(distCategory, mins, distNote);
      setDistNote('');
      setDistSavedNote(`Logged ${mins}m interruption (${distCategory}).`);
    } catch (err) {
      setDistSavedNote(err instanceof Error ? err.message : 'Unable to log distraction.');
    }
  };

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Study Timer &amp; Distraction Tracker
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Select a subject and topic, track active study duration, and log interruptions in real
            time.
          </p>
        </div>
        <div className="inline-flex rounded bg-light-surface-container-low p-gutter-xs border border-light-outline-variant shrink-0">
          <button
            type="button"
            onClick={() => {
              setTimerMode('study');
              setTimerFeedback('Study Mode active');
            }}
            className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg whitespace-nowrap ${
              timerMode === 'study'
                ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Study Mode
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerMode('focus-50-10');
              setTimerFeedback(
                `Focus ${preferences.defaultFocusMinutes}/${preferences.breakMinutes} cadence active`
              );
            }}
            className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg whitespace-nowrap ${
              timerMode === 'focus-50-10'
                ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Focus {preferences.defaultFocusMinutes}/{preferences.breakMinutes}
          </button>
        </div>
      </header>

      {/* Main Split: Live Timer Left + Manual Distraction Logger Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Live Study Timer Card */}
        <section
          aria-label="Study Session Timer"
          className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-lg"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Subject</span>
              <select
                value={selectedSubject?.id ?? ''}
                onChange={(e) => setActiveSubjectId(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              >
                {subjects.map((subj) => (
                  <option key={subj.id} value={subj.id}>
                    {subj.name} ({subj.examPrefix} {subj.examDate})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Topic</span>
              <select
                value={activeTopicId}
                onChange={(e) => setActiveTopicId(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              >
                {topicsForSubject.length > 0 ? (
                  topicsForSubject.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))
                ) : (
                  <option value="">General Review</option>
                )}
              </select>
            </label>
          </div>

          <div className="py-gutter-xl px-gutter-lg rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col items-center justify-center gap-gutter-sm text-center">
            <span
              role="status"
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-variant text-light-on-surface-variant font-label text-label-md"
            >
              {timerRunning
                ? 'Recording Active Study'
                : timerSeconds === 0
                ? 'Session Saved'
                : 'Timer Paused'}
            </span>
            <div className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {formatSecondsHMS(timerSeconds)}
            </div>
            <p className="font-label text-label-md text-light-on-surface-variant">
              Started at 10:00 · Target block: {preferences.defaultFocusMinutes}m
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={toggleTimerRunning}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {timerRunning ? 'pause' : 'play_arrow'}
                </span>
                <span>{timerRunning ? 'Pause Timer' : 'Resume Timer'}</span>
              </button>
              <button
                type="button"
                onClick={handleStopAndSave}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
              >
                <span
                  className="material-symbols-outlined text-title-lg text-light-secondary"
                  aria-hidden="true"
                >
                  stop_circle
                </span>
                <span>Stop &amp; Save Session</span>
              </button>
            </div>
            {timerFeedback && (
              <span className="font-label text-label-md text-light-secondary">{timerFeedback}</span>
            )}
          </div>
        </section>

        {/* Manual Distraction Logger */}
        <section
          aria-label="Manual Distraction Logger"
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Log a Distraction
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Record interruptions honestly so your productivity ratio stays accurate.
            </p>
          </div>

          <form onSubmit={handleDistractionSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Category</span>
              <select
                value={distCategory}
                onChange={(e) => setDistCategory(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              >
                <option value="Phone notifications">Phone notifications</option>
                <option value="Social media / web">Social media / web</option>
                <option value="Email / messaging">Email / messaging</option>
                <option value="Environment noise">Environment noise</option>
                <option value="Fatigue / break overrun">Fatigue / break overrun</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Duration (minutes)
              </span>
              <input
                type="number"
                min={1}
                max={180}
                value={distDuration}
                onChange={(e) => setDistDuration(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none tabular-nums"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Context note</span>
              <input
                type="text"
                value={distNote}
                onChange={(e) => setDistNote(e.target.value)}
                placeholder="e.g. Checked advisor message mid-derivation"
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </label>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
            >
              <span>Save Distraction Record</span>
            </button>

            {distSavedNote && (
              <span className="font-label text-label-md text-light-secondary">{distSavedNote}</span>
            )}
          </form>
        </section>
      </div>

      {/* Today's Logged Sessions & Distractions Table */}
      <section
        aria-label="Today's Session and Distraction Log"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Today&apos;s Study &amp; Distraction Ledger
          </h2>
          <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
            Dec 2 · {ledger.length} entries
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant text-light-on-surface-variant font-label text-label-md">
                <th className="py-gutter-sm pr-gutter-md font-medium">Time</th>
                <th className="py-gutter-sm pr-gutter-md font-medium">Type</th>
                <th className="py-gutter-sm pr-gutter-md font-medium">Subject / Category</th>
                <th className="py-gutter-sm pr-gutter-md font-medium">Topic or Note</th>
                <th className="py-gutter-sm text-right font-medium">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
              {ledger.map((row) => {
                const isStudy = row.type === 'study';
                return (
                  <tr key={row.id}>
                    <td className="py-gutter-sm pr-gutter-md font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {row.time}
                    </td>
                    <td className="py-gutter-sm pr-gutter-md">
                      <span
                        className={`inline-flex px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap ${
                          isStudy
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'bg-light-error-container text-light-on-error-container'
                        }`}
                      >
                        {isStudy ? 'Study Session' : 'Distraction'}
                      </span>
                    </td>
                    <td className="py-gutter-sm pr-gutter-md font-label text-label-lg text-light-on-surface">
                      {row.subjectOrCategory}
                    </td>
                    <td className="py-gutter-sm pr-gutter-md text-light-on-surface-variant">
                      {row.noteOrTopic}
                    </td>
                    <td
                      className={`py-gutter-sm text-right font-mono text-mono-md tabular-nums ${
                        isStudy ? 'text-light-secondary' : 'text-light-error'
                      }`}
                    >
                      {isStudy ? '+' : '-'}
                      {formatMinutesAsHoursMinutes(row.durationMinutes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
