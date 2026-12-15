import React, { useState } from 'react';
import { ShieldCheck, AlertCircle, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

export function LoginView({
  authError,
  onClearError,
}: {
  authError: string | null;
  onClearError: () => void;
}) {
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setLocalError(null);
    onClearError();
    try {
      await signInWithGoogle();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Sign-in was cancelled or failed. Please try again.';
      setLocalError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const displayError = authError || localError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-teal-600 shrink-0"
            >
              <rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="2" />
              <path d="M12 7v10M7 12h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              MediTrack
            </span>
          </div>
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            Pharmacy & Clinic Inventory Control
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200">
            <div>
              <p className="text-xs font-semibold text-teal-700 tracking-wide">
                Medicine Expiry & Stock Monitoring
              </p>
              <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Centralized batch tracking, expiry alerts, and stock control.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Manage medicine catalogs, monitor supplier batches against configurable expiry windows, prevent issuing expired stock, and generate audit-ready inventory reports.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-semibold text-slate-900">Administrator Access</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Configure minimum stock thresholds, manage staff permissions, adjust expiry warning windows, and oversee catalog records.
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">Staff Operations</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Register incoming batches, record stock receipts and issuances, monitor expiry alerts, and export inventory reports.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-8 sm:p-10 bg-slate-50/60 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0" aria-hidden="true" />
              <h2 className="text-lg font-semibold">Authorized Sign In</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Sign in with your Google workspace or clinic account to access the MediTrack inventory database.
            </p>

            {displayError && (
              <div
                role="alert"
                className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{displayError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn}
              className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <p className="mt-4 text-xs text-slate-500 leading-relaxed">
              The first user to sign in is provisioned as an Administrator. Additional staff emails can be pre-authorized by an Admin under Staff &amp; Access.
            </p>
          </div>
        </div>
      </main>

      <footer className="py-5 px-6 text-center text-xs text-slate-500 border-t border-slate-200 bg-white">
        MediTrack · Medicine Expiry Date and Stock Monitoring System
      </footer>
    </div>
  );
}
