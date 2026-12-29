import type { AuthUser } from '../auth/auth.types';

/** 대시보드 컴포넌트 props */
export interface DashboardProps {
  user: AuthUser;
}

/** 대시보드 항목에 연결된 카테고리 태그 */
export interface CalendarCategory {
  id: number;
  name: string;
}

/** 대시보드 그래프 및 일정 요약에 사용되는 캘린더 항목 */
export interface CalendarItem {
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

/** 카테고리별 지출 원형 차트 색상 팔레트 */
export const PIE_COLORS = [
  '#3b82f6',
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
];
