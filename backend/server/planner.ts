import { AvailabilityWindow, BlockCadence, Difficulty, PriorityRule } from '../../shared/types';
import {
  DEFAULT_TENANT_ID,
  DbStudentPreferences,
  DbStudyTask,
  DbSubject,
  DbTopic,
} from './db';

function parseMinutesToClock(mins: number): string {
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function buildSmartScheduleForStudent(params: {
  studentId: string;
  tenantId?: string;
  subjects: DbSubject[];
  topics: DbTopic[];
  preferences: DbStudentPreferences;
  priorityRule: PriorityRule;
  cadence: BlockCadence;
  availability: AvailabilityWindow;
}): DbStudyTask[] {
  const { studentId, tenantId, subjects, topics, priorityRule, cadence, availability } = params;
  const effectiveTenantId = tenantId ?? subjects[0]?.tenantId ?? DEFAULT_TENANT_ID;
  const now = new Date().toISOString();

  const blockLen = cadence === '25-5' ? 25 : cadence === '75-15' ? 75 : 50;
  const breakLen = cadence === '25-5' ? 5 : cadence === '75-15' ? 15 : 10;
  const startMin = availability === '18:00-22:00' ? 18 * 60 : 9 * 60;

  interface Candidate {
    subjectId: string;
    subjectName: string;
    examDate: string;
    urgencyOrder: number;
    title: string;
    difficulty: Difficulty;
  }

  const candidates: Candidate[] = [];
  for (const subj of subjects) {
    const subjTopics = topics.filter((t) => t.subjectId === subj.id && !t.completed);
    for (const top of subjTopics) {
      candidates.push({
        subjectId: subj.id,
        subjectName: subj.name,
        examDate: subj.examDate,
        urgencyOrder: subj.urgencyOrder,
        title: top.title,
        difficulty: top.difficulty,
      });
    }
  }

  if (candidates.length === 0 && subjects.length > 0) {
    for (const subj of subjects) {
      candidates.push({
        subjectId: subj.id,
        subjectName: subj.name,
        examDate: subj.examDate,
        urgencyOrder: subj.urgencyOrder,
        title: `${subj.name} Review Block`,
        difficulty: 'Medium',
      });
    }
  }

  const diffScore = (d: Difficulty) => (d === 'High' ? 0 : d === 'Medium' ? 1 : 2);
  candidates.sort((a, b) => {
    if (priorityRule === 'exam-difficulty') {
      if (a.urgencyOrder !== b.urgencyOrder) return a.urgencyOrder - b.urgencyOrder;
      return diffScore(a.difficulty) - diffScore(b.difficulty);
    }
    if (priorityRule === 'exam-only') {
      return a.urgencyOrder - b.urgencyOrder;
    }
    if (diffScore(a.difficulty) !== diffScore(b.difficulty)) {
      return diffScore(a.difficulty) - diffScore(b.difficulty);
    }
    return a.urgencyOrder - b.urgencyOrder;
  });

  if (candidates.length === 0) return [];

  const tasks: DbStudyTask[] = [];
  const days: Array<'wed' | 'thu' | 'fri'> = ['wed', 'thu', 'fri'];
  let idx = 0;

  days.forEach((dayKey, dayIdx) => {
    let cursor = startMin;
    const blocksCount = dayKey === 'wed' ? 4 : 3;
    for (let slot = 0; slot < blocksCount; slot++) {
      const cand = candidates[idx % candidates.length];
      idx += 1;
      const end = cursor + blockLen;
      const isCompletedFirst = dayIdx === 0 && slot === 0;
      const isActiveWed = dayIdx === 0 && slot === 1;
      const isHighThuFri = dayIdx > 0 && slot === 0 && cand.difficulty === 'High';

      tasks.push({
        id: `tsk-${dayKey}-${slot}-${Date.now()}-${idx}`,
        tenantId: effectiveTenantId,
        studentId,
        subjectId: cand.subjectId,
        dayKey,
        timeRange: `${parseMinutesToClock(cursor)} – ${parseMinutesToClock(end)}`,
        title: cand.title,
        subjectName: cand.subjectName,
        metaLabel: `${cand.subjectName} · ${cand.examDate}`,
        status: isCompletedFirst
          ? 'completed'
          : isActiveWed
          ? 'active'
          : isHighThuFri
          ? 'high-priority'
          : 'scheduled',
        breakAfterMinutes: slot === 0 ? breakLen : undefined,
        createdAt: now,
      });

      // Strictly advance cursor past end + break to guarantee 0 overlapping intervals
      cursor = end + (slot === 0 ? breakLen : 20);
      if (slot === 1) cursor += 110;
    }
  });

  return tasks;
}
