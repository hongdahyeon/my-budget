/** 캘린더 보기 모드 (월간/주간) */
export type ViewMode = 'month' | 'week';

/** 캘린더 항목 구분 (가게부/일정표/다이어리) */
export type EventCategory = 'budget' | 'schedule' | 'diary';

/** 캘린더 목록 필터 모드 */
export type FilterMode = 'all' | 'budget' | 'schedule';

/** 캘린더 항목에 연결되는 카테고리 태그 */
export interface CategoryTag {
  id: number;
  type: EventCategory;
  name: string;
  usage_count?: number;
}

/** 캘린더에 표시되는 일정·가게부·다이어리 통합 항목 */
export interface CalendarEvent {
  id: number;
  category: EventCategory;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  title: string;
  amount: number;
  memo: string;
  content?: string;
  checked?: number;
  mood?: string;
  categories: CategoryTag[];
}

/** 달력 요일 헤더 라벨 */
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 다이어리 기분 선택 옵션 */
export const DIARY_MOODS = [
  { label: '행복', icon: '😊' },
  { label: '보통', icon: '😐' },
  { label: '피곤', icon: '😴' },
  { label: '슬픔', icon: '😢' },
  { label: '화남', icon: '😠' },
] as const;

/** 캘린더 항목 구분별 한글 라벨 */
export const CATEGORY_LABEL: Record<EventCategory, string> = {
  budget: '가게부',
  schedule: '일정표',
  diary: '다이어리',
};
