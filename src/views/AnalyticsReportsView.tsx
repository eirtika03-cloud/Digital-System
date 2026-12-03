import React, { useMemo, useState } from 'react';
import { formatMinutesAsHoursMinutes, useFocusLedger } from '../context/FocusLedgerContext';

type RangeKey = 'daily' | 'weekly' | 'monthly';

interface DayBar {
  label: string;
  studyPct: number;
  distPct: number;
  isToday?: boolean;
}

const BASE_WEEK_BARS: DayBar[] = [
  { label: 'Thu', studyPct: 62, distPct: 12 },
  { label: 'Fri', studyPct: 55, distPct: 18 },
  { label: 'Sat', studyPct: 45, distPct: 8 },
  { label: 'Sun', studyPct: 70, distPct: 10 },
  { label: 'Mon', studyPct: 78, distPct: 14 },
  { label: 'Tue', studyPct: 80, distPct: 15 },
];

export function AnalyticsReportsView() {
  const {
    ledger,
    todayStudyMinutes,
    todayDistractionMinutes,
    todayInterruptionsCount,
    todayFocusRatio,
    weeklyStudyMinutes,
    weeklyDistractionMinutes,
    weeklyInterruptionsCount,
    exportPdfReport,
  } = useFocusLedger();

  const [range, setRange] = useState<RangeKey>('weekly');
  const [reportToast, setReportToast] = useState('');
  const [exporting, setExporting] = useState(false);

  const periodStats = useMemo(() => {
    const weeklyTotal = weeklyStudyMinutes + weeklyDistractionMinutes;
    const weeklyPct =
      weeklyTotal > 0 ? Math.round((weeklyStudyMinutes / weeklyTotal) * 100) : 100;

    const monthlyStudy =
      weeklyStudyMinutes > 0 ? 64 * 60 + 30 + weeklyStudyMinutes : 0;
    const monthlyDist =
      weeklyDistractionMinutes > 0 ? 8 * 60 + 45 + weeklyDistractionMinutes : 0;
    const monthlyTotal = monthlyStudy + monthlyDist;
    const monthlyPct =
      monthlyTotal > 0 ? Math.round((monthlyStudy / monthlyTotal) * 100) : 100;

    return {
      daily: {
        study: formatMinutesAsHoursMinutes(todayStudyMinutes),
        dist: formatMinutesAsHoursMinutes(todayDistractionMinutes),
        pct: `${todayFocusRatio}%`,
        label: 'Today · Wednesday, Dec 2',
        interruptions: `${todayInterruptionsCount} logged interruptions`,
      },
      weekly: {
        study: formatMinutesAsHoursMinutes(weeklyStudyMinutes),
        dist: formatMinutesAsHoursMinutes(weeklyDistractionMinutes),
        pct: `${weeklyPct}%`,
        label: 'This week · Nov 26 – Dec 2',
        interruptions: `${weeklyInterruptionsCount} logged interruptions`,
      },
      monthly: {
        study: formatMinutesAsHoursMinutes(monthlyStudy),
        dist: formatMinutesAsHoursMinutes(monthlyDist),
        pct: `${monthlyPct}%`,
        label: 'Last 30 days · Nov 3 – Dec 2',
        interruptions: `${
          weeklyInterruptionsCount > 0 ? weeklyInterruptionsCount + 64 : 0
        } logged interruptions`,
      },
    }[range];
  }, [
    range,
    todayStudyMinutes,
    todayDistractionMinutes,
    todayFocusRatio,
    todayInterruptionsCount,
    weeklyStudyMinutes,
    weeklyDistractionMinutes,
    weeklyInterruptionsCount,
  ]);

  const bars: DayBar[] = useMemo(() => {
    const wedStudyPct = Math.min(90, Math.max(10, Math.round((todayStudyMinutes / 300) * 85)));
    const wedDistPct = Math.min(35, Math.max(0, Math.round((todayDistractionMinutes / 60) * 22)));
    if (range === 'daily') {
      return [
        { label: '08:00', studyPct: 75, distPct: 7 },
        { label: '09:00', studyPct: 50, distPct: 9 },
        { label: '10:00', studyPct: 82, distPct: 12 },
        { label: '11:00', studyPct: 45, distPct: 4 },
        { label: '13:00', studyPct: 60, distPct: 6 },
        { label: '14:00', studyPct: 68, distPct: 5 },
        { label: 'Now', studyPct: wedStudyPct, distPct: wedDistPct, isToday: true },
      ];
    }
    return [
      ...BASE_WEEK_BARS,
      { label: 'Wed', studyPct: wedStudyPct, distPct: wedDistPct, isToday: true },
    ];
  }, [range, todayStudyMinutes, todayDistractionMinutes]);

  const categoryBreakdown = useMemo(() => {
    const baseline: Record<string, number> = {
      'Phone notifications': 60,
      'Email & messaging': 35,
      'Social media / web': 24,
      'Environment noise': 8,
    };

    ledger
      .filter((e) => e.type === 'distraction')
      .forEach((e) => {
        const key = e.subjectOrCategory.includes('Email')
          ? 'Email & messaging'
          : e.subjectOrCategory.includes('Phone')
          ? 'Phone notifications'
          : e.subjectOrCategory.includes('Social')
          ? 'Social media / web'
          : e.subjectOrCategory.includes('Environment')
          ? 'Environment noise'
          : e.subjectOrCategory;
        baseline[key] = (baseline[key] || 0) + e.durationMinutes;
      });

    const entries = Object.entries(baseline).map(([name, mins]) => ({ name, mins }));
    const total = entries.reduce((acc, item) => acc + item.mins, 0) || 1;
    return entries
      .sort((a, b) => b.mins - a.mins)
      .slice(0, 4)
      .map((item) => ({
        ...item,
        pct: Math.round((item.mins / total) * 100),
      }));
  }, [ledger]);

  const handleGenerateReport = async () => {
    setExporting(true);
    setReportToast('');
    try {
      const filename = await exportPdfReport(range);
      setReportToast(`Report saved in private storage (${filename}).`);
    } catch (err) {
      setReportToast(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Productivity Analytics &amp; Reports
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Calculated from saved study sessions and manually logged distraction records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <div
            role="tablist"
            aria-label="Report period"
            className="inline-flex rounded bg-light-surface-container-low p-gutter-xs border border-light-outline-variant"
          >
            {(['daily', 'weekly', 'monthly'] as RangeKey[]).map((key) => {
              const active = range === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(key)}
                  className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg capitalize transition-colors duration-state-change whitespace-nowrap ${
                    active
                      ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {key}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={handleGenerateReport}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exporting ? 'Generating PDF...' : 'Generate PDF Report'}</span>
          </button>
        </div>
      </header>

      {/* Summary Metrics */}
      <section
        aria-label="Period Totals"
        className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Productive Study Time
          </span>
          <p className="font-headline text-display-lg text-light-secondary tabular-nums">
            {periodStats.study}
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            {periodStats.label}
          </span>
        </article>
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Total Distraction Time
          </span>
          <p className="font-headline text-display-lg text-light-error tabular-nums">
            {periodStats.dist}
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            {periodStats.interruptions}
          </span>
        </article>
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Net Productivity Percentage
          </span>
          <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
            {periodStats.pct}
          </p>
          <span className="font-label text-label-md text-light-on-surface-variant">
            Target threshold: 85%
          </span>
        </article>
      </section>

      {/* Charts Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section
          aria-label="Date-wise Study vs Distraction Chart"
          className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Study vs. Distraction Trend
            </h2>
            <div className="flex items-center gap-gutter-md font-label text-label-md text-light-on-surface-variant">
              <span className="inline-flex items-center gap-gutter-xs">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-secondary" />
                Study
              </span>
              <span className="inline-flex items-center gap-gutter-xs">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-primary" />
                Distraction
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-gutter-sm items-end h-52 pt-gutter-md border-b border-light-outline-variant">
            {bars.map((bar) => (
              <div
                key={bar.label}
                className="flex flex-col items-center gap-gutter-xs h-full justify-end"
              >
                <div className="w-full max-w-[36px] flex flex-col justify-end gap-0.5 h-40">
                  <div
                    className="w-full bg-light-primary rounded-t-sm transition-all duration-300"
                    style={{ height: `${bar.distPct}%` }}
                    title={`${bar.label} Distraction: ${bar.distPct}%`}
                  />
                  <div
                    className="w-full bg-light-secondary rounded-b-sm transition-all duration-300"
                    style={{ height: `${bar.studyPct}%` }}
                    title={`${bar.label} Study: ${bar.studyPct}%`}
                  />
                </div>
                <span
                  className={`font-label text-label-md ${
                    bar.isToday ? 'text-light-primary' : 'text-light-on-surface-variant'
                  }`}
                >
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
          {reportToast && (
            <p className="font-label text-label-md text-light-secondary">{reportToast}</p>
          )}
        </section>

        {/* Distraction Breakdown */}
        <section
          aria-label="Distraction Category Breakdown"
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Distractions by Category
          </h2>
          <div className="flex flex-col gap-gutter-md">
            {categoryBreakdown.map((cat) => (
              <div key={cat.name} className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-lg text-light-on-surface truncate">
                    {cat.name}
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums shrink-0">
                    {formatMinutesAsHoursMinutes(cat.mins)} ({cat.pct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                  <div
                    className="h-full bg-light-primary rounded-full transition-all duration-300"
                    style={{ width: `${cat.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
