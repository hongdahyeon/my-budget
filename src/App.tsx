import { useState } from 'react';

export default function App() {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [dark, setDark] = useState(false);

  return (
    <div className={dark ? 'dark' : ''}>
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between bg-blue-600 px-6 py-5 text-white">
            <div>
              <h1 className="text-lg font-bold">로그인</h1>
              <p className="text-xs text-blue-100">UI 확인용 (API 미연결)</p>
            </div>
            <button
              type="button"
              onClick={() => setDark((v) => !v)}
              className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium"
            >
              {dark ? '라이트' : '다크'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            className="space-y-4 p-6"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold">아이디</label>
              <input
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="아이디"
                className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">비밀번호</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호"
                className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              로그인
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}