import type { AuthUser } from '../../types/auth/auth.types';

interface EntriesPageProps {
  user: AuthUser;
}

/** 사용자의 수입/지출 내역을 관리하는 입출금 화면 */
export function EntriesPage({ user }: EntriesPageProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">입출금 관리</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {user.user_id} 계정의 수입/지출 내역 화면입니다.
          </p>
        </div>
      </div>
    </section>
  );
}