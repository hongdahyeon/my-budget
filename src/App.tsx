import { useCallback, useEffect, useRef, useState } from 'react';
import { LoginModal } from './components/auth/LoginModal';
import { CalendarPage } from './components/calendar/CalendarPage';
import { Dashboard } from './components/dashboard/Dashboard';
import { EntriesPage } from './components/entries/EntriesPage';
import { MyPage } from './components/mypage/MyPage';
import { UsersPage } from './components/users/UsersPage';
import type { AuthUser, UserRole } from './types/auth/auth.types';

type MenuKey = 'dashboard' | 'entries' | 'users' | 'mypage' | 'calendar';

interface MenuItem {
  key: MenuKey;
  label: string;
  section: string;
  adminOnly?: boolean;
}

// 사이드바 메뉴에 노출되는 기본 항목 목록 (마이페이지·달력은 별도 영역에서 진입)
const MENU_ITEMS: MenuItem[] = [
  { key: 'dashboard', label: '대시보드', section: '메인' },
  { key: 'entries', label: '입출금 관리', section: '가게부' },
  { key: 'users', label: '사용자 관리', section: '관리', adminOnly: true },
];

// 메뉴 키별 헤더 타이틀 매핑 상수
const MENU_TITLES: Record<MenuKey, string> = {
  dashboard: '대시보드',
  entries: '입출금 관리',
  users: '사용자 관리',
  mypage: '마이페이지',
  calendar: '달력',
};

const HEALTH_POLL_INTERVAL_MS = 60_000;

/** 앱 전체 레이아웃 셸, 인증 분기, 메뉴/헤더 전환을 담당하는 루트 컴포넌트 */
export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dark, setDark] = useState(false);
  const [connected, setConnected] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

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
        if (controllerRef.current === controller) setConnected(false);
        return;
      }
      const data = (await res.json()) as { ok?: boolean };
      if (controllerRef.current === controller) setConnected(Boolean(data.ok));
    } catch {
      if (controllerRef.current === controller) setConnected(false);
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

  // 권한 및 특수 화면(mypage, calendar)을 고려한 현재 활성 메뉴·제목 계산
  const isAdmin = (user.role as UserRole) === 'admin';
  const visibleMenus = MENU_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const sections = Array.from(new Set(visibleMenus.map((m) => m.section)));
  const currentMenu: MenuKey =
    activeMenu === 'mypage' ||
    activeMenu === 'calendar' ||
    visibleMenus.some((m) => m.key === activeMenu)
      ? activeMenu
      : 'dashboard';
  const currentTitle = MENU_TITLES[currentMenu];

  return (
    <div className="flex h-svh overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside
        className={`flex flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900 ${
          sidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white">
            B
          </div>
          {sidebarOpen && (
            <span className="truncate text-base font-bold text-blue-600 dark:text-blue-400">
              My Budget
            </span>
          )}
        </div>

        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveMenu('mypage')}
            title="마이페이지로 이동"
            className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800 ${
              sidebarOpen ? '' : 'justify-center'
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              {user.name.slice(0, 1)}
            </div>
            {sidebarOpen && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {user.user_id} · {user.role}
                </p>
              </div>
            )}
          </button>
          {sidebarOpen && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="로그아웃"
              aria-label="로그아웃"
              className="ml-1 shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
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
          )}
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto p-3">
          {sections.map((section) => (
            <div key={section}>
              {sidebarOpen && (
                <p className="mb-1.5 px-3 text-[11px] font-semibold text-slate-400">
                  {section}
                </p>
              )}
              <div className="space-y-1">
                {visibleMenus
                  .filter((m) => m.section === section)
                  .map((item) => {
                    const active = currentMenu === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setActiveMenu(item.key)}
                        className={`flex w-full items-center rounded-lg px-3 py-2 text-sm transition ${
                          sidebarOpen ? 'justify-start' : 'justify-center'
                        } ${
                          active
                            ? 'bg-blue-50 font-semibold text-blue-600 dark:bg-blue-950/70 dark:text-blue-400'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">
                          {sidebarOpen ? item.label : item.label.slice(0, 1)}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => void checkHealth()}
            title="클릭 시 즉시 확인 · 1분 주기로 /api/health 상태 확인"
            className={`flex w-full items-center justify-center rounded-lg py-2 text-xs font-semibold transition ${
              connected
                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-400'
            }`}
          >
            {sidebarOpen
              ? connected
                ? 'Connected'
                : 'Disconnected'
              : connected
                ? 'OK'
                : 'ERR'}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="사이드바 토글"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              ☰
            </button>
            <h2 className="text-lg font-bold">{currentTitle}</h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveMenu('calendar')}
              title="달력"
              aria-label="달력"
              className={`rounded-lg border p-1.5 transition ${
                currentMenu === 'calendar'
                  ? 'border-blue-600 bg-blue-50 text-blue-600 dark:border-blue-500 dark:bg-blue-950/70 dark:text-blue-400'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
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
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              title={dark ? '라이트 모드로 전환' : '다크 모드로 전환'}
              aria-label={dark ? '라이트 모드로 전환' : '다크 모드로 전환'}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {currentMenu === 'dashboard' && <Dashboard user={user} />}
          {currentMenu === 'entries' && <EntriesPage user={user} />}
          {currentMenu === 'users' && isAdmin && <UsersPage />}
          {currentMenu === 'mypage' && (
            <MyPage user={user} onUserUpdated={setUser} />
          )}
          {currentMenu === 'calendar' && <CalendarPage />}
        </main>
      </div>
    </div>
  );
}