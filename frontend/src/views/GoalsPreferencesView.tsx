import React, { useState } from 'react';
import { formatMinutesAsHoursMinutes, useFocusLedger } from '../context/FocusLedgerContext';

export function GoalsPreferencesView() {
  const {
    goals,
    addGoal,
    preferences,
    savePreferences,
    weeklyStudyMinutes,
    todayDistractionMinutes,
  } = useFocusLedger();

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [focusMins, setFocusMins] = useState(String(preferences.defaultFocusMinutes));
  const [breakMins, setBreakMins] = useState(String(preferences.breakMinutes));
  const [reminderEnabled, setReminderEnabled] = useState(preferences.distractionReminderEnabled);
  const [savedToast, setSavedToast] = useState('');

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    await addGoal(newGoalTitle);
    setNewGoalTitle('');
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    const f = Math.max(15, Math.min(120, parseInt(focusMins, 10) || 50));
    const b = Math.max(5, Math.min(30, parseInt(breakMins, 10) || 10));
    await savePreferences({
      defaultFocusMinutes: f,
      breakMinutes: b,
      distractionReminderEnabled: reminderEnabled,
      distractionThresholdMinutes: preferences.distractionThresholdMinutes,
    });
    setSavedToast('Preferences saved to your student profile.');
  };

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Study Goals &amp; Preferences
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Set weekly study targets, distraction caps, and your default focus-break cadence.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Active Goals List */}
        <section
          aria-label="Active Study Goals"
          className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Active Study Goals
          </h2>

          <div className="flex flex-col gap-gutter-md">
            {goals.map((goal) => {
              let pct = 10;
              let progressText = goal.unitLabel;
              let statusText = goal.statusLabel;
              let barColor = 'bg-light-secondary';

              if (goal.kind === 'weekly-hours') {
                pct = Math.min(100, Math.round((weeklyStudyMinutes / goal.targetValue) * 100));
                progressText = `${formatMinutesAsHoursMinutes(weeklyStudyMinutes)} / ${goal.unitLabel}`;
                statusText = pct >= 100 ? 'Completed' : 'On track';
              } else if (goal.kind === 'distraction-cap') {
                pct = Math.min(
                  100,
                  Math.round((todayDistractionMinutes / goal.targetValue) * 100)
                );
                progressText = `${todayDistractionMinutes}m / ${goal.unitLabel}`;
                statusText =
                  todayDistractionMinutes <= goal.targetValue ? 'Achieved today' : 'Cap exceeded';
                barColor = 'bg-light-primary';
              }

              return (
                <article
                  key={goal.id}
                  className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-headline text-title-md text-light-on-surface">
                      {goal.title}
                    </span>
                    <span
                      className={`inline-flex px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md shrink-0 ${
                        goal.kind === 'custom'
                          ? 'bg-light-surface-variant text-light-on-surface-variant'
                          : 'bg-light-secondary-container text-light-on-secondary-container'
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-full transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                    {progressText}
                  </span>
                </article>
              );
            })}
          </div>

          <form
            onSubmit={handleAddGoal}
            className="pt-gutter-md border-t border-light-outline-variant flex flex-col sm:flex-row gap-gutter-sm"
          >
            <input
              type="text"
              required
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="New goal (e.g. Finish 9 Statistical Inference topics)"
              className="flex-1 px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
            />
            <button
              type="submit"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change shrink-0 whitespace-nowrap"
            >
              Add Goal
            </button>
          </form>
        </section>

        {/* Availability & Focus Preferences */}
        <section
          aria-label="Availability and Focus Preferences"
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Focus &amp; Break Preferences
          </h2>
          <form onSubmit={handleSavePrefs} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Default focus block (minutes)
              </span>
              <input
                type="number"
                min={15}
                max={120}
                value={focusMins}
                onChange={(e) => {
                  setFocusMins(e.target.value);
                  setSavedToast('');
                }}
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Break duration (minutes)
              </span>
              <input
                type="number"
                min={5}
                max={30}
                value={breakMins}
                onChange={(e) => {
                  setBreakMins(e.target.value);
                  setSavedToast('');
                }}
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none tabular-nums"
              />
            </label>
            <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => {
                  setReminderEnabled(e.target.checked);
                  setSavedToast('');
                }}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span className="font-body text-body-md text-light-on-surface">
                Send reminder when distraction exceeds {preferences.distractionThresholdMinutes}m
              </span>
            </label>
            <button
              type="submit"
              className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              Save Preferences
            </button>
            {savedToast && (
              <span className="font-label text-label-md text-light-secondary">{savedToast}</span>
            )}
          </form>
        </section>
      </div>
    </>
  );
}
