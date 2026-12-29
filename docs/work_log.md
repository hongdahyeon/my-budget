# TODO List & 작업 일지 (my-budget)

> [!IMPORTANT]
> **AI 에이전트 필수 지침**
> 1. 모든 작업을 완료하고 나면, 금일 날짜 하위로 오늘 진행한 업무들을 기록한다.
>    - **생성한 파일명**, **수정한 파일명**, 그리고 **어떤 작업을 했는지** 위주로 기록한다.

---

## 2026-12-29

- **수정한 파일**: `server/db.ts`, `server/index.ts`
  - 사용자별 주별/월별/연도별 한도 및 알림 기준(%) 저장을 위한 `user_budget_limits` 테이블 추가
  - `/api/budget-limits` (`GET`, `PUT`, `DELETE`) API 추가 및 기간별 지출 합산·기준 도달 알림(`alerts`) 계산 로직 구현
- **수정한 파일**: `src/components/mypage/MyPage.tsx`
  - 마이페이지에 `나의 한도 설정` 카드 추가(주별/월별/연도별 한도 금액, 알림 퍼센트 설정, 사용률 진행 바, 저장/해제 기능)
- **수정한 파일**: `src/App.tsx`
  - 상단 헤더 알림 드롭다운에 `한도 알림` 섹션을 추가하고 기존 `금일 미완료 일정` 섹션과 시각적으로 구분하여 표시
  - 상단 헤더 알림 벨 아이콘에 금일 미완료(`unchecked`) 일정 건수 배지 표시 추가
  - 알림 드롭다운 메뉴에서 금일 진행되어야 하는 미완료 일정(`GET /api/calendar/items?start=오늘&end=오늘&category=schedule` 중 `!checked`)을 조회하여 나열하도록 구현
  - 알림 목록 내 체크박스 클릭 시 `PATCH /api/calendar/items/:id/checked`로 완료 처리하고 알림 드롭다운 목록에서 즉시 제거되도록 구현
- **수정한 파일**: `docs/todo_list.md`, `docs/work_log.md`
  - 완료된 24번 항목 체크 및 작업 일지 기록

## 2026-12-28

- **수정한 파일**: `server/index.ts`, `src/components/calendar/CalendarPage.tsx`
  - `GET /api/calendar/categories` 응답에 `calendar_item_categories` 연결 건수(`usage_count`)를 포함하도록 수정
  - `DELETE /api/calendar/categories/:id`에서 이미 항목에 연결된 카테고리는 삭제할 수 없도록 `409` 검증 추가
  - 캘린더 등록/수정 모달의 카테고리 선택 UI를 Select2 유사 검색·다중 선택 드롭다운으로 개편하고, 현재 유형(`budget` / `schedule`)에 속한 카테고리만 검색·조회되도록 구현
  - 드롭다운 내 각 카테고리별 삭제 버튼 추가(이미 연결된 카테고리는 삭제 버튼 비활성화)
- **수정한 파일**: `docs/todo_list.md`, `docs/work_log.md`
  - 완료된 23번 항목 체크 및 작업 일지 기록

## 2026-12-27

- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`
  - 캘린더 날짜 셀의 최소 높이(`min-h-24` → `min-h-28`, `min-h-48` → `min-h-52`)를 조정하여 일정 바 오버레이와 하단 `..n건` 축약 텍스트가 겹치는 CSS 문제 해결

## 2026-12-26

- **수정한 파일**: `server/db.ts`, `server/index.ts`
  - 월별 반복 지출/일정 자동 등록을 위한 `recurring_items` 테이블 추가 및 매월 1일 자동 등록(`processMonthlyRecurringItems`) 로직 구현
  - `/api/recurring-items` (`GET`, `POST`, `PUT`, `DELETE`) CRUD API 추가
  - `calendar_items` 테이블에 `checked` 컬럼 추가 및 `PATCH /api/calendar/items/:id/checked` API 추가
  - 프로덕션 정적 파일 catch-all 미들웨어(`distIndex`)를 모든 API 라우트 아래로 이동하여 API 정상 응답 보장
- **수정한 파일**: `src/components/mypage/MyPage.tsx`
  - 월별 반복 지출/일정 조회·등록·수정·삭제 UI 및 팝업(매월 1~31일 선택, 금액 천 단위 콤마 자동 포맷팅) 추가
  - 오늘 나의 할일 목록에 `checked` 체크박스 토글 및 금일 일정 완료 현황 배지 추가
- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`, `src/components/dashboard/Dashboard.tsx`
  - 캘린더 우측 패널 일정표 항목에 `checked` 체크박스 토글 및 완료 취소선 표시 추가
  - 대시보드 오늘의 일정 KPI 카드 및 금일 일정(Todo) 영역에 금일 일정 완료 현황 배지 및 완료 표시 추가
