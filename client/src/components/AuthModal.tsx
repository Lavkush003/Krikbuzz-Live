import React, { useState } from 'react';
import { X, ShieldCheck, User as UserIcon } from 'lucide-react';
import { api } from '../api';
import { User } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onAuthSuccess: (token: string, user: User) => void;
}

export const AuthModal: React.FC<Props> = ({ open, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.signup(email, password, name);
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPass: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login(demoEmail, demoPass);
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E252B]/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 id="auth-modal-title" className="text-lg font-bold text-[#1E252B]">
            {mode === 'login' ? 'Log in to Krikbuzz Live' : 'Create Fan Account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-lg text-[#5E6C77] hover:text-[#1E252B] hover:bg-[#ECEFF2]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-1.5 p-1 rounded-lg bg-[#ECEFF2] border border-[#E2E8F0] mb-4">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-1.5 rounded text-sm font-semibold transition ${
              mode === 'login' ? 'bg-[#009270] text-white' : 'text-[#5E6C77] hover:text-[#1E252B]'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`flex-1 py-1.5 rounded text-sm font-semibold transition ${
              mode === 'signup' ? 'bg-[#009270] text-white' : 'text-[#5E6C77] hover:text-[#1E252B]'
            }`}
          >
            Sign Up
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-lg border border-[#D32F2F]/30 bg-red-50 px-3 py-2 text-xs text-[#D32F2F] font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-[#1E252B] mb-1">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Virat Fan"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-2 text-sm text-[#1E252B] focus:border-[#009270] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-[#1E252B] mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@krikbuzz.live"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-2 text-sm text-[#1E252B] focus:border-[#009270] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-[#1E252B] mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-2 text-sm text-[#1E252B] focus:border-[#009270] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#009270] hover:bg-[#007A5E] disabled:opacity-50 py-2.5 text-sm font-bold text-white transition"
          >
            {submitting ? 'Please wait...' : mode === 'login' ? 'Log In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5E6C77] mb-2">
            Quick Demo Accounts
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickLogin('fan@krikbuzz.live', 'fan123')}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] hover:bg-[#ECEFF2] py-2 px-3 text-xs font-semibold text-[#1E252B] transition"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#009270]" aria-hidden="true" />
              Fan Demo
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickLogin('admin@krikbuzz.live', 'admin123')}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F8] hover:bg-[#ECEFF2] py-2 px-3 text-xs font-semibold text-[#1E252B] transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#1976D2]" aria-hidden="true" />
              Admin Demo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
