import React, { useState } from 'react';
import { formatMinutesAsHoursMinutes, useFocusLedger } from '../context/FocusLedgerContext';
import { Difficulty } from '../types';

export function SubjectsTopicsView() {
  const { subjects, addSubject, addTopic, toggleTopicComplete } = useFocusLedger();

  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectDate, setNewSubjectDate] = useState('');
  const [topicInputs, setTopicInputs] = useState<Record<string, string>>({});
  const [topicDifficulties, setTopicDifficulties] = useState<Record<string, Difficulty>>({});

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    await addSubject(newSubjectName, newSubjectDate);
    setNewSubjectName('');
    setNewSubjectDate('');
    setShowAddSubject(false);
  };

  const handleAddTopic = async (subjectId: string) => {
    const title = (topicInputs[subjectId] || '').trim();
    if (!title) return;
    const diff = topicDifficulties[subjectId] || 'Medium';
    await addTopic(subjectId, title, diff);
    setTopicInputs((prev) => ({ ...prev, [subjectId]: '' }));
  };

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Subjects &amp; Topics
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Organize courses, exam dates, and topic difficulty so the Smart Planner prioritizes what
            matters most.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddSubject((v) => !v)}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change shrink-0 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {showAddSubject ? 'close' : 'add'}
          </span>
          <span>{showAddSubject ? 'Close Form' : 'Add Subject'}</span>
        </button>
      </header>

      {/* Add Subject Form (Collapsible) */}
      {showAddSubject && (
        <section
          aria-label="New Subject Form"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad"
        >
          <form
            onSubmit={handleSaveSubject}
            className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-end"
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Subject name</span>
              <input
                type="text"
                required
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="e.g. Causal Inference"
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Exam or milestone date
              </span>
              <input
                type="text"
                required
                value={newSubjectDate}
                onChange={(e) => setNewSubjectDate(e.target.value)}
                placeholder="e.g. Dec 28"
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change"
            >
              Save Subject
            </button>
          </form>
        </section>
      )}

      {/* Subjects Grid */}
      <section
        aria-label="Enrolled Subjects"
        className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-stretch"
      >
        {subjects.map((subj) => {
          const completedCount =
            subj.baseCompletedOffset + subj.topics.filter((t) => t.completed).length;
          const totalCount = subj.baseTotalOffset + subj.topics.length;

          return (
            <article
              key={subj.id}
              className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-md">
                <header className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-title-lg text-light-on-surface">{subj.name}</h2>
                    <span className="font-label text-label-md text-light-on-surface-variant tabular-nums">
                      {formatMinutesAsHoursMinutes(subj.loggedMinutes)} logged · {completedCount} of{' '}
                      {totalCount} topics
                    </span>
                  </div>
                  <span
                    role="status"
                    className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-variant text-light-on-surface-variant font-label text-label-md shrink-0"
                  >
                    {subj.examPrefix} {subj.examDate}
                  </span>
                </header>

                <ul className="flex flex-col gap-gutter-sm">
                  {subj.topics.map((topic, idx) => (
                    <li
                      key={topic.id}
                      className={`flex items-center justify-between gap-gutter-sm py-gutter-xs ${
                        idx < subj.topics.length - 1
                          ? 'border-b border-light-outline-variant'
                          : ''
                      }`}
                    >
                      <label className="flex items-center gap-gutter-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={topic.completed}
                          onChange={() => toggleTopicComplete(subj.id, topic.id)}
                          className="rounded border-light-outline-variant text-light-secondary focus:ring-light-secondary"
                        />
                        <span
                          className={`font-body text-body-md ${
                            topic.completed
                              ? 'line-through text-light-on-surface-variant'
                              : 'text-light-on-surface'
                          }`}
                        >
                          {topic.title}
                        </span>
                      </label>
                      <span
                        className={`font-label text-label-md shrink-0 ${
                          topic.difficulty === 'High'
                            ? 'text-light-primary'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {topic.difficulty}
                      </span>
                    </li>
                  ))}
                  {subj.topics.length === 0 && (
                    <li className="py-gutter-xs font-body text-body-md text-light-on-surface-variant">
                      No topics added yet. Add your first topic below.
                    </li>
                  )}
                </ul>
              </div>

              <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center gap-gutter-sm">
                <input
                  type="text"
                  value={topicInputs[subj.id] || ''}
                  onChange={(e) =>
                    setTopicInputs((prev) => ({ ...prev, [subj.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTopic(subj.id);
                    }
                  }}
                  placeholder="Add topic..."
                  className="flex-1 min-w-[140px] px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
                <select
                  aria-label={`Difficulty for new topic in ${subj.name}`}
                  value={topicDifficulties[subj.id] || 'Medium'}
                  onChange={(e) =>
                    setTopicDifficulties((prev) => ({
                      ...prev,
                      [subj.id]: e.target.value as Difficulty,
                    }))
                  }
                  className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-md focus:border-light-primary focus:outline-none"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleAddTopic(subj.id)}
                  className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
                >
                  Add Topic
                </button>
              </footer>
            </article>
          );
        })}
      </section>
    </>
  );
}
