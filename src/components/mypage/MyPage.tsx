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
  checked?: number;
}

interface RecurringItem {
  id: number;
  category: 'budget' | 'schedule';
  start_date: string;
  end_date: string;
  title: string;
  amount: number;
  memo: string;
  categories: string[];
  is_active: number;
  last_generated_month: string;
}

type BudgetPeriodType = 'weekly' | 'monthly' | 'yearly';

interface BudgetLimitItem {
  period_type: BudgetPeriodType;
  limit_amount: number;
  alert_percent: number;
  spent_amount: number;
  usage_percent: number;
  is_alert: boolean;
  period_start: string;
  period_end: string;
}

const PERIOD_LABELS: Record<BudgetPeriodType, string> = {
  weekly: '주별',
  monthly: '월별',
  yearly: '연도별',
};

const PERIOD_ORDER: BudgetPeriodType[] = ['weekly', 'monthly', 'yearly'];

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

  // 나의 한도 설정 상태
  const [budgetLimits, setBudgetLimits] = useState<Partial<Record<BudgetPeriodType, BudgetLimitItem>>>({});
  const [limitForms, setLimitForms] = useState<
    Record<BudgetPeriodType, { limit_amount: string; alert_percent: number }>
  >({
    weekly: { limit_amount: '', alert_percent: 80 },
    monthly: { limit_amount: '', alert_percent: 80 },
    yearly: { limit_amount: '', alert_percent: 80 },
  });
  const [limitSavingPeriod, setLimitSavingPeriod] = useState<BudgetPeriodType | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);

  const fetchBudgetLimits = async () => {
    try {
      const res = await fetch('/api/budget-limits', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { limits?: BudgetLimitItem[] };
      const map: Partial<Record<BudgetPeriodType, BudgetLimitItem>> = {};
      const nextForms: Record<BudgetPeriodType, { limit_amount: string; alert_percent: number }> = {
        weekly: { limit_amount: '', alert_percent: 80 },
        monthly: { limit_amount: '', alert_percent: 80 },
        yearly: { limit_amount: '', alert_percent: 80 },
      };
      for (const item of data.limits ?? []) {
        map[item.period_type] = item;
        nextForms[item.period_type] = {
          limit_amount: item.limit_amount > 0 ? item.limit_amount.toLocaleString('ko-KR') : '',
          alert_percent: item.alert_percent,
        };
      }
      setBudgetLimits(map);
      setLimitForms(nextForms);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void fetchBudgetLimits();
  }, []);

  const handleSaveLimit = async (periodType: BudgetPeriodType) => {
    const form = limitForms[periodType];
    const numericAmount = Number(form.limit_amount.replace(/,/g, '').trim() || '0');
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setLimitMessage('올바른 한도 금액을 입력해 주세요.');
      return;
    }
    setLimitSavingPeriod(periodType);
    setLimitMessage(null);
    try {
      const res = await fetch('/api/budget-limits', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          period_type: periodType,
          limit_amount: numericAmount,
          alert_percent: form.alert_percent,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setLimitMessage(err.error ?? '한도 저장에 실패했습니다.');
        return;
      }
      await fetchBudgetLimits();
      window.dispatchEvent(new Event('budget-limits-updated'));
      setLimitMessage(`${PERIOD_LABELS[periodType]} 한도가 저장되었습니다.`);
    } catch {
      setLimitMessage('한도 저장 중 오류가 발생했습니다.');
    } finally {
      setLimitSavingPeriod(null);
    }
  };

  const handleDeleteLimit = async (periodType: BudgetPeriodType) => {
    setLimitSavingPeriod(periodType);
    setLimitMessage(null);
    try {
      const res = await fetch(`/api/budget-limits/${periodType}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) return;
      await fetchBudgetLimits();
      window.dispatchEvent(new Event('budget-limits-updated'));
      setLimitMessage(`${PERIOD_LABELS[periodType]} 한도가 해제되었습니다.`);
    } catch {
      setLimitMessage('한도 해제 중 오류가 발생했습니다.');
    } finally {
      setLimitSavingPeriod(null);
    }
  };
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

  // 월별 반복 항목 상태
  const [recurringItems, setRecurringItems] = useState<RecurringItem[]>([]);
  const [loadingRecurring, setLoadingRecurring] = useState(true);
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRecId, setEditingRecId] = useState<number | null>(null);
  const [recCategory, setRecCategory] = useState<'budget' | 'schedule'>('budget');
  const [recStartDay, setRecStartDay] = useState<number>(() => new Date().getDate());
  const [recEndDay, setRecEndDay] = useState<number>(() => new Date().getDate());
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategories, setRecCategories] = useState('');
  const [recMemo, setRecMemo] = useState('');
  const [recActive, setRecActive] = useState(true);
  const [recSaving, setRecSaving] = useState(false);
  const [recError, setRecError] = useState('');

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

  const todayCheckedCount = useMemo(
    () => todaySchedules.filter((item) => Boolean(item.checked)).length,
    [todaySchedules]
  );

  const allTodaySchedulesDone =
    todaySchedules.length > 0 && todayCheckedCount === todaySchedules.length;

  const fetchRecurringItems = async () => {
    setLoadingRecurring(true);
    try {
      const res = await fetch('/api/recurring-items', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: RecurringItem[] };
      setRecurringItems(data.items ?? []);
    } finally {
      setLoadingRecurring(false);
    }
  };

  useEffect(() => {
    void fetchRecurringItems();
  }, []);

  const handleToggleTodaySchedule = async (item: TodayCalendarItem) => {
    const nextChecked = item.checked ? 0 : 1;
    setTodayItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, checked: nextChecked } : row))
    );
    const res = await fetch(`/api/calendar/items/${item.id}/checked`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ checked: nextChecked }),
    });
    if (!res.ok) {
      setTodayItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, checked: item.checked } : row))
      );
    }
  };

  const openNewRecModal = () => {
    const todayDay = new Date().getDate();
    setEditingRecId(null);
    setRecCategory('budget');
    setRecStartDay(todayDay);
    setRecEndDay(todayDay);
    setRecTitle('');
    setRecAmount('');
    setRecCategories('');
    setRecMemo('');
    setRecActive(true);
    setRecError('');
    setRecModalOpen(true);
  };

  const openEditRecModal = (item: RecurringItem) => {
    const sDay = Number(item.start_date.split('-')[2] || 1);
    const eDay = Number(item.end_date.split('-')[2] || sDay);
    setEditingRecId(item.id);
    setRecCategory(item.category);
    setRecStartDay(sDay);
    setRecEndDay(eDay);
    setRecTitle(item.title);
    setRecAmount(item.amount ? item.amount.toLocaleString('ko-KR') : '');
    setRecCategories(item.categories.join(', '));
    setRecMemo(item.memo);
    setRecActive(Boolean(item.is_active));
    setRecError('');
    setRecModalOpen(true);
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecError('');
    setRecSaving(true);
    try {
      const ym = todayKey.slice(0, 7);
      const sDay = Math.min(31, Math.max(1, Number(recStartDay) || 1));
      const eDay = Math.min(31, Math.max(1, Number(recEndDay) || sDay));
      const payload = {
        category: recCategory,
        start_date: `${ym}-${String(sDay).padStart(2, '0')}`,
        end_date: `${ym}-${String(eDay).padStart(2, '0')}`,
        title: recTitle.trim(),
        amount: recCategory === 'budget' ? Number(recAmount.replace(/,/g, '') || 0) : 0,
        memo: recMemo.trim(),
        categories: recCategories
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        is_active: recActive ? 1 : 0,
      };
      const url = editingRecId ? `/api/recurring-items/${editingRecId}` : '/api/recurring-items';
      const method = editingRecId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setRecError(data.error || '저장에 실패했습니다.');
        return;
      }
      setRecModalOpen(false);
      await fetchRecurringItems();
    } catch {
      setRecError('서버와 통신할 수 없습니다.');
    } finally {
      setRecSaving(false);
    }
  };

  const handleDeleteRecurring = async (id: number) => {
    const res = await fetch(`/api/recurring-items/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) {
      setRecurringItems((prev) => prev.filter((item) => item.id !== id));
    }
  };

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
            <div className="flex items-center gap-2">
              {todaySchedules.length > 0 && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    allTodaySchedulesDone
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300'
                  }`}
                >
                  {allTodaySchedulesDone
                    ? `모두 완료 (${todayCheckedCount}/${todaySchedules.length})`
                    : `${todayCheckedCount}/${todaySchedules.length} 완료`}
                </span>
              )}
              <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-600 dark:bg-violet-950/70 dark:text-violet-300">
                {todaySchedules.length}건
              </span>
            </div>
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
                <label
                  key={item.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(item.checked)}
                    onChange={() => void handleToggleTodaySchedule(item)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-semibold ${
                        item.checked
                          ? 'text-slate-400 line-through dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {item.title}
                    </p>
                    {item.memo && (
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {item.memo}
                      </p>
                    )}
                  </div>
                </label>
              ))
            )}
          </div>
        </div>

        {/* 월별 반복 지출/일정 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h4 className="text-base font-bold">월별 반복 지출/일정</h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                매월 1일에 자동으로 달력에 등록됩니다.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewRecModal}
              className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              + 반복 등록
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {loadingRecurring ? (
              <p className="py-4 text-center text-xs text-slate-400">
                불러오는 중...
              </p>
            ) : recurringItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                등록된 월별 반복 항목이 없습니다.
              </p>
            ) : (
              recurringItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          item.category === 'budget'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-violet-50 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300'
                        }`}
                      >
                        {item.category === 'budget' ? '가게부' : '일정표'}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {item.title}
                      </span>
                      {!item.is_active && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800">
                          비활성
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      매월 {Number(item.start_date.split('-')[2] || 1)}일
                      {item.end_date !== item.start_date
                        ? ` ~ ${Number(item.end_date.split('-')[2] || 1)}일`
                        : ''}
                      {item.category === 'budget'
                        ? ` · ${item.amount.toLocaleString()}원`
                        : ''}
                    </p>
                    {item.categories.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.categories.map((cat) => (
                          <span
                            key={cat}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{cat}
                          </span>
                        ))}
                      </div>
                    )}
                    {item.memo && (
                      <p className="mt-1 text-slate-500 dark:text-slate-400">
                        {item.memo}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditRecModal(item)}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      수정
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRecurring(item.id)}
                      className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      삭제
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 나의 한도 설정 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-bold">나의 한도 설정</h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                주별·월별·연도별 지출 한도와 알림 기준(%)을 설정하면 기준 도달 시 상단 알림에 표시됩니다.
              </p>
            </div>
            {limitMessage && (
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                {limitMessage}
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {PERIOD_ORDER.map((periodType) => {
              const saved = budgetLimits[periodType];
              const form = limitForms[periodType];
              const isSaving = limitSavingPeriod === periodType;
              const progress = saved ? Math.min(100, saved.usage_percent) : 0;

              return (
                <div
                  key={periodType}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {PERIOD_LABELS[periodType]} 한도
                    </span>
                    {saved && saved.limit_amount > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          saved.is_alert
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        }`}
                      >
                        {saved.usage_percent}% 사용
                      </span>
                    )}
                  </div>

                  {saved && saved.limit_amount > 0 && (
                    <div className="mt-2">
                      <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{saved.spent_amount.toLocaleString('ko-KR')}원</span>
                        <span>{saved.limit_amount.toLocaleString('ko-KR')}원</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all ${
                            saved.is_alert ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        한도 금액 (원)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={form.limit_amount}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, '');
                          const formatted = raw ? Number(raw).toLocaleString('ko-KR') : '';
                          setLimitForms((prev) => ({
                            ...prev,
                            [periodType]: { ...prev[periodType], limit_amount: formatted },
                          }));
                        }}
                        placeholder="예: 500,000"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        알림 설정 (%)
                      </label>
                      <select
                        value={form.alert_percent}
                        onChange={(e) =>
                          setLimitForms((prev) => ({
                            ...prev,
                            [periodType]: {
                              ...prev[periodType],
                              alert_percent: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value={70}>70% 도달 시 알림</option>
                        <option value={80}>80% 도달 시 알림</option>
                        <option value={90}>90% 도달 시 알림</option>
                        <option value={95}>95% 도달 시 알림</option>
                        <option value={100}>100% 도달 시 알림</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveLimit(periodType)}
                        className="flex-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {isSaving ? '저장 중...' : '저장'}
                      </button>
                      {saved && (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleDeleteLimit(periodType)}
                          className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          해제
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 월별 반복 항목 등록/수정 모달 */}
      {recModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-bold">
                {editingRecId ? '월별 반복 항목 수정' : '월별 반복 항목 등록'}
              </h4>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveRecurring(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRecCategory('budget')}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    recCategory === 'budget'
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  가게부
                </button>
                <button
                  type="button"
                  onClick={() => setRecCategory('schedule')}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    recCategory === 'schedule'
                      ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  일정표
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    시작 일 (매월)
                  </label>
                  <select
                    value={recStartDay}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setRecStartDay(val);
                      if (recEndDay < val) setRecEndDay(val);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        매월 {d}일
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    종료 일 (매월)
                  </label>
                  <select
                    value={recEndDay}
                    onChange={(e) => setRecEndDay(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        매월 {d}일
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  제목
                </label>
                <input
                  type="text"
                  required
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="예: 넷플릭스"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              {recCategory === 'budget' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    금액
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={recAmount}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^0-9]/g, '');
                      setRecAmount(digits ? Number(digits).toLocaleString('ko-KR') : '');
                    }}
                    placeholder="17,000"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  카테고리 (쉼표로 구분)
                </label>
                <input
                  type="text"
                  value={recCategories}
                  onChange={(e) => setRecCategories(e.target.value)}
                  placeholder="예: 넷플릭스, 가족계정"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  메모
                </label>
                <input
                  type="text"
                  value={recMemo}
                  onChange={(e) => setRecMemo(e.target.value)}
                  placeholder="메모를 입력하세요"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={recActive}
                  onChange={(e) => setRecActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                매월 1일 자동 등록 활성화
              </label>
              {recError && <p className="text-xs text-rose-500">{recError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={recSaving}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {recSaving ? '저장 중...' : '저장'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
