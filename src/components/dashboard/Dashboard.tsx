import { useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '../../types/auth/auth.types';

interface DashboardProps {
  user: AuthUser;
}

interface CalendarCategory {
  id: number;
  name: string;
}

interface CalendarItem {
  id: number;
  category: 'budget' | 'schedule';
  start_date: string;
  end_date: string;
  title: string;
  amount: number;
  memo: string;
  checked?: number;
  categories?: CalendarCategory[];
}

function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const PIE_COLORS = [
  '#3b82f6',
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
];

/** 월별·카테고리별 지출 그래프 및 금일/주간 Todo 일정표를 표시하는 대시보드 화면 */
export function Dashboard({ user: _user }: DashboardProps) {
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryChartType, setCategoryChartType] = useState<'bar' | 'pie'>('bar');

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const todayKey = useMemo(() => formatDateKey(now), [now]);

  // 올해 전체 달력 항목(가게부·일정표) 조회
  useEffect(() => {
    let active = true;
    setLoading(true);
    const start = `${currentYear}-01-01`;
    const end = `${currentYear + 1}-01-10`;
    fetch(`/api/calendar/items?start=${start}&end=${end}`, {
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { items?: CalendarItem[] };
        if (active) setItems(data.items ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentYear]);

  // 월별 지출 합계 (1~12월)
  const monthlyTotals = useMemo(() => {
    const totals = Array.from({ length: 12 }, () => 0);
    for (const item of items) {
      if (item.category !== 'budget') continue;
      if (!item.start_date.startsWith(String(currentYear))) continue;
      const monthIdx = Number(item.start_date.slice(5, 7)) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        totals[monthIdx] += item.amount || 0;
      }
    }
    return totals;
  }, [items, currentYear]);

  const maxMonthly = useMemo(
    () => Math.max(1, ...monthlyTotals),
    [monthlyTotals]
  );

  // 카테고리별 지출 합계
  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (item.category !== 'budget') continue;
      const cats =
        item.categories && item.categories.length > 0
          ? item.categories.map((c) => c.name)
          : ['미분류'];
      for (const name of cats) {
        map.set(name, (map.get(name) ?? 0) + (item.amount || 0));
      }
    }
    return Array.from(map.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [items]);

  const maxCategory = useMemo(
    () => Math.max(1, ...categoryTotals.map((c) => c.amount)),
    [categoryTotals]
  );

  // 금일 일정 목록
  const todaySchedules = useMemo(
    () =>
      items.filter(
        (item) =>
          item.category === 'schedule' &&
          item.start_date <= todayKey &&
          item.end_date >= todayKey
      ),
    [items, todayKey]
  );

  // 향후 6일(금일 제외 일주일 간) 날짜별 일정 건수
  const weekCounts = useMemo(() => {
    const result: Array<{ date: string; label: string; count: number }> = [];
    const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
    for (let i = 1; i <= 6; i += 1) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      const key = formatDateKey(d);
      const count = items.filter(
        (item) =>
          item.category === 'schedule' &&
          item.start_date <= key &&
          item.end_date >= key
      ).length;
      result.push({
        date: key,
        label: `${d.getMonth() + 1}/${d.getDate()} (${weekdays[d.getDay()]})`,
        count,
      });
    }
    return result;
  }, [items, now]);

  const thisMonthTotal = monthlyTotals[now.getMonth()] ?? 0;
  const yearTotal = monthlyTotals.reduce((a, b) => a + b, 0);

  return (
    <section className="space-y-5">
      {/* 상단 요약 카드 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            이번 달 지출 ({now.getMonth() + 1}월)
          </p>
          <p className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {thisMonthTotal.toLocaleString('ko-KR')}원
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {currentYear}년 누적 지출
          </p>
          <p className="mt-2 text-2xl font-bold">
            {yearTotal.toLocaleString('ko-KR')}원
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            오늘의 일정
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {todaySchedules.length}건
            </p>
            {todaySchedules.length > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  todaySchedules.every((s) => Boolean(s.checked))
                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300'
                }`}
              >
                {todaySchedules.every((s) => Boolean(s.checked))
                  ? '모두 완료'
                  : `${todaySchedules.filter((s) => Boolean(s.checked)).length}/${todaySchedules.length} 완료`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 가게부 그래프 영역: 월별 지출 + 카테고리별 지출 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold">{currentYear}년 월별 지출</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                가게부 항목 기준 월별 지출 추이
              </p>
            </div>
          </div>

          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">불러오는 중...</p>
          ) : (
            <div className="flex h-52 items-end gap-2 pt-4">
              {monthlyTotals.map((amount, idx) => {
                const heightPct = Math.round((amount / maxMonthly) * 100);
                const isCurrent = idx === now.getMonth();
                return (
                  <div
                    key={idx}
                    className="flex flex-1 flex-col items-center gap-1.5"
                    title={`${idx + 1}월: ${amount.toLocaleString('ko-KR')}원`}
                  >
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {amount > 0 ? `${Math.round(amount / 10000)}만` : ''}
                    </span>
                    <div className="flex h-36 w-full items-end rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      <div
                        className={`w-full rounded-md transition-all ${
                          isCurrent
                            ? 'bg-blue-600 dark:bg-blue-500'
                            : 'bg-blue-400/80 dark:bg-blue-700'
                        }`}
                        style={{ height: `${amount > 0 ? Math.max(8, heightPct) : 0}%` }}
                      />
                    </div>
                    <span
                      className={`text-[11px] ${
                        isCurrent
                          ? 'font-bold text-blue-600 dark:text-blue-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {idx + 1}월
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">카테고리별 지출</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentYear}년 누적 카테고리 분포
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCategoryChartType('bar')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  categoryChartType === 'bar'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                막대
              </button>
              <button
                type="button"
                onClick={() => setCategoryChartType('pie')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  categoryChartType === 'pie'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                원형
              </button>
            </div>
          </div>

          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">불러오는 중...</p>
          ) : categoryTotals.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400 dark:text-slate-500">
              등록된 지출 내역이 없습니다.
            </p>
          ) : categoryChartType === 'bar' ? (
            <div className="space-y-3">
              {categoryTotals.slice(0, 6).map((cat) => {
                const widthPct = Math.round((cat.amount / maxCategory) * 100);
                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{cat.name}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {cat.amount.toLocaleString('ko-KR')}원
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400"
                        style={{ width: `${Math.max(6, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            (() => {
              const topCats = categoryTotals.slice(0, 6);
              const totalSum = Math.max(
                1,
                topCats.reduce((acc, c) => acc + c.amount, 0)
              );
              let currentPct = 0;
              const stops = topCats.map((cat, idx) => {
                const pct = (cat.amount / totalSum) * 100;
                const start = currentPct;
                currentPct += pct;
                const color = PIE_COLORS[idx % PIE_COLORS.length];
                return `${color} ${start.toFixed(2)}% ${currentPct.toFixed(2)}%`;
              });
              return (
                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  <div
                    className="h-36 w-36 shrink-0 rounded-full"
                    style={{ background: `conic-gradient(${stops.join(', ')})` }}
                  />
                  <ul className="w-full space-y-1.5 text-xs">
                    {topCats.map((cat, idx) => {
                      const pct = Math.round((cat.amount / totalSum) * 100);
                      return (
                        <li
                          key={cat.name}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                              }}
                            />
                            <span className="truncate font-medium">{cat.name}</span>
                          </span>
                          <span className="shrink-0 text-slate-500 dark:text-slate-400">
                            {pct}%
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })()
          )}
        </div>
      </div>

      {/* Todo 일정표 영역: 금일 일정 + 일주일 간 일정(건수만 표시) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold">금일 일정 (Todo)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{todayKey}</p>
            </div>
            <div className="flex items-center gap-2">
              {todaySchedules.length > 0 && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    todaySchedules.every((s) => Boolean(s.checked))
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300'
                  }`}
                >
                  {todaySchedules.every((s) => Boolean(s.checked))
                    ? '모두 완료'
                    : `${todaySchedules.filter((s) => Boolean(s.checked)).length}/${todaySchedules.length} 완료`}
                </span>
              )}
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                {todaySchedules.length}건
              </span>
            </div>
          </div>

          {todaySchedules.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              오늘 예정된 일정이 없습니다.
            </p>
          ) : (
            <ul className="space-y-2">
              {todaySchedules.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                      item.checked ? 'bg-slate-400' : 'bg-emerald-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-semibold ${
                        item.checked ? 'text-slate-400 line-through dark:text-slate-500' : ''
                      }`}
                    >
                      {item.title}
                    </p>
                    {item.memo && (
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.memo}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold">주간 일정 요약</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                금일 제외 향후 6일간 일정 건수
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {weekCounts.map((day) => (
              <div
                key={day.date}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {day.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    day.count > 0
                      ? 'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400'
                      : 'bg-slate-200/70 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
                  }`}
                >
                  {day.count}건
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
