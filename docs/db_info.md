# DB Info (`my-budget.db` / SQLite)

현재 프로젝트에서 사용 중인 SQLite 테이블 요약입니다.

## 1. `users`
- **설명**: 사용자 계정 정보 저장
- **주요 컬럼**: `id` (PK), `user_id` (UNIQUE), `password`, `name`, `email` (UNIQUE), `role` (`'admin' | 'user'`), `created_at`

## 2. `calendar_items`
- **설명**: 달력에 표시되는 가게부, 일정표, 다이어리 항목 통합 저장
- **주요 컬럼**: `id` (PK), `user_id`, `category` (`'budget' | 'schedule' | 'diary'`), `start_date`, `end_date`, `title`, `amount` (INTEGER), `memo`, `content` (다이어리 CKEditor 본문), `mood`, `created_at`, `updated_at`
- **인덱스**: `idx_calendar_user_range (user_id, start_date, end_date)`

## 3. `calendar_categories`
- **설명**: 가게부와 일정표에서 각각 분리해 사용하는 다중 선택용 카테고리(태그)
- **주요 컬럼**: `id` (PK), `user_id`, `type` (`'budget' | 'schedule'`), `name`, `created_at`
- **제약조건**: `UNIQUE (user_id, type, name)`

## 4. `calendar_item_categories`
- **설명**: `calendar_items`와 `calendar_categories` 간의 다대다(N:M) 매핑
- **주요 컬럼**: `item_id` (PK, FK → `calendar_items.id` ON DELETE CASCADE), `category_id` (PK, FK → `calendar_categories.id` ON DELETE CASCADE)

## 5. `my_diary`
- **설명**: 나의 다이어리(일기) 항목 저장
- **주요 컬럼**: `id` (PK), `user_id`, `diary_date`, `title`, `content`, `category`, `image_path` (`/upload-images/*`), `created_at`, `updated_at`
- **제약조건**: `UNIQUE (user_id, diary_date)`
