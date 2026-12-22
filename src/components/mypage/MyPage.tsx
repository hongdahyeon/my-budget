import { useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '../../types/auth/auth.types';

interface MyPageProps {
  user: AuthUser;
  onUserUpdated?: (user: AuthUser) => void;
}

interface TodayCalendarItem {
  id: number;
  category: 'budget' | 'schedule';
  start_date: string;
  end_date: string;
  title: string;
  amount: number;
  memo: string;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 좌측(프로필 정보 및 이름 수정 모달)과 우측(오늘의 지출 내역 및 할일) 패널로 구성된 마이페이지 화면 */
export function MyPage({ user, onUserUpdated }: MyPageProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editEmail, setEditEmail] = useState(user.email || '');
  const [emailCheckedOk, setEmailCheckedOk] = useState(true);
  const [emailCheckMessage, setEmailCheckMessage] = useState('');
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // 비밀번호 변경 모달 상태
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const [todayItems, setTodayItems] = useState<TodayCalendarItem[]>([]);
  const [loadingToday, setLoadingToday] = useState(true);

  const todayKey = useMemo(() => getTodayDateKey(), []);

  // 오늘 날짜에 해당하는 달력 항목(지출 내역 / 할일) 조회
  useEffect(() => {
    let active = true;
    setLoadingToday(true);
    fetch(
      `/api/calendar/items?start=${encodeURIComponent(todayKey)}&end=${encodeURIComponent(todayKey)}`,
      { credentials: 'include' }
    )
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { items?: TodayCalendarItem[] };
        if (active) setTodayItems(data.items ?? []);
      })
      .finally(() => {
        if (active) setLoadingToday(false);
      });

    return () => {
      active = false;
    };
  }, [todayKey]);

  const todayBudgets = useMemo(
    () => todayItems.filter((item) => item.category === 'budget'),
    [todayItems]
  );

  const todaySchedules = useMemo(
    () => todayItems.filter((item) => item.category === 'schedule'),
    [todayItems]
  );

  const totalTodayBudget = useMemo(
    () => todayBudgets.reduce((sum, item) => sum + (item.amount || 0), 0),
    [todayBudgets]
  );

  const openEditModal = () => {
    setEditName(user.name);
    setEditEmail(user.email || `${user.user_id}@my-budget.com`);
    setEmailCheckedOk(true);
    setEmailCheckMessage('');
    setSaveError('');
    setEditOpen(true);
  };

  // 이메일 중복 확인 API 호출
  const handleCheckDuplicateEmail = async () => {
    const trimmed = editEmail.trim().toLowerCase();
    setSaveError('');
    setEmailCheckMessage('');
    setEmailCheckedOk(false);

    if (!trimmed || !trimmed.includes('@')) {
      setSaveError('올바른 이메일을 입력하세요.');
      return;
    }

    setCheckingEmail(true);
    try {
      const res = await fetch(
        `/api/auth/check-email?email=${encodeURIComponent(trimmed)}`,
        { credentials: 'include' }
      );
      const data = (await res.json()) as { available?: boolean; error?: string };
      if (!res.ok) {
        setSaveError(data.error || '이메일 중복 확인에 실패했습니다.');
        return;
      }
      if (data.available) {
        setEmailCheckedOk(true);
        setEmailCheckMessage('사용 가능한 이메일입니다.');
      } else {
        setSaveError('이미 사용 중인 이메일입니다.');
      }
    } catch {
      setSaveError('서버와 통신할 수 없습니다.');
    } finally {
      setCheckingEmail(false);
    }
  };

  const openPwModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwError('');
    setPwSuccess('');
    setPwOpen(true);
  };

  // 비밀번호 변경 모달 저장 처리
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError('모든 비밀번호 입력란을 채워주세요.');
      return;
    }
    if (newPassword.length < 4) {
      setPwError('신규 비밀번호는 4자 이상 입력하세요.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('신규 비밀번호와 비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setPwError(data.error || '비밀번호 변경에 실패했습니다.');
        return;
      }
      setPwSuccess('비밀번호가 변경되었습니다.');
      setTimeout(() => setPwOpen(false), 800);
    } catch {
      setPwError('서버와 통신할 수 없습니다.');
    } finally {
      setPwSaving(false);
    }
  };

  // 이름 및 이메일 수정 모달 저장 처리
  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editName.trim();
    const trimmedEmail = editEmail.trim().toLowerCase();
    if (!trimmed) {
      setSaveError('이름을 입력하세요.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setSaveError('올바른 이메일을 입력하세요.');
      return;
    }
    if (!emailCheckedOk) {
      setSaveError('이메일 중복확인을 먼저 진행하세요.');
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: trimmed, email: trimmedEmail }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setSaveError(data.error || '정보 수정에 실패했습니다.');
        return;
      }

      onUserUpdated?.(data.user);
      setEditOpen(false);
    } catch {
      setSaveError('서버와 통신할 수 없습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* 좌측 패널: 사용자 정보 및 수정 */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xl font-bold text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                {user.name.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-lg font-bold">{user.name}</h3>
                <p className="truncate text-sm text-slate-500 dark:text-slate-400">
                  @{user.user_id}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openPwModal}
                className="inline-flex shrink-0 items-center rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                비밀번호 수정
              </button>
              <button
                type="button"
                onClick={openEditModal}
                title="내 정보 수정"
                aria-label="내 정보 수정"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
              >
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              </svg>
              수정
            </button>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
            <h4 className="text-base font-bold">계정 정보</h4>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              현재 로그인된 사용자 정보입니다.
            </p>
          </div>

          <dl className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
            <div className="flex items-center justify-between px-6 py-4">
              <dt className="text-slate-500 dark:text-slate-400">이름</dt>
              <dd className="font-medium">{user.name}</dd>
            </div>
            <div className="flex items-center justify-between px-6 py-4">
              <dt className="text-slate-500 dark:text-slate-400">아이디</dt>
              <dd className="font-medium">{user.user_id}</dd>
            </div>
            <div className="flex items-center justify-between px-6 py-4">
              <dt className="text-slate-500 dark:text-slate-400">이메일</dt>
              <dd className="font-medium">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between px-6 py-4">
              <dt className="text-slate-500 dark:text-slate-400">권한</dt>
              <dd>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold uppercase text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                  {user.role}
                </span>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* 우측 패널: 오늘의 지출 내역 & 오늘의 할일 */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h4 className="text-base font-bold">오늘 나의 지출 내역</h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {todayKey} 기준
              </p>
            </div>
            <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
              {totalTodayBudget.toLocaleString('ko-KR')}원
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {loadingToday ? (
              <p className="py-4 text-center text-xs text-slate-400">
                불러오는 중...
              </p>
            ) : todayBudgets.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                오늘 등록된 지출 내역이 없습니다.
              </p>
            ) : (
              todayBudgets.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {item.title}
                    </p>
                    {item.memo && (
                      <p className="truncate text-slate-500 dark:text-slate-400">
                        {item.memo}
                      </p>
                    )}
                  </div>
                  <span className="ml-3 shrink-0 font-semibold text-blue-600 dark:text-blue-400">
                    {item.amount.toLocaleString('ko-KR')}원
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h4 className="text-base font-bold">오늘 나의 할일</h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {todayKey} 기준
              </p>
            </div>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-600 dark:bg-violet-950/70 dark:text-violet-300">
              {todaySchedules.length}건
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {loadingToday ? (
              <p className="py-4 text-center text-xs text-slate-400">
                불러오는 중...
              </p>
            ) : todaySchedules.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                오늘 등록된 할일이 없습니다.
              </p>
            ) : (
              todaySchedules.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800"
                >
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    {item.title}
                  </p>
                  {item.memo && (
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      {item.memo}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 이름 수정 모달 */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-bold">내 정보 수정</h4>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                title="닫기"
                aria-label="닫기"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveName(e)} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  이름
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="이름을 입력하세요"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  이메일
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditEmail(val);
                      const isSame =
                        val.trim().toLowerCase() === (user.email || '').toLowerCase();
                      setEmailCheckedOk(isSame);
                      setEmailCheckMessage('');
                    }}
                    placeholder="example@my-budget.com"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    disabled={checkingEmail}
                    onClick={() => void handleCheckDuplicateEmail()}
                    className="shrink-0 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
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

              {saveError && (
                <p className="text-xs font-medium text-rose-500">{saveError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? '저장 중...' : '저장'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 비밀번호 수정 모달 */}
      {pwOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-bold">비밀번호 수정</h4>
              <button
                type="button"
                onClick={() => setPwOpen(false)}
                title="닫기"
                aria-label="닫기"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePassword(e)} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  현재 비밀번호
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="현재 비밀번호"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  신규 비밀번호
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="신규 비밀번호 (4자 이상)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  비밀번호 확인
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="신규 비밀번호 확인"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {pwError && (
                <p className="text-xs font-medium text-rose-500">{pwError}</p>
              )}
              {pwSuccess && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {pwSuccess}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {pwSaving ? '변경 중...' : '변경'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
