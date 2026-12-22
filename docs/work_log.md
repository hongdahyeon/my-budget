# TODO List & 작업 일지 (my-budget)

> [!IMPORTANT]
> **AI 에이전트 필수 지침**
> 1. 모든 작업을 완료하고 나면, 금일 날짜 하위로 오늘 진행한 업무들을 기록한다.
>    - **생성한 파일명**, **수정한 파일명**, 그리고 **어떤 작업을 했는지** 위주로 기록한다.

---

## 2026-12-22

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
