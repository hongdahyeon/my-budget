# DB Info (`my-budget.db` / SQLite)

현재 프로젝트에서 사용 중인 SQLite 테이블 요약입니다.

## 1. `users`
- **설명**: 사용자 계정 정보 저장
- **주요 컬럼**: `id` (PK), `user_id` (UNIQUE), `password`, `name`, `email` (UNIQUE), `role` (`'admin' | 'user'`), `created_at`

## 2. `calendar_items`
- **설명**: 달력에 표시되는 가게부, 일정표, 다이어리 항목 통합 저장
- **주요 컬럼**: `id` (PK), `user_id`, `category` (`'budget' | 'schedule' | 'diary'`), `start_date`, `end_date`, `title`, `amount` (INTEGER), `memo`, `content` (다이어리 CKEditor 본문), `mood`, `checked` (일정표 달성여부, `0 | 1`), `created_at`, `updated_at`
- **인덱스**: `idx_calendar_user_range (user_id, start_date, end_date)`

## 3. `calendar_categories`
- **설명**: 가게부와 일정표에서 각각 분리해 사용하는 다중 선택용 카테고리(태그)
- **주요 컬럼**: `id` (PK), `user_id`, `type` (`'budget' | 'schedule'`), `name`, `created_at`
- **제약조건**: `UNIQUE (user_id, type, name)`

## 4. `calendar_item_categories`
- **설명**: `calendar_items`와 `calendar_categories` 간의 다대다(N:M) 매핑
- **주요 컬럼**: `item_id` (PK, FK → `calendar_items.id` ON DELETE CASCADE), `category_id` (PK, FK → `calendar_categories.id` ON DELETE CASCADE)

## 5. `recurring_items`
- **설명**: 월별 반복 지출/일정 정보 저장 (매월 1일 `calendar_items`로 자동 등록)
- **주요 컬럼**: `id` (PK), `user_id`, `category` (`'budget' | 'schedule'`), `start_date`, `end_date`, `title`, `amount` (INTEGER), `memo`, `categories` (JSON 문자열), `is_active` (`0 | 1`), `last_generated_month` (`YYYY-MM`), `created_at`, `updated_at`
- **인덱스**: `idx_recurring_user (user_id, is_active)`

## 6. `user_budget_limits`
- **설명**: 사용자별 주별/월별/연도별 지출 한도 및 알림 기준(%) 설정 저장
- **주요 컬럼**: `id` (PK), `user_id`, `period_type` (`'weekly' | 'monthly' | 'yearly'`), `limit_amount` (INTEGER), `alert_percent` (INTEGER, 기본 80), `created_at`, `updated_at`
- **제약조건**: `UNIQUE (user_id, period_type)`

