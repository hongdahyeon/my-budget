import { useEffect, useState, type FormEvent } from 'react';
import type { AuthResponse, AuthUser, UserRole } from '../../types/auth/auth.types';

interface LoginModalProps {
  onAuthenticated: (user: AuthUser) => void;
}

const REMEMBER_ID_KEY = 'my_budget_remember_user_id';

/** 로그인 및 회원가입 오버레이 모달을 제공하는 인증 컴포넌트 */
export function LoginModal({ onAuthenticated }: LoginModalProps) {
  // 로그인 폼 상태
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [rememberId, setRememberId] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // 회원가입 오버레이 모달 상태
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regUserId, setRegUserId] = useState('');
  const [idCheckMessage, setIdCheckMessage] = useState('');
  const [idCheckedOk, setIdCheckedOk] = useState(false);
  const [checkingId, setCheckingId] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [emailCheckMessage, setEmailCheckMessage] = useState('');
  const [emailCheckedOk, setEmailCheckedOk] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [regRole, setRegRole] = useState<UserRole>('user');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [registerError, setRegisterError] = useState('');
  const [registering, setRegistering] = useState(false);

  // 비밀번호 초기화 모달 상태
  const [resetOpen, setResetOpen] = useState(false);
  const [resetUserId, setResetUserId] = useState('');
  const [resetName, setResetName] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');
  const [resetting, setResetting] = useState(false);

  // 저장된 아이디 불러오기
  useEffect(() => {
    const saved = localStorage.getItem(REMEMBER_ID_KEY);
    if (saved) {
      setUserId(saved);
      setRememberId(true);
    }
  }, []);

  // 회원가입 모달 초기화 후 열기
  function openRegisterModal() {
    setRegisterError('');
    setIdCheckMessage('');
    setIdCheckedOk(false);
    setRegUserId('');
    setRegName('');
    setRegEmail('');
    setEmailCheckMessage('');
    setEmailCheckedOk(false);
    setRegRole('user');
    setRegPassword('');
    setRegPasswordConfirm('');
    setRegisterOpen(true);
  }

  function openResetModal() {
    setResetError('');
    setResetSuccess('');
    setResetUserId('');
    setResetName('');
    setResetEmail('');
    setResetPassword('');
    setResetPasswordConfirm('');
    setResetOpen(true);
  }

  async function handleResetSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');

    if (!resetUserId.trim() || !resetName.trim() || !resetEmail.trim() || !resetPassword) {
      setResetError('모든 항목을 입력하세요.');
      return;
    }
    if (resetPassword.length < 4) {
      setResetError('신규 비밀번호는 4자 이상 입력하세요.');
      return;
    }
    if (resetPassword !== resetPasswordConfirm) {
      setResetError('비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setResetting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: resetUserId.trim(),
          name: resetName.trim(),
          email: resetEmail.trim().toLowerCase(),
          newPassword: resetPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setResetError(data.error || '비밀번호 초기화에 실패했습니다.');
        return;
      }
      setResetSuccess('비밀번호가 초기화되었습니다. 새 비밀번호로 로그인하세요.');
      setTimeout(() => setResetOpen(false), 900);
    } catch {
      setResetError('서버와 통신할 수 없습니다.');
    } finally {
      setResetting(false);
    }
  }

  // 아이디 중복 확인 API 호출
  async function handleCheckDuplicateId() {
    const trimmed = regUserId.trim();
    setRegisterError('');
    setIdCheckMessage('');
    setIdCheckedOk(false);

    if (!trimmed) {
      setRegisterError('중복 확인할 아이디를 입력하세요.');
      return;
    }

    setCheckingId(true);
    try {
      const res = await fetch(
        `/api/auth/check-id?user_id=${encodeURIComponent(trimmed)}`,
        { credentials: 'include' }
      );
      const data = (await res.json()) as AuthResponse;
      if (!res.ok) {
        setRegisterError(data.error || '중복 확인에 실패했습니다.');
        return;
      }
      if (data.available) {
        setIdCheckedOk(true);
        setIdCheckMessage('사용 가능한 아이디입니다.');
      } else {
        setRegisterError('이미 사용 중인 아이디입니다.');
      }
    } catch {
      setRegisterError('서버와 통신할 수 없습니다.');
    } finally {
      setCheckingId(false);
    }
  }

  // 이메일 중복 확인 API 호출
  async function handleCheckDuplicateEmail() {
    const trimmed = regEmail.trim().toLowerCase();
    setRegisterError('');
    setEmailCheckMessage('');
    setEmailCheckedOk(false);

    if (!trimmed || !trimmed.includes('@')) {
      setRegisterError('올바른 이메일을 입력하세요.');
      return;
    }

    setCheckingEmail(true);
    try {
      const res = await fetch(
        `/api/auth/check-email?email=${encodeURIComponent(trimmed)}`,
        { credentials: 'include' }
      );
      const data = (await res.json()) as AuthResponse;
      if (!res.ok) {
        setRegisterError(data.error || '이메일 중복 확인에 실패했습니다.');
        return;
      }
      if (data.available) {
        setEmailCheckedOk(true);
        setEmailCheckMessage('사용 가능한 이메일입니다.');
      } else {
        setRegisterError('이미 사용 중인 이메일입니다.');
      }
    } catch {
      setRegisterError('서버와 통신할 수 없습니다.');
    } finally {
      setCheckingEmail(false);
    }
  }

  // 로그인 폼 제출 처리
  async function handleLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);

    try {
      const trimmedId = userId.trim();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ user_id: trimmedId, password }),
      });

      const data = (await res.json()) as AuthResponse;
      if (!res.ok || !data.user) {
        setLoginError(data.error || '로그인에 실패했습니다.');
        return;
      }

      if (rememberId) {
        localStorage.setItem(REMEMBER_ID_KEY, trimmedId);
      } else {
        localStorage.removeItem(REMEMBER_ID_KEY);
      }

      setPassword('');
      onAuthenticated(data.user);
    } catch {
      setLoginError('서버와 통신할 수 없습니다.');
    } finally {
      setLoggingIn(false);
    }
  }

  // 회원가입 폼 제출 및 유효성 검사
  async function handleRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRegisterError('');

    const trimmedId = regUserId.trim();
    const trimmedName = regName.trim();
    const trimmedEmail = regEmail.trim().toLowerCase();

    if (!trimmedId || !trimmedName || !trimmedEmail || !regPassword) {
      setRegisterError('아이디, 이름, 이메일, 비밀번호를 모두 입력하세요.');
      return;
    }
    if (!idCheckedOk) {
      setRegisterError('아이디 중복확인을 먼저 진행하세요.');
      return;
    }
    if (!emailCheckedOk) {
      setRegisterError('이메일 중복확인을 먼저 진행하세요.');
      return;
    }
    if (regPassword.length < 4) {
      setRegisterError('비밀번호는 4자 이상 입력하세요.');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setRegisterError('비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setRegistering(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          user_id: trimmedId,
          name: trimmedName,
          email: trimmedEmail,
          password: regPassword,
          role: regRole,
        }),
      });

      const data = (await res.json()) as AuthResponse;
      if (!res.ok || !data.user) {
        setRegisterError(data.error || '회원가입에 실패했습니다.');
        return;
      }

      setRegisterOpen(false);
      onAuthenticated(data.user);
    } catch {
      setRegisterError('서버와 통신할 수 없습니다.');
    } finally {
      setRegistering(false);
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
      {/* 메인 로그인 카드 */}
      <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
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
          <h1 className="text-xl font-bold tracking-tight">나만의 작은 가게부</h1>
          <p className="mt-1 text-xs text-blue-100">시스템에 접속하려면 로그인하세요</p>
        </div>

        <form onSubmit={handleLoginSubmit} className="space-y-4 p-6 text-left">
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
              placeholder="아이디 입력"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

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
              placeholder="비밀번호 (4자 이상)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={rememberId}
              onChange={(e) => setRememberId(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-blue-600"
            />
            아이디 기억하기
          </label>

          {loginError && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
            >
              {loginError}
            </p>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {loggingIn ? '로그인 중...' : '로그인'}
          </button>

          <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
            <span>SQLite 인증 연동</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={openResetModal}
                className="font-medium text-slate-600 hover:underline dark:text-slate-300"
              >
                비밀번호 초기화
              </button>
              <button
                type="button"
                onClick={openRegisterModal}
                className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                회원가입
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 비밀번호 초기화 오버레이 모달 */}
      {resetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                비밀번호 초기화
              </h2>
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleResetSubmit} className="space-y-3 p-6 text-left">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  아이디
                </label>
                <input
                  required
                  value={resetUserId}
                  onChange={(e) => setResetUserId(e.target.value)}
                  placeholder="아이디"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  이름
                </label>
                <input
                  required
                  value={resetName}
                  onChange={(e) => setResetName(e.target.value)}
                  placeholder="이름"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  이메일
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="example@my-budget.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  신규 비밀번호
                </label>
                <input
                  type="password"
                  required
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="신규 비밀번호 (4자 이상)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  비밀번호 확인
                </label>
                <input
                  type="password"
                  required
                  value={resetPasswordConfirm}
                  onChange={(e) => setResetPasswordConfirm(e.target.value)}
                  placeholder="비밀번호 확인"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {resetError && (
                <p className="text-xs font-medium text-rose-500">{resetError}</p>
              )}
              {resetSuccess && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {resetSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={resetting}
                className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {resetting ? '처리 중...' : '비밀번호 변경'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 회원가입 오버레이 모달 */}
      {registerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="register-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2
                id="register-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                회원가입
              </h2>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-3.5 p-6 text-left">
              <div>
                <label
                  htmlFor="reg-user-id"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  아이디
                </label>
                <div className="flex gap-2">
                  <input
                    id="reg-user-id"
                    required
                    value={regUserId}
                    onChange={(e) => {
                      setRegUserId(e.target.value);
                      setIdCheckedOk(false);
                      setIdCheckMessage('');
                    }}
                    placeholder="아이디"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={checkingId}
                    onClick={() => void handleCheckDuplicateId()}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {checkingId ? '확인 중' : '중복확인'}
                  </button>
                </div>
                {idCheckMessage && (
                  <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                    {idCheckMessage}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-name"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  이름
                </label>
                <input
                  id="reg-name"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="이름"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  이메일
                </label>
                <div className="flex gap-2">
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => {
                      setRegEmail(e.target.value);
                      setEmailCheckedOk(false);
                      setEmailCheckMessage('');
                    }}
                    placeholder="example@my-budget.com"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={checkingEmail}
                    onClick={() => void handleCheckDuplicateEmail()}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {checkingEmail ? '확인 중' : '중복확인'}
                  </button>
                </div>
                {emailCheckMessage && (
                  <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                    {emailCheckMessage}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-role"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  권한 (role)
                </label>
                <select
                  id="reg-role"
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="user">일반 사용자 (user)</option>
                  <option value="admin">관리자 (admin)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  비밀번호
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="4자리 이상 입력"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password-confirm"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  비밀번호 확인
                </label>
                <input
                  id="reg-password-confirm"
                  type="password"
                  required
                  value={regPasswordConfirm}
                  onChange={(e) => setRegPasswordConfirm(e.target.value)}
                  placeholder="다시 한번 입력하세요"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {registerError && (
                <p
                  role="alert"
                  className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
                >
                  {registerError}
                </p>
              )}

              <button
                type="submit"
                disabled={registering}
                className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {registering ? '가입 처리 중...' : '가입하기'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}