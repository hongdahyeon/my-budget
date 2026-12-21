import { useEffect, useState } from 'react';
import type { UserRole } from '../../types/auth/auth.types';

interface UserRow {
  id: number;
  user_id: string;
  name: string;
  role: UserRole;
  created_at: string;
}

/** 등록된 전체 사용자 목록을 조회하는 관리자(admin) 전용 화면 */
export function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // 마운트 시 사용자 목록 API(/api/users) 조회
  useEffect(() => {
    let active = true;
    fetch('/api/users', { credentials: 'include' })
      .then(async (res) => {
        const data = (await res.json()) as { users?: UserRow[]; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(data.error || '사용자 목록을 불러올 수 없습니다.');
          return;
        }
        setUsers(data.users ?? []);
      })
      .catch(() => {
        if (active) setError('서버와 통신할 수 없습니다.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
        <h3 className="text-base font-bold">사용자 관리</h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          등록된 사용자 계정 목록 (admin 전용)
        </p>
      </div>

      {loading ? (
        <p className="p-6 text-sm text-slate-500">불러오는 중...</p>
      ) : error ? (
        <p className="p-6 text-sm text-rose-600 dark:text-rose-400">{error}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3">ID</th>
                <th className="px-6 py-3">아이디</th>
                <th className="px-6 py-3">이름</th>
                <th className="px-6 py-3">권한</th>
                <th className="px-6 py-3">가입일</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((row) => (
                <tr key={row.id}>
                  <td className="px-6 py-3">{row.id}</td>
                  <td className="px-6 py-3 font-medium">{row.user_id}</td>
                  <td className="px-6 py-3">{row.name}</td>
                  <td className="px-6 py-3">{row.role}</td>
                  <td className="px-6 py-3 text-slate-500">{row.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}