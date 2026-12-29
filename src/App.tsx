import { useCallback, useEffect, useRef, useState } from 'react';
import { LoginModal } from './components/auth/LoginModal';
import { CalendarPage } from './components/calendar/CalendarPage';
import { Dashboard } from './components/dashboard/Dashboard';
import { MyPage } from './components/mypage/MyPage';
import { UsersPage } from './components/users/UsersPage';
import type { AuthUser, UserRole } from './types/auth/auth.types';

type MenuKey = 'dashboard' | 'users' | 'mypage' | 'calendar';

// 메뉴 키별 헤더 타이틀 매핑 상수
const MENU_TITLES: Record<MenuKey, string> = {
  dashboard: '대시보드',
  users: '사용자 관리',
  mypage: '마이페이지',
  calendar: '캘린더',
};

interface NotificationItem {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
  checked?: number;
}

interface BudgetLimitAlert {
  period_type: 'weekly' | 'monthly' | 'yearly';
  limit_amount: number;
  alert_percent: number;
  spent_amount: number;
  usage_percent: number;
}

const BUDGET_PERIOD_LABELS: Record<BudgetLimitAlert['period_type'], string> = {
  weekly: '주별',
  monthly: '월별',
  yearly: '연도별',
};

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const HEALTH_POLL_INTERVAL_MS = 60_000;

