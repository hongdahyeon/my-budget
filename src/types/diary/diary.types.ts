/** 다이어리 항목 정보 */
export interface DiaryItem {
  id: number;
  diary_date: string;
  title: string;
  content: string;
  category: string;
  image_path: string;
}

/** 달력 요일 헤더 라벨 */
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 다이어리 기본 카테고리 목록 */
export const DIARY_CATEGORIES = ['일상', '감사', '여행', '감정', '메모'];
