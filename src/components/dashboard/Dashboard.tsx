import type { AuthUser } from '../../types/auth/auth.types';

interface DashboardProps {
  user: AuthUser;
}

/** 로그인된 사용자의 요약 정보(계정, 권한, DB 상태)를 보여주는 대시보드 화면 */
export function Dashboard({ user }: DashboardProps) {
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">로그인 계정</p>
          <p className="mt-1.5 text-lg font-bold">{user.name}</p>
          <p className="text-xs text-slate-400">{user.user_id}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">권한</p>
          <p className="mt-1.5 text-lg font-bold uppercase text-blue-600 dark:text-blue-400">
            {user.role}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">DB 상태</p>
          <p className="mt-1.5 text-lg font-bold text-emerald-600 dark:text-emerald-400">
            SQLite 연결됨
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-bold">대시보드</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          좌측 메뉴에서 입출금 관리{user.role === 'admin' ? ' 및 사용자 관리' : ''}로 이동할 수 있습니다.
        </p>
      </div>
    </section>
  );
}