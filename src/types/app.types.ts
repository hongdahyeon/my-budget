/** 앱 상단/사이드바 메뉴 식별 키 */
export type MenuKey = 'dashboard' | 'users' | 'mypage' | 'calendar';

/** 메뉴 키별 헤더 타이틀 매핑 상수 */
export const MENU_TITLES: Record<MenuKey, string> = {
  dashboard: '대시보드',
  users: '사용자 관리',
  mypage: '마이페이지',
  calendar: '캘린더',
};

/** 헤더 알림 드롭다운에 표시되는 금일 미완료 일정 항목 */
export interface NotificationItem {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
  checked?: number;
}

/** 헤더 알림 드롭다운에 표시되는 한도 도달/초과 알림 항목 */
export interface BudgetLimitAlert {
  period_type: 'weekly' | 'monthly' | 'yearly';
  limit_amount: number;
  alert_percent: number;
  spent_amount: number;
  usage_percent: number;
}

/** 한도 기간 코드별 한글 라벨 */
export const BUDGET_PERIOD_LABELS: Record<BudgetLimitAlert['period_type'], string> = {
  weekly: '주별',
  monthly: '월별',
  yearly: '연도별',
};

/** 서버/DB 연결 상태 헬스체크 폴링 주기 (ms) */
export const HEALTH_POLL_INTERVAL_MS = 60_000;
