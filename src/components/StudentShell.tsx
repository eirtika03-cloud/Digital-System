import React, { useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';
import { RouteKey } from '../types';

interface NavItem {
  key: RouteKey;
  label: string;
  icon: string;
}

const PLANNER_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { key: 'timer', label: 'Study Timer', icon: 'timer' },
  { key: 'planner', label: 'Smart Planner', icon: 'calendar_month' },
  { key: 'subjects', label: 'Subjects & Topics', icon: 'library_books' },
  { key: 'analytics', label: 'Analytics & Reports', icon: 'bar_chart' },
  { key: 'goals', label: 'Goals', icon: 'flag' },
];

const LEARNING_NAV_ITEMS: NavItem[] = [
  { key: 'quizzes', label: 'Interactive Quizzes', icon: 'quiz' },
  { key: 'flashcards', label: 'Smart Flashcards', icon: 'style' },
  { key: 'practice', label: 'Practice Arena', icon: 'code' },
  { key: 'mock-tests', label: 'Mock Test Centre', icon: 'assignment' },
];

export function StudentShell({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    user,
    signOut,
    unreadNotifications,
    notifications,
    markNotificationsRead,
  } = useFocusLedger();

  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (key: RouteKey) => {
    navigate(key);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  const renderNavButton = (item: NavItem) => {
    const active = route === item.key;
    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handleNav(item.key)}
        aria-current={active ? 'page' : undefined}
        className={`flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded font-label text-label-lg text-left transition-colors duration-state-change whitespace-nowrap ${
          active
            ? 'bg-light-surface-variant text-light-primary'
            : 'text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'
        }`}
      >
        <span
          className={`material-symbols-outlined text-title-lg ${active ? 'filled' : ''}`}
          aria-hidden="true"
        >
          {item.icon}
        </span>
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Mobile Header Bar (< lg) */}
      <header className="lg:hidden flex items-center justify-between px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-gutter-sm text-left"
        >
          <div className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              menu_book
            </span>
          </div>
          <span className="font-headline text-title-md text-light-on-surface whitespace-nowrap">
            FocusLedger
          </span>
        </button>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="View notifications"
            className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              notifications
            </span>
            {unreadNotifications && (
              <span
                role="status"
                aria-label="Unread notifications"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-light-primary"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-light-surface-container-low border-b border-light-outline-variant px-gutter-md py-gutter-md flex flex-col gap-gutter-md">
          <nav aria-label="Mobile Focus & Planning" className="flex flex-col gap-gutter-xs">
            <span className="px-gutter-sm font-label text-label-sm text-light-outline">
              Focus &amp; Planning
            </span>
            {PLANNER_NAV_ITEMS.map(renderNavButton)}
          </nav>
          <nav aria-label="Mobile Learning Zone" className="flex flex-col gap-gutter-xs">
            <span className="px-gutter-sm font-label text-label-sm text-light-outline">
              Learning Zone
            </span>
            {LEARNING_NAV_ITEMS.map(renderNavButton)}
          </nav>
          <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant font-label text-label-md"
            >
              Admin Portal
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void signOut();
              }}
              className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-primary font-label text-label-md"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Persistent Left Navigation Rail (Desktop >= lg) */}
      <aside className="hidden lg:flex w-64 shrink-0 min-h-screen bg-light-surface-container-low border-r border-light-outline-variant flex-col justify-between p-card-pad">
        <div className="flex flex-col gap-gutter-lg">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-gutter-sm px-gutter-sm text-left"
          >
            <div className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                menu_book
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-title-md text-light-on-surface whitespace-nowrap">
                FocusLedger
              </span>
              <span className="font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                Learning &amp; Focus
              </span>
            </div>
          </button>

          <div className="flex flex-col gap-gutter-md">
            <nav aria-label="Focus and Planning" className="flex flex-col gap-gutter-xs">
              <span className="px-gutter-md font-label text-label-sm text-light-outline">
                Focus &amp; Planning
              </span>
              {PLANNER_NAV_ITEMS.map(renderNavButton)}
            </nav>

            <nav aria-label="Learning Zone" className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
              <span className="px-gutter-md font-label text-label-sm text-light-outline">
                Learning Zone
              </span>
              {LEARNING_NAV_ITEMS.map(renderNavButton)}
            </nav>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm px-gutter-xs">
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap"
            >
              Admin Portal
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>

          <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm relative">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <div className="w-9 h-9 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-label text-label-lg shrink-0">
                {user.initials}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-lg text-light-on-surface truncate">
                  {user.name}
                </span>
                <span className="font-label text-label-md text-light-on-surface-variant truncate">
                  {user.program}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="View notifications"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                notifications
              </span>
              {unreadNotifications && (
                <span
                  role="status"
                  aria-label="Unread notifications"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-light-primary"
                />
              )}
            </button>

            {notifOpen && (
              <div className="absolute bottom-14 left-0 w-64 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm z-30 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void markNotificationsRead();
                      setNotifOpen(false);
                    }}
                    className="font-label text-label-md text-light-primary hover:underline"
                  >
                    Mark read
                  </button>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleNav(n.route)}
                      className="text-left font-body text-body-md text-light-on-surface-variant hover:text-light-on-surface transition-colors"
                    >
                      {n.message}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 max-w-[1200px] mx-auto w-full p-gutter-lg flex flex-col gap-gutter-lg">
        {children}
      </main>
    </div>
  );
}
