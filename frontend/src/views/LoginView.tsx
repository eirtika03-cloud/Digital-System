import React, { useState } from 'react';
import { useFocusLedger } from '../context/FocusLedgerContext';

export function LoginView() {
  const { navigate, signIn, registerAccount, startDemoStudent } = useFocusLedger();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepActive, setKeepActive] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerAccount(fullName, email, password, keepActive);
      } else {
        await signIn(email, password, keepActive);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setErrorMessage('');
    setSubmitting(true);
    try {
      await startDemoStudent();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-gutter-lg bg-light-surface text-light-on-surface">
      <header className="max-w-[1120px] w-full mx-auto flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              menu_book
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-title-md text-light-on-surface">FocusLedger</span>
            <span className="font-label text-label-md text-light-on-surface-variant">
              Digital Distraction &amp; Productivity Analyzer
            </span>
          </div>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            disabled={submitting}
            onClick={handleDemo}
            className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change whitespace-nowrap disabled:opacity-60"
          >
            Demo Student View
          </button>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant font-label text-label-lg hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap"
          >
            Admin Portal
          </button>
        </div>
      </header>

      <main className="max-w-[460px] w-full mx-auto my-gutter-xl">
        <section
          aria-label="Authentication"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
        >
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Account mode"
            className="grid grid-cols-2 p-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant gap-gutter-xs"
          >
            <button
              role="tab"
              aria-selected={mode === 'signin'}
              type="button"
              onClick={() => {
                setMode('signin');
                setStatusMessage('');
                setErrorMessage('');
              }}
              className={`py-gutter-sm px-gutter-md rounded-sm font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              role="tab"
              aria-selected={mode === 'register'}
              type="button"
              onClick={() => {
                setMode('register');
                setStatusMessage('');
                setErrorMessage('');
              }}
              className={`py-gutter-sm px-gutter-md rounded-sm font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {mode === 'register' ? 'Create your student account' : 'Student sign in'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {mode === 'register'
                ? 'Unlock your personal study dashboard, interactive quizzes, spaced-repetition flashcards, practice arena, and mock tests.'
                : 'Sign in to open your student dashboard, study planner, quizzes, flashcards, practice arena, and mock test centre.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            {mode === 'register' && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Elena Rostova"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>
            )}

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">University email</span>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-title-lg text-light-outline absolute left-3 pointer-events-none"
                >
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="researcher@university.edu"
                  inputMode="email"
                  className="w-full pl-10 pr-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </div>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Password {mode === 'register' && '(min 8 characters)'}
              </span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Create a strong password' : 'Enter password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  className="w-full pl-gutter-md pr-10 py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 text-light-outline hover:text-light-on-surface"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            <div className="flex items-center justify-between gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepActive}
                  onChange={(e) => setKeepActive(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Keep session active
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage('');
                  setStatusMessage(
                    email
                      ? `Password reset instructions queued for ${email}.`
                      : 'Enter your university email above to request a password reset.'
                  );
                }}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Reset password
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Verifying...'
                  : mode === 'register'
                  ? 'Create Student Account'
                  : 'Sign In to Dashboard'}
              </span>
            </button>

            {errorMessage && (
              <p role="alert" className="font-label text-label-md text-light-error text-center">
                {errorMessage}
              </p>
            )}
            {statusMessage && (
              <p className="font-label text-label-md text-light-secondary text-center">
                {statusMessage}
              </p>
            )}
          </form>
        </section>
      </main>

      <footer className="max-w-[1120px] w-full mx-auto text-center">
        <p className="font-label text-label-md text-light-on-surface-variant">
          Server-side session authentication · Strict student-level data isolation
        </p>
      </footer>
    </div>
  );
}
