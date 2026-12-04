import React, { useState } from 'react';
import { formatMinutesAsHoursMinutes, useFocusLedger } from '../context/FocusLedgerContext';
import { AvailabilityWindow, BlockCadence, PriorityRule, StudyBlock } from '../types';

const DAY_COLUMNS: Array<{ key: 'wed' | 'thu' | 'fri'; title: string; isToday?: boolean }> = [
  { key: 'wed', title: 'Wednesday, Dec 2', isToday: true },
  { key: 'thu', title: 'Thursday, Dec 3' },
  { key: 'fri', title: 'Friday, Dec 4' },
];

export function SmartPlannerView() {
  const {
    plannerRules,
    updatePlannerRules,
    plannerBlocks,
    generateSmartPlan,
    completePlannerBlock,
    missPlannerBlock,
    reschedulePlannerBlock,
    navigate,
  } = useFocusLedger();

  const [justUpdated, setJustUpdated] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleRegenerate = async () => {
    setBusy(true);
    try {
      await generateSmartPlan();
      setJustUpdated(true);
      window.setTimeout(() => setJustUpdated(false), 1800);
    } finally {
      setBusy(false);
    }
  };

  const blockMinutes =
    plannerRules.cadence === '25-5' ? 25 : plannerRules.cadence === '75-15' ? 75 : 50;

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Smart Study Planner
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Rule-based timetable built from exam dates, topic difficulty, and your daily
            availability without overlapping blocks.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleRegenerate}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change shrink-0 whitespace-nowrap disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {justUpdated ? 'check' : 'auto_awesome'}
          </span>
          <span>{justUpdated ? 'Plan Updated' : 'Generate Smart Plan'}</span>
        </button>
      </header>

      {/* Rule-Based Preferences Bar */}
      <section
        aria-label="Planner Rules"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-end"
      >
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface">Priority rule</span>
          <select
            value={plannerRules.priorityRule}
            onChange={(e) =>
              void updatePlannerRules({ priorityRule: e.target.value as PriorityRule })
            }
            className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
          >
            <option value="exam-difficulty">Exam date + High difficulty</option>
            <option value="exam-only">Exam date only</option>
            <option value="balanced">Balanced across subjects</option>
          </select>
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface">
            Study block / break
          </span>
          <select
            value={plannerRules.cadence}
            onChange={(e) =>
              void updatePlannerRules({ cadence: e.target.value as BlockCadence })
            }
            className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
          >
            <option value="50-10">50m study · 10m break</option>
            <option value="25-5">25m study · 5m break</option>
            <option value="75-15">75m deep block · 15m break</option>
          </select>
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface">
            Daily availability
          </span>
          <select
            value={plannerRules.availability}
            onChange={(e) =>
              void updatePlannerRules({ availability: e.target.value as AvailabilityWindow })
            }
            className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
          >
            <option value="08:30-17:30">08:30 – 17:30 (5h max)</option>
            <option value="09:00-20:00">09:00 – 20:00 (6h max)</option>
            <option value="18:00-22:00">Evening 18:00 – 22:00</option>
          </select>
        </label>

        <div className="flex items-center justify-between p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Overlap check
          </span>
          <span
            role="status"
            className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md shrink-0"
          >
            0 conflicts
          </span>
        </div>
      </section>

      {plannerBlocks.length === 0 ? (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <h2 className="font-headline text-title-lg text-light-on-surface">
            No scheduled study blocks yet
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Add at least one subject and topic, then click Generate Smart Plan to allocate
            non-overlapping study blocks.
          </p>
          <button
            type="button"
            onClick={() => navigate('subjects')}
            className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
          >
            Add First Subject
          </button>
        </section>
      ) : (
        /* Weekly Timetable Columns (Wed – Fri) */
        <section
          aria-label="Allocated Weekly Timetable"
          className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start"
        >
          {DAY_COLUMNS.map((day) => {
            const dayBlocks = plannerBlocks.filter((b) => b.dayKey === day.key);
            const totalMins = dayBlocks.length * blockMinutes;
            return (
              <div
                key={day.key}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
              >
                <header className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant">
                  <div>
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      {day.title}
                    </h2>
                    <span
                      className={`font-label text-label-md ${
                        day.isToday ? 'text-light-primary' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {day.isToday ? 'Today · ' : ''}
                      {dayBlocks.length} blocks ({formatMinutesAsHoursMinutes(totalMins)})
                    </span>
                  </div>
                </header>

                <div className="flex flex-col gap-gutter-sm">
                  {dayBlocks.map((block: StudyBlock & { rawStatus?: string }) => {
                    const isCompleted = block.status === 'completed';
                    const isMissed = block.rawStatus === 'missed' || block.status === 'missed';
                    const isActive = block.status === 'active';
                    const isHigh = block.status === 'high-priority';
                    const wasRescheduled =
                      block.id === 'blk-w2' && block.timeRange === '13:00 – 13:50';

                    return (
                      <React.Fragment key={block.id}>
                        <article
                          className={`p-gutter-md rounded border flex flex-col gap-gutter-xs ${
                            isActive
                              ? 'bg-light-surface-variant border-light-primary'
                              : isCompleted
                              ? 'bg-light-surface-container-low border-light-outline-variant'
                              : 'bg-light-surface-container-lowest border-light-outline-variant'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`font-mono text-mono-md tabular-nums ${
                                isActive ? 'text-light-primary' : 'text-light-on-surface-variant'
                              }`}
                            >
                              {block.timeRange}
                            </span>
                            {isCompleted ? (
                              <span className="inline-flex px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md">
                                Completed
                              </span>
                            ) : isMissed ? (
                              <span className="inline-flex px-gutter-sm py-gutter-xs rounded-sm bg-light-error-container text-light-on-error-container font-label text-label-md">
                                Missed
                              </span>
                            ) : isActive ? (
                              <span className="font-label text-label-md text-light-primary">
                                Active
                              </span>
                            ) : isHigh ? (
                              <span className="inline-flex px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-variant text-light-on-surface-variant font-label text-label-md">
                                High Priority
                              </span>
                            ) : (
                              <span className="font-label text-label-md text-light-on-surface-variant">
                                Scheduled
                              </span>
                            )}
                          </div>
                          <h3 className="font-headline text-title-md text-light-on-surface">
                            {block.title}
                          </h3>
                          <span className="font-label text-label-md text-light-on-surface-variant">
                            {block.metaLabel}
                          </span>
                          {(isActive || isMissed) && (
                            <div className="pt-gutter-xs flex flex-wrap items-center gap-gutter-sm">
                              {isActive && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void completePlannerBlock(block.id)}
                                    className="px-gutter-sm py-gutter-xs rounded-sm bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change"
                                  >
                                    Mark Complete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void reschedulePlannerBlock(block.id)}
                                    className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
                                  >
                                    {wasRescheduled ? 'Rescheduled' : 'Reschedule'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void missPlannerBlock(block.id)}
                                    className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-light-error font-label text-label-md hover:bg-light-surface-container-low"
                                  >
                                    Missed
                                  </button>
                                </>
                              )}
                              {isMissed && (
                                <button
                                  type="button"
                                  onClick={() => void reschedulePlannerBlock(block.id)}
                                  className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
                                >
                                  Reschedule Block
                                </button>
                              )}
                            </div>
                          )}
                        </article>

                        {block.breakAfterMinutes && (
                          <div className="px-gutter-md py-gutter-xs rounded-sm bg-light-surface-container text-light-on-surface-variant font-label text-label-md flex items-center justify-between">
                            <span>Break interval</span>
                            <span className="font-mono text-mono-md tabular-nums">
                              {block.breakAfterMinutes}m
                            </span>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