/** 앱 전체 레이아웃 셸, 인증 분기, 상단 헤더 아이콘 메뉴 전환을 담당하는 루트 컴포넌트 */
export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [dark, setDark] = useState(false);
  const [connected, setConnected] = useState(false);
  const [dbConnected, setDbConnected] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifItems, setNotifItems] = useState<NotificationItem[]>([]);
  const [limitAlerts, setLimitAlerts] = useState<BudgetLimitAlert[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  // 금일 미완료(unchecked) 일정 및 한도 초과/도달 알림 조회
  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifItems([]);
      setLimitAlerts([]);
      return;
    }
    setNotifLoading(true);
    try {
      const today = getTodayYmd();
      const [calRes, limitRes] = await Promise.all([
        fetch(`/api/calendar/items?start=${today}&end=${today}&category=schedule`, {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch('/api/budget-limits', {
          credentials: 'include',
          cache: 'no-store',
        }),
      ]);
      if (calRes.ok) {
        const data = (await calRes.json()) as { items?: NotificationItem[] };
        setNotifItems((data.items ?? []).filter((item) => !item.checked));
      }
      if (limitRes.ok) {
        const limitData = (await limitRes.json()) as { alerts?: BudgetLimitAlert[] };
        setLimitAlerts(limitData.alerts ?? []);
      }
    } catch {
      // 네트워크 오류 시 기존 목록 유지
    } finally {
      setNotifLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (notifOpen) {
      void fetchNotifications();
    }
  }, [notifOpen, fetchNotifications]);

  useEffect(() => {
    const onRefresh = () => {
      void fetchNotifications();
    };
    window.addEventListener('focus', onRefresh);
    window.addEventListener('calendar-items-updated', onRefresh);
    window.addEventListener('budget-limits-updated', onRefresh);
    return () => {
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener('calendar-items-updated', onRefresh);
      window.removeEventListener('budget-limits-updated', onRefresh);
    };
  }, [fetchNotifications]);

  const handleCheckNotification = async (id: number) => {
    try {
      const res = await fetch(`/api/calendar/items/${id}/checked`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ checked: true }),
      });
      if (!res.ok) return;
      setNotifItems((prev) => prev.filter((item) => item.id !== id));
      window.dispatchEvent(new Event('calendar-items-updated'));
    } catch {
      // ignore
    }
  };

  // /api/health 헬스체크 (1분 주기 + 탭 복귀/수동 클릭 시 즉시 실행)
  const checkHealth = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 5_000);

    try {
      const res = await fetch('/api/health', {
        cache: 'no-store',
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok) {
        if (controllerRef.current === controller) {
          setConnected(false);
          setDbConnected(false);
        }
        return;
      }
      const data = (await res.json()) as { ok?: boolean; db?: boolean };
      if (controllerRef.current === controller) {
        setConnected(Boolean(data.ok));
        setDbConnected(Boolean(data.db));
      }
    } catch {
      if (controllerRef.current === controller) {
        setConnected(false);
        setDbConnected(false);
      }
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    const timerId = window.setInterval(() => {
      void checkHealth();
    }, HEALTH_POLL_INTERVAL_MS);

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkHealth();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      controllerRef.current?.abort();
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, [checkHealth]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: AuthUser | null }) => {
        if (active) setUser(data.user ?? null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    setUser(null);
    setActiveMenu('dashboard');
  }

  if (checking) return null;

  if (!user) {
    return (
      <LoginModal
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setActiveMenu('dashboard');
          void checkHealth();
        }}
      />
    );
  }

  const isAdmin = (user.role as UserRole) === 'admin';
  const currentMenu: MenuKey =
    activeMenu === 'users' && !isAdmin ? 'dashboard' : activeMenu;
  const currentTitle = MENU_TITLES[currentMenu];

  const iconBtnClass = (active: boolean) =>
    `rounded-lg border p-1.5 transition ${
      active
        ? 'border-blue-600 bg-blue-50 text-blue-600 dark:border-blue-500 dark:bg-blue-950/70 dark:text-blue-400'
        : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveMenu('dashboard')}
            title="메인 화면으로 이동"
            className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white">
              B
            </div>
            <span className="text-base font-bold text-blue-600 dark:text-blue-400">
              My Budget
            </span>
          </button>
          <span className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />
          <h2 className="hidden text-base font-bold sm:inline-block">{currentTitle}</h2>
        </div>

        <div className="relative flex items-center gap-2">

          {/* 달력 (캘린더) */}
          <button
            type="button"
            onClick={() => setActiveMenu('calendar')}
            title="캘린더"
            aria-label="캘린더"
            className={iconBtnClass(currentMenu === 'calendar')}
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
              <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
              <line x1="16" x2="16" y1="2" y2="6" />
              <line x1="8" x2="8" y1="2" y2="6" />
              <line x1="3" x2="21" y1="10" y2="10" />
            </svg>
          </button>

          {/* 알림 */}
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setAdminMenuOpen(false);
            }}
            title="알림"
            aria-label="알림"
            className={`${iconBtnClass(notifOpen)} relative`}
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
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {notifItems.length + limitAlerts.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                {notifItems.length + limitAlerts.length > 99
                  ? '99+'
                  : notifItems.length + limitAlerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold">알림</span>
                  {notifItems.length + limitAlerts.length > 0 && (
                    <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-900/40 dark:text-rose-300">
                      {notifItems.length + limitAlerts.length}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  닫기
                </button>
              </div>
              {notifLoading && notifItems.length === 0 && limitAlerts.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                  불러오는 중...
                </p>
              ) : notifItems.length === 0 && limitAlerts.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                  새로운 알림이 없습니다.
                </p>
              ) : (
                <div className="max-h-80 space-y-3 overflow-y-auto pr-0.5">
                  {limitAlerts.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          한도 알림
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {limitAlerts.length}건
                        </span>
                      </div>
                      <ul className="space-y-1.5">
                        {limitAlerts.map((alert) => (
                          <li key={alert.period_type}>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenu('mypage');
                                setNotifOpen(false);
                              }}
                              className="w-full rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-2 text-left text-xs transition hover:bg-amber-100/70 dark:border-amber-900/60 dark:bg-amber-950/30 dark:hover:bg-amber-950/50"
                            >
                              <div className="flex items-center justify-between font-semibold text-amber-800 dark:text-amber-300">
                                <span>{BUDGET_PERIOD_LABELS[alert.period_type]} 한도 {alert.usage_percent}% 도달</span>
                                <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] dark:bg-amber-900/70">
                                  기준 {alert.alert_percent}%
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-amber-700/90 dark:text-amber-400/90">
                                {alert.spent_amount.toLocaleString('ko-KR')}원 /{' '}
                                {alert.limit_amount.toLocaleString('ko-KR')}원
                              </p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {notifItems.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          금일 미완료 일정
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {notifItems.length}건
                        </span>
                      </div>
                      <ul className="space-y-1.5">
                        {notifItems.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                          >
                            <input
                              type="checkbox"
                              checked={false}
                              onChange={() => void handleCheckNotification(item.id)}
                              aria-label={`${item.title} 완료 처리`}
                              className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenu('calendar');
                                setNotifOpen(false);
                              }}
                              className="min-w-0 flex-1 text-left font-medium text-slate-700 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-400"
                            >
                              <span className="block truncate">{item.title}</span>
                              <span className="block text-[10px] text-slate-400 dark:text-slate-500">
                                {item.start_date === item.end_date
                                  ? item.start_date
                                  : `${item.start_date} ~ ${item.end_date}`}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 다크모드 전환 */}
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            title={dark ? '라이트 모드로 전환' : '다크 모드로 전환'}
            aria-label={dark ? '라이트 모드로 전환' : '다크 모드로 전환'}
            className={iconBtnClass(false)}
          >
            {dark ? (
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
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            ) : (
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
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
          </button>

          {/* 관리자 설정 드롭다운 */}
          {isAdmin && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAdminMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                title="관리자 설정"
                aria-label="관리자 설정"
                className={iconBtnClass(adminMenuOpen || currentMenu === 'users')}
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
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
              {adminMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1.5 space-y-1.5 border-b border-slate-100 px-2 pb-2 pt-1 text-xs dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">시스템</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          connected
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                        }`}
                      >
                        {connected ? 'Connected' : 'Disconnected'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">DB</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          dbConnected
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                        }`}
                      >
                        {dbConnected ? 'Connected' : 'Disconnected'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void checkHealth()}
                      className="w-full rounded-lg border border-slate-200 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      상태 새로고침
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenu('users');
                      setAdminMenuOpen(false);
                    }}
                    className={`flex w-full items-center rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                      currentMenu === 'users'
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    사용자 관리
                  </button>
                  <button
                    type="button"
                    disabled={backingUp}
                    onClick={async () => {
                      setBackingUp(true);
                      setBackupNotice(null);
                      try {
                        const res = await fetch('/api/admin/backup', {
                          method: 'POST',
                          credentials: 'include',
                        });
                        const data = (await res.json()) as {
                          ok?: boolean;
                          filename?: string;
                          error?: string;
                        };
                        if (!res.ok || !data.ok) {
                          setBackupNotice(data.error ?? 'DB 백업 실패');
                        } else {
                          setBackupNotice(`백업 완료: ${data.filename}`);
                        }
                      } catch {
                        setBackupNotice('DB 백업 요청 중 오류');
                      } finally {
                        setBackingUp(false);
                      }
                    }}
                    className="mt-0.5 flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>{backingUp ? 'DB 백업 중...' : 'DB 백업'}</span>
                  </button>
                  {backupNotice && (
                    <p className="mt-1 px-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {backupNotice}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 내 프로필 (마이페이지 드롭다운) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen((v) => !v);
                setNotifOpen(false);
                setAdminMenuOpen(false);
              }}
              title={`내 프로필 (${user.name})`}
              aria-label="내 프로필"
              className={iconBtnClass(profileMenuOpen || currentMenu === 'mypage')}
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
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </button>
            {profileMenuOpen && (
              <div className="absolute right-0 top-11 z-40 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-1.5 border-b border-slate-100 px-2.5 pb-2 pt-1 dark:border-slate-800">
                  <p className="truncate text-xs font-bold">{user.name}</p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenu('mypage');
                    setProfileMenuOpen(false);
                  }}
                  className={`flex w-full items-center rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                    currentMenu === 'mypage'
                      ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  마이페이지 이동
                </button>
              </div>
            )}
          </div>

          {/* 로그아웃 */}
          <button
            type="button"
            onClick={() => void handleLogout()}
            title="로그아웃"
            aria-label="로그아웃"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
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
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6">
        {currentMenu === 'dashboard' && <Dashboard user={user} />}
        {currentMenu === 'users' && isAdmin && <UsersPage />}
        {currentMenu === 'mypage' && (
          <MyPage user={user} onUserUpdated={setUser} />
        )}
        {currentMenu === 'calendar' && <CalendarPage />}
      </main>
    </div>
  );
}
