import type { AuthUser } from '../auth/auth.types';

/** 마이페이지 컴포넌트 props */
export interface MyPageProps {
  user: AuthUser;
  onUserUpdated?: (user: AuthUser) => void;
}

/** 마이페이지 금일 지출/할일 목록 항목 */
export interface TodayCalendarItem {
  id: number;
  category: 'budget' | 'schedule';
  start_date: string;
  end_date: string;
  title: string;
  amount: number;
  memo: string;
  checked?: number;
}

/** 월별 반복 지출/일정 설정 항목 */
export interface RecurringItem {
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

/** 지출 한도 기간 코드 (주별/월별/연도별) */
export type BudgetPeriodType = 'weekly' | 'monthly' | 'yearly';

/** 사용자별 기간 한도 및 현재 사용률 정보 */
export interface BudgetLimitItem {
  period_type: BudgetPeriodType;
  limit_amount: number;
  alert_percent: number;
  spent_amount: number;
  usage_percent: number;
  is_alert: boolean;
  period_start: string;
  period_end: string;
}

/** 한도 기간 코드별 한글 라벨 */
export const PERIOD_LABELS: Record<BudgetPeriodType, string> = {
  weekly: '주별',
  monthly: '월별',
  yearly: '연도별',
};

/** 한도 설정 카드 표시 순서 */
export const PERIOD_ORDER: BudgetPeriodType[] = ['weekly', 'monthly', 'yearly'];