- **수정한 파일**: `docs/todo_list.md`, `docs/work_log.md`
  - 완료된 20~21번 항목 체크 및 작업 일지 기록

- **수정한 파일**: `server/index.ts`, `src/App.tsx`
  - 관리자 전용 `POST /api/admin/backup` API 추가 (`data/my-budget.db`를 `data/backup/my-budget-YYYYMMDD.md`로 백업)
  - 헤더 관리자 설정 드롭다운 메뉴에 `DB 백업` 버튼 및 백업 결과 안내 추가
- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`
  - 다이어리 입력 완료된 날짜 셀에 다이어리 아이콘 표시
  - 날짜별 가게부(`budget`) 총 누적 사용 금액을 달력 날짜 셀에 합산 표시
  - 달력 날짜 셀 항목이 많을 경우 월별 최대 2건(주별 최대 5건)만 표시하고 나머지는 `..n건`으로 축약 표시
  - 우측 선택 날짜 패널의 최대 높이를 고정하고 내부 목록에 스크롤(`overflow-y-auto`) 적용
- **수정한 파일**: `docs/todo_list.md`, `docs/work_log.md`
  - 완료된 15~19번 항목 체크 및 작업 일지 기록

## 2026-12-22

- **삭제한 파일**: `src/components/entries/EntriesPage.tsx`
  - 기존 입출금 관리 화면 미사용 확인 후 삭제
- **수정한 파일**: `server/db.ts`
  - DB 초기화 파일을 최종 스키마로 재작성하고 기존 컬럼 추가·테이블 재생성 마이그레이션 제거
  - 미사용 `entries`, `my_diary` 테이블 제거 및 기존 DB 데이터 초기화
- **수정한 파일**: `server/index.ts`
  - 사용처가 없는 `/api/entries` 조회·등록·삭제 라우트 제거
- **수정한 파일**: `docs/db_info.md`
  - 최종 테이블 목록에 `entries` 추가 및 미사용 `my_diary` 항목 제거
- **수정한 파일**: `src/App.tsx`, `src/components/calendar/CalendarPage.tsx`
  - 헤더의 다이어리 메뉴 및 화면 라우팅 제거
  - 캘린더 필터와 우측 항목 목록에서 다이어리 항목을 제외
  - 다이어리 조회는 우측 패널의 다이어리 아이콘 버튼을 눌렀을 때만 가능하도록 유지
- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`, `server/db.ts`, `server/index.ts`
  - 캘린더 우측 패널의 (+) 버튼 옆에 다이어리 아이콘 버튼 복구
  - 다이어리 입력을 일반 항목 등록 모달과 분리하고 하루 한 건만 조회·등록·수정하도록 구성
  - 다이어리 조회 모달에 조회 후 수정 전환 추가
  - 다이어리 본문은 CKEditor의 본문 필드로, 메모는 별도 필드로 분리 저장하도록 `calendar_items.content` 컬럼 및 API 연동 추가
- **수정한 파일**: `src/App.tsx`
  - 사라졌던 헤더의 나의 다이어리 아이콘 메뉴를 복구하고 `diary` 화면 라우팅 및 헤더 타이틀 매핑 연결
- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`, `src/components/diary/DiaryPage.tsx`
  - 캘린더 항목 등록·수정 패널에서 다이어리 구분을 완전히 분리하고 다이어리 항목이 일반 가게부/일정표 목록에 노출되지 않도록 수정
  - 다이어리 저장 후 조회 모드로 전환되는 흐름을 명확화하고 조회·수정·삭제 버튼 및 기존 값 초기화 수정 기능 추가
  - 다이어리 입력 구분을 추가/수정 완료로 변경하여 메모 영역과 내용 영역이 혼용되지 않도록 보완
- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`, `src/components/diary/DiaryPage.tsx`, `server/index.ts`
  - 다이어리 기분 선택을 행복/보통/피곤/슬픔/화남 아이콘으로 변경하고 캘린더 목록에도 기분 아이콘 표시
  - 캘린더·나의 다이어리 두 화면의 기본 에디터를 CKEditor 5로 교체
  - 다이어리 기분을 등록·수정 API 및 응답에 연동하고 기존 항목 수정 시 기분 초기값 복원
- **수정한 파일**: `docs/todo_list.md`, `docs/work_log.md`
  - 완료된 14번 항목 체크 및 작업 일지 갱신
- **수정한 파일**: `server/db.ts`, `server/auth.ts`, `src/types/auth/auth.types.ts`
  - `users` 테이블에 `email` 컬럼 및 `idx_users_email` 유니크 인덱스 추가, 기존 사용자 `{user_id}@my-budget.com` 마이그레이션 적용
  - `GET /api/auth/check-email` 이메일 중복확인 API 추가 및 회원가입(`/register`), 로그인(`/login`), 내 정보 수정(`PATCH /me`)에 이메일 처리·검증 연동
- **수정한 파일**: `src/components/auth/LoginModal.tsx`, `src/components/mypage/MyPage.tsx`
  - 회원가입 모달 및 마이페이지(계정 정보 조회·수정 모달)에 이메일 입력/조회 및 중복확인 기능 추가
- **수정한 파일**: `src/App.tsx`
  - 헤더 우측에 알림 아이콘 버튼 및 알림 목록 팝오버 추가
  - 사이드바에서 입출금 관리(`entries`) 메뉴 제거 및 대시보드·사용자 관리 메뉴 아이콘 추가
  - 좌측 상단 마이페이지 이동 영역의 `{user.user_id} · {user.role}` 표시를 `{user.email}`로 변경
- **수정한 파일**: `docs/todo_list.md`, `docs/db_info.md`, `docs/work_log.md`
  - 완료된 1~5번 항목 체크 및 DB/작업 일지 문서 갱신
- **수정한 파일**: `server/db.ts`, `server/index.ts`
  - `my_diary` 테이블 추가 및 `/api/diary` CRUD API, `upload-images/` 정적 서빙·이미지 업로드 구현
- **수정한 파일**: `src/components/dashboard/Dashboard.tsx`
  - 월별·카테고리별 지출 그래프 및 금일 일정 / 주간 일정 건수 Todo 요약 구현
- **생성한 파일**: `src/components/diary/DiaryPage.tsx`
  - 달력 기반 나의 다이어리 화면 및 우측 View/Editor 패널(제목, 에디터, 카테고리, 사진 업로드, 수정·삭제) 구현
- **수정한 파일**: `src/App.tsx`
  - 좌측 사이드바 제거 및 상단 헤더 아이콘 메뉴(대시보드, 달력, 나의 다이어리, 알림, 다크모드, 관리자 설정 드롭다운, 내 프로필, 로그아웃) 전환, `B My Budget` 클릭 시 메인 이동 구현
- **수정한 파일**: `docs/todo_list.md`, `docs/db_info.md`, `docs/work_log.md`
  - 6~9번 항목 완료 체크 및 `my_diary` 테이블·작업 일지 기록
- **수정한 파일**: `server/auth.ts`, `server/index.ts`, `src/components/mypage/MyPage.tsx`, `src/App.tsx`
  - `PATCH /api/auth/password` 비밀번호 변경 API 및 마이페이지 비밀번호 수정 모달 추가
  - 헤더 `Connected` 배지 제거 및 관리자 설정 드롭다운 내 시스템·DB 상태 체크(`Connected`/`Disconnected`) 추가
