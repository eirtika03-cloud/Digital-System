import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';
import { apiFetch } from '../lib/api';
import {
  FlashcardDeckDto,
  FlashcardDto,
  FlashcardRating,
  FlashcardStatsDto,
} from '../types';

type FilterMode = 'all' | 'due' | 'difficult' | string;

export function FlashcardsView() {
  const { refreshLearningSummary } = useFocusLedger();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [decks, setDecks] = useState<FlashcardDeckDto[]>([]);
  const [templateDecks, setTemplateDecks] = useState<FlashcardDeckDto[]>([]);
  const [cards, setCards] = useState<FlashcardDto[]>([]);
  const [stats, setStats] = useState<FlashcardStatsDto>({
    totalCards: 0,
    learnedCards: 0,
    pendingCards: 0,
    difficultCards: 0,
    dueTodayCount: 0,
    progressPercent: 0,
  });

  const [activeTab, setActiveTab] = useState<'study' | 'manage'>('study');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  // Study mode state
  const [studyIndex, setStudyIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  // Create collection state
  const [deckTitle, setDeckTitle] = useState('');
  const [deckSubject, setDeckSubject] = useState('');
  const [deckDesc, setDeckDesc] = useState('');

  // Create / Edit card state
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [cardDeckId, setCardDeckId] = useState('');
  const [cardTitle, setCardTitle] = useState('');
  const [cardSubject, setCardSubject] = useState('');
  const [cardTopic, setCardTopic] = useState('');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);

  const loadFlashcards = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await apiFetch<{
        decks: FlashcardDeckDto[];
        templateDecks: FlashcardDeckDto[];
        cards: FlashcardDto[];
        stats: FlashcardStatsDto;
      }>('/api/flashcards');
      setDecks(data.decks);
      setTemplateDecks(data.templateDecks);
      setCards(data.cards);
      setStats(data.stats);
      if (data.decks.length > 0 && !cardDeckId) {
        setCardDeckId(data.decks[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load flashcards.');
    } finally {
      setLoading(false);
    }
  }, [cardDeckId]);

  useEffect(() => {
    void loadFlashcards();
  }, [loadFlashcards]);

  const filteredCards = useMemo(() => {
    if (filterMode === 'all') return cards;
    if (filterMode === 'due') return cards.filter((c) => c.isDueToday);
    if (filterMode === 'difficult') return cards.filter((c) => c.easeLevel === 'difficult');
    return cards.filter((c) => c.deckId === filterMode);
  }, [cards, filterMode]);

  useEffect(() => {
    setStudyIndex(0);
    setIsFlipped(false);
  }, [filterMode]);

  const activeStudyCard =
    filteredCards.length > 0 ? filteredCards[studyIndex % filteredCards.length] : null;

  const handleRateCard = async (rating: FlashcardRating) => {
    if (!activeStudyCard || submittingReview) return;
    setSubmittingReview(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ scheduledDays: number }>(
        `/api/flashcards/cards/${encodeURIComponent(activeStudyCard.id)}/review`,
        {
          method: 'POST',
          body: JSON.stringify({ rating }),
        }
      );
      setIsFlipped(false);
      setStatusMsg(
        `Saved "${activeStudyCard.title}" as ${rating.toUpperCase()} — scheduled again in ${
          res.scheduledDays
        } day${res.scheduledDays > 1 ? 's' : ''}.`
      );
      await Promise.all([loadFlashcards(), refreshLearningSummary()]);
      setStudyIndex((i) => (filteredCards.length > 1 ? (i + 1) % filteredCards.length : 0));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record revision.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCreateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ deck: FlashcardDeckDto }>('/api/flashcards/decks', {
        method: 'POST',
        body: JSON.stringify({
          title: deckTitle,
          subject: deckSubject,
          description: deckDesc,
        }),
      });
      setDeckTitle('');
      setDeckSubject('');
      setDeckDesc('');
      setCardDeckId(res.deck.id);
      setStatusMsg(`Collection "${res.deck.title}" created.`);
      await loadFlashcards();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create collection.');
    }
  };

  const resetCardForm = () => {
    setEditingCardId(null);
    setCardTitle('');
    setCardSubject('');
    setCardTopic('');
    setCardFront('');
    setCardBack('');
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    try {
      if (editingCardId) {
        await apiFetch(`/api/flashcards/cards/${encodeURIComponent(editingCardId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            deckId: cardDeckId,
            title: cardTitle,
            subject: cardSubject,
            topic: cardTopic,
            frontQuestion: cardFront,
            backAnswer: cardBack,
          }),
        });
        setStatusMsg('Flashcard updated.');
      } else {
        await apiFetch('/api/flashcards/cards', {
          method: 'POST',
          body: JSON.stringify({
            deckId: cardDeckId,
            title: cardTitle,
            subject: cardSubject,
            topic: cardTopic,
            frontQuestion: cardFront,
            backAnswer: cardBack,
          }),
        });
        setStatusMsg('Flashcard added to your collection.');
      }
      resetCardForm();
      await Promise.all([loadFlashcards(), refreshLearningSummary()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save flashcard.');
    }
  };

  const startEditCard = (card: FlashcardDto) => {
    setEditingCardId(card.id);
    setCardDeckId(card.deckId);
    setCardTitle(card.title);
    setCardSubject(card.subject);
    setCardTopic(card.topic);
    setCardFront(card.frontQuestion);
    setCardBack(card.backAnswer);
    setActiveTab('manage');
  };

  const handleDeleteCard = async (cardId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/flashcards/cards/${encodeURIComponent(cardId)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteCardId(null);
      setStatusMsg('Flashcard deleted.');
      await Promise.all([loadFlashcards(), refreshLearningSummary()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete flashcard.');
    }
  };

  const handleImportTemplate = async (deckId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/flashcards/templates/${encodeURIComponent(deckId)}/import`, {
        method: 'POST',
      });
      setStatusMsg('Instructor template deck added to your collections.');
      await Promise.all([loadFlashcards(), refreshLearningSummary()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to import deck.');
    }
  };

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Smart Flashcards &amp; Spaced Repetition
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Difficult cards return in 1 day, Medium in 3 days, and Easy cards in 7 days.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Flashcards mode"
          className="inline-flex rounded bg-light-surface-container-low p-gutter-xs border border-light-outline-variant shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'study'}
            onClick={() => setActiveTab('study')}
            className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg whitespace-nowrap ${
              activeTab === 'study'
                ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Study Deck
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'manage'}
            onClick={() => setActiveTab('manage')}
            className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg whitespace-nowrap ${
              activeTab === 'manage'
                ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Create &amp; Organize
          </button>
        </div>
      </header>

      {/* 6 Required Flashcard Metrics */}
      <section
        aria-label="Flashcard learning metrics"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-gutter-sm items-stretch"
      >
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Total Cards</span>
          <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
            {stats.totalCards}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Learned</span>
          <p className="font-headline text-headline-md text-light-secondary tabular-nums">
            {stats.learnedCards}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Pending</span>
          <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
            {stats.pendingCards}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Difficult</span>
          <p className="font-headline text-headline-md text-light-error tabular-nums">
            {stats.difficultCards}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Due Today</span>
          <p className="font-headline text-headline-md text-light-primary tabular-nums">
            {stats.dueTodayCount}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Progress</span>
          <p className="font-headline text-headline-md text-light-secondary tabular-nums">
            {stats.progressPercent}%
          </p>
        </article>
      </section>

      {errorMsg && (
        <p role="alert" className="font-label text-label-md text-light-error">
          {errorMsg}
        </p>
      )}
      {statusMsg && (
        <p className="font-label text-label-md text-light-secondary">{statusMsg}</p>
      )}

      {/* Collection & Queue Filters */}
      <section
        aria-label="Collection filters"
        className="flex flex-wrap items-center gap-gutter-xs"
      >
        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap ${
            filterMode === 'all'
              ? 'bg-light-primary text-light-on-primary'
              : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant'
          }`}
        >
          All Cards ({cards.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('due')}
          className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap ${
            filterMode === 'due'
              ? 'bg-light-primary text-light-on-primary'
              : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant'
          }`}
        >
          Due Today ({stats.dueTodayCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('difficult')}
          className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap ${
            filterMode === 'difficult'
              ? 'bg-light-primary text-light-on-primary'
              : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant'
          }`}
        >
          Difficult ({stats.difficultCards})
        </button>
        {decks.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setFilterMode(d.id)}
            className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md whitespace-nowrap ${
              filterMode === d.id
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant'
            }`}
          >
            {d.title} ({d.cardCount})
          </button>
        ))}
      </section>

      {loading && cards.length === 0 ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Loading flashcards...
        </div>
      ) : activeTab === 'study' ? (
        <section aria-label="Flashcard study stage" className="flex flex-col items-center gap-gutter-lg">
          {!activeStudyCard ? (
            <div className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <p className="font-body text-body-lg text-light-on-surface-variant">
                No flashcards in this filter yet. Create your own cards or import a template collection.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('manage')}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Create Flashcard
              </button>
            </div>
          ) : (
            <div className="w-full max-w-[720px] flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between font-label text-label-md text-light-on-surface-variant">
                <span>
                  {activeStudyCard.deckTitle} · {activeStudyCard.topic}
                </span>
                <span className="tabular-nums">
                  Card {(studyIndex % filteredCards.length) + 1} of {filteredCards.length} · Status:{' '}
                  {activeStudyCard.easeLevel}
                </span>
              </div>

              {/* 3D Flip Card */}
              <div className="perspective-1000 w-full">
                <button
                  type="button"
                  onClick={() => setIsFlipped((f) => !f)}
                  aria-label="Flip flashcard"
                  className={`relative w-full min-h-[280px] text-left transition-transform duration-500 preserve-3d cursor-pointer ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="absolute inset-0 backface-hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-primary">
                        Question · {activeStudyCard.title}
                      </span>
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Click card to flip
                      </span>
                    </div>
                    <p className="font-headline text-headline-md text-light-on-surface text-center my-auto">
                      {activeStudyCard.frontQuestion}
                    </p>
                    <span className="font-label text-label-md text-light-on-surface-variant text-center">
                      {activeStudyCard.subject}
                    </span>
                  </div>

                  {/* Back */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 bg-light-surface-container-low border border-light-secondary rounded-md p-gutter-xl flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-secondary">
                        Answer · {activeStudyCard.title}
                      </span>
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Click to view question
                      </span>
                    </div>
                    <p className="font-body text-body-lg text-light-on-surface text-center my-auto">
                      {activeStudyCard.backAnswer}
                    </p>
                    <span className="font-label text-label-md text-light-on-surface-variant text-center">
                      Rate recall confidence below to schedule next review
                    </span>
                  </div>
                </button>
              </div>

              {/* Spaced Repetition Buttons */}
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col sm:flex-row items-center justify-between gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setIsFlipped((f) => !f)}
                  className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg text-light-on-surface whitespace-nowrap"
                >
                  {isFlipped ? 'Show Front' : 'Flip Card'}
                </button>

                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleRateCard('difficult')}
                    className="px-gutter-md py-gutter-sm rounded bg-light-error-container text-light-on-error-container font-label text-label-lg hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                  >
                    Difficult (1 day)
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleRateCard('medium')}
                    className="px-gutter-md py-gutter-sm rounded bg-light-surface-variant text-light-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                  >
                    Medium (3 days)
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleRateCard('easy')}
                    className="px-gutter-md py-gutter-sm rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                  >
                    Easy (7 days)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setStudyIndex((i) =>
                      i === 0 ? filteredCards.length - 1 : i - 1
                    );
                  }}
                  className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
                >
                  Previous card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setStudyIndex((i) => (i + 1) % filteredCards.length);
                  }}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Skip to next card
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* Manage & Create Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left Forms: Create Card + Create Collection */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <section
              aria-label={editingCardId ? 'Edit flashcard' : 'Create flashcard'}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  {editingCardId ? 'Edit Flashcard' : 'Create Flashcard'}
                </h2>
                {editingCardId && (
                  <button
                    type="button"
                    onClick={resetCardForm}
                    className="font-label text-label-md text-light-primary hover:underline"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveCard} className="flex flex-col gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Collection
                  </span>
                  <select
                    value={cardDeckId}
                    onChange={(e) => setCardDeckId(e.target.value)}
                    className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface"
                  >
                    {decks.length === 0 && <option value="">Default Collection (Auto-created)</option>}
                    {decks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.subject})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">Title</span>
                  <input
                    type="text"
                    required
                    value={cardTitle}
                    onChange={(e) => setCardTitle(e.target.value)}
                    placeholder="e.g. Dijkstra Precondition"
                    className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Subject</span>
                    <input
                      type="text"
                      required
                      value={cardSubject}
                      onChange={(e) => setCardSubject(e.target.value)}
                      placeholder="e.g. DSA"
                      className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Topic</span>
                    <input
                      type="text"
                      required
                      value={cardTopic}
                      onChange={(e) => setCardTopic(e.target.value)}
                      placeholder="e.g. Shortest Paths"
                      className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Question (Front)
                  </span>
                  <textarea
                    required
                    rows={2}
                    value={cardFront}
                    onChange={(e) => setCardFront(e.target.value)}
                    placeholder="Write the prompt or question..."
                    className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Answer (Back)
                  </span>
                  <textarea
                    required
                    rows={3}
                    value={cardBack}
                    onChange={(e) => setCardBack(e.target.value)}
                    placeholder="Write the concise answer..."
                    className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                  />
                </label>

                <button
                  type="submit"
                  className="px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
                >
                  {editingCardId ? 'Save Changes' : 'Add Flashcard'}
                </button>
              </form>
            </section>

            <section
              aria-label="Create collection"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
            >
              <h2 className="font-headline text-title-lg text-light-on-surface">
                New Collection
              </h2>
              <form onSubmit={handleCreateDeck} className="flex flex-col gap-gutter-sm">
                <input
                  type="text"
                  required
                  value={deckTitle}
                  onChange={(e) => setDeckTitle(e.target.value)}
                  placeholder="Collection title (e.g. Exam Prep)"
                  className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
                <input
                  type="text"
                  required
                  value={deckSubject}
                  onChange={(e) => setDeckSubject(e.target.value)}
                  placeholder="Subject (e.g. Operating Systems)"
                  className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
                <input
                  type="text"
                  value={deckDesc}
                  onChange={(e) => setDeckDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
                >
                  Create Collection
                </button>
              </form>
            </section>
          </div>

          {/* Right List: Saved Cards + Template Decks */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
            {templateDecks.length > 0 && (
              <section
                aria-label="Authorized template decks"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-sm"
              >
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Instructor Template Collections
                </h2>
                <div className="flex flex-col gap-gutter-xs">
                  {templateDecks.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex flex-col">
                        <span className="font-label text-label-lg text-light-on-surface">
                          {tpl.title}
                        </span>
                        <span className="font-label text-label-md text-light-on-surface-variant">
                          {tpl.subject} · {tpl.cardCount} cards
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleImportTemplate(tpl.id)}
                        className="px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary text-light-on-secondary font-label text-label-md whitespace-nowrap"
                      >
                        Import Deck
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section
              aria-label="Your flashcards"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-card-pad flex flex-col gap-gutter-md"
            >
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Saved Flashcards ({filteredCards.length})
              </h2>
              {filteredCards.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No flashcards match the current filter.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {filteredCards.map((card) => (
                    <article
                      key={card.id}
                      className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                        <span className="font-headline text-title-md text-light-on-surface">
                          {card.title}
                        </span>
                        <span className="font-label text-label-md text-light-on-surface-variant">
                          {card.subject} · {card.topic} · Next:{' '}
                          {card.nextReviewAt.slice(0, 10)}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface">
                        {card.frontQuestion}
                      </p>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        {card.backAnswer}
                      </p>
                      <div className="pt-gutter-xs flex items-center justify-end gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => startEditCard(card)}
                          className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container"
                        >
                          Edit
                        </button>
                        {confirmDeleteCardId === card.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCard(card.id)}
                              className="px-gutter-sm py-gutter-xs rounded-sm bg-light-error text-light-on-error font-label text-label-md"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCardId(null)}
                              className="font-label text-label-md text-light-on-surface-variant"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCardId(card.id)}
                            className="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-error hover:bg-light-error-container"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
