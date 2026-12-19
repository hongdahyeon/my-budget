import type { AuthUser } from '../../types/auth/auth.types';

interface MyPageProps {
  user: AuthUser;
}

export function MyPage({ user }: MyPageProps) {
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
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
            <dt className="text-slate-500 dark:text-slate-400">권한</dt>
            <dd>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold uppercase text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                {user.role}
              </span>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