- **수정한 파일**: `server/db.ts`, `server/index.ts`, `src/components/calendar/CalendarPage.tsx`, `docs/todo_list.md`, `docs/db_info.md`
  - `calendar_items` 테이블에 `'diary'` 구분 및 `mood` 컬럼 추가, 하루 1건 제한 검증 적용
  - 캘린더 단일 날짜 선택 시 `다이어리` 입력 버튼 및 제목·기분·에디터 모달 추가
- **수정한 파일**: `server/auth.ts`, `src/components/auth/LoginModal.tsx`, `src/components/calendar/CalendarPage.tsx`, `docs/todo_list.md`
  - `POST /api/auth/reset-password` 비밀번호 초기화 API 및 로그인 모달 내 비밀번호 초기화 기능 추가
  - 다이어리 등록/수정 시 종료일을 시작일과 동일하게 하루로 고정하도록 보완

## 2026-12-21

- **수정한 파일**: `src/App.tsx`
  - 사이드바 메뉴(`MENU_ITEMS`)에서 마이페이지 항목 제거 및 사용자 프로필 영역 클릭 시 마이페이지 이동 유지(`currentMenu`, `currentTitle` 분기 보완)
  - 상단 헤더 우측에 달력 아이콘 버튼 추가 및 `calendar` 메뉴/화면 연결
  - 상단 헤더 우측 역할 배지 제거 및 다크모드 전환 버튼을 해/달 아이콘 버튼으로 변경
  - 헤더 타이틀 매핑 상수(`MENU_TITLES`) 분리 및 사이드바 로그아웃(`나가기`) 버튼을 아이콘 버튼으로 변경
  - 루트 컴포넌트 및 주요 로직 한국어 주석 추가
- **생성한 파일**: `src/components/calendar/CalendarPage.tsx`
  - 월별/주별 보기 전환 및 이전·오늘·다음 이동이 가능한 달력 화면 구성
  - 마우스 드래그를 통한 다중 날짜 범위 선택 기능 구현
  - 우측 상세 패널(선택된 날짜 목록 표시) 및 `(+)` 버튼 클릭 시 등록 모달 오픈 기능 구현
- **수정한 파일**: `src/components/auth/LoginModal.tsx`, `src/components/dashboard/Dashboard.tsx`, `src/components/entries/EntriesPage.tsx`, `src/components/mypage/MyPage.tsx`, `src/components/users/UsersPage.tsx`
  - 각 컴포넌트 및 주요 함수·상태에 한국어 주석 추가
- **수정한 파일**: `src/components/calendar/CalendarPage.tsx`
  - 전체/가게부/일정표 필터 토글 및 모달 내 구분(가게부/일정표) 선택 기능 추가
  - 드래그로 여러 날짜 선택 후 등록 시 날짜별 중복 생성 대신 시작일~종료일 범위 1건으로 통합 표시되도록 개선
  - 우측 패널 각 항목에 수정(연필)·삭제(휴지통) 아이콘 버튼 추가
  - 등록/수정 모달 제목을 `항목 등록` / `항목 수정`으로 변경하고, 모달 내 시작일·종료일 직접 수정 및 X 닫기 아이콘 버튼 적용
  - `/api/calendar/items`, `/api/calendar/categories` CRUD API 연동, 금액 천단위 콤마 자동 입력, 가게부/일정표별 다중 선택 카테고리(Select2 스타일) 구현
- **수정한 파일**: `server/db.ts`, `server/index.ts`
  - `calendar_items`, `calendar_categories`, `calendar_item_categories` 테이블 및 테이블 설명 주석 추가
  - 달력 항목 및 카테고리(가게부/일정표 분리) CRUD API 구현
- **수정한 파일**: `server/auth.ts`, `src/components/mypage/MyPage.tsx`, `src/App.tsx`
  - `PATCH /api/auth/me` 이름 수정 API 및 세션 쿠키 갱신 추가
  - 마이페이지를 좌측(사용자 정보 + 이름 수정 모달) / 우측(오늘의 지출 내역 + 오늘의 할일) 패널 구조로 개편
- **생성한 파일**: `docs/todo_list.md`
  - 에이전트 필수 지침서 및 일별 작업 일지 문서 생성
