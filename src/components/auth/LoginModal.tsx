import { useEffect, useState } from 'react';
import type { AuthMode, AuthUser } from '../../types/auth/auth.types';

interface LoginModalProps {
  onAuthenticated: (user: AuthUser) => void;
}

const REMEMBER_KEY = 'my_budget_user_id';

export function LoginModal({ onAuthenticated }: LoginModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [rememberId, setRememberId] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(REMEMBER_KEY);
    if (saved) {
      setUserId(saved);
      setRememberId(true);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { user_id: userId.trim(), password }
          : { user_id: userId.trim(), name: name.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || '인증에 실패했습니다.');
        return;
      }

      if (rememberId) {
        localStorage.setItem(REMEMBER_KEY, userId.trim());
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }

      setPassword('');
      onAuthenticated(data.user);
    } catch {
      setError('서버와 통신할 수 없습니다.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-100/95 p-4 dark:bg-slate-950/95">
      <div className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* 상단 헤더 */}
        <div className="bg-blue-600 px-6 py-7 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/15">
            <svg
              className="h-6 w-6 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h1 className="text-xl font-bold tracking-tight">My Budget Login</h1>
          <p className="mt-1 text-xs text-blue-100">
            {mode === 'login'
              ? '시스템에 접속하려면 로그인하세요'
              : '새 계정을 만들고 시작하세요'}
          </p>
        </div>

        {/* 폼 영역 */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6 text-left">
          <div>
            <label
              htmlFor="login-user-id"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              아이디
            </label>
            <input
              id="login-user-id"
              required
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Enter User ID"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="login-name"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                이름
              </label>
              <input
                id="login-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter Name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              비밀번호
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Password"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {mode === 'login' && (
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={rememberId}
                onChange={(e) => setRememberId(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-blue-600"
              />
              아이디 기억하기
            </label>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? '처리 중...' : mode === 'login' ? '로그인' : '회원가입'}
          </button>

          <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
            <span>SQLite 인증 연동</span>
            <button
              type="button"
              onClick={() => {
                setMode((prev) => (prev === 'login' ? 'register' : 'login'));
                setError('');
              }}
              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {mode === 'login' ? '회원가입' : '로그인으로 돌아가기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}