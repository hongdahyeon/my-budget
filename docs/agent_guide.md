> [!IMPORTANT]
> **AI 에이전트 작업 시작 가이드**
> 1. `docs/agent_guide.md`를 읽는다.
> 2. `docs/work_log.md` 파일을 읽고 지금까지 수행한 항목들을 확인한다.
> 3. `docs/db_info.md`를 읽고 지금까지의 테이블 정보를 확인한다.
> 4. `docs/todo_list.md`를 보고 오늘 해야 할 일을 진행하거나, 진행해야 할 일이 없다면 기다린다.
> 5. 모든 작업이 종료되고 나면, 금일 새롭게 생성된 테이블에 대해 `docs/db_info.md`에 작성하고, 수정된 게 있다면 수정도 진행한다.

# AGENTS.md — 나만의 작은 가게부 (my-budget) 작업 가이드

이 문서는 AI 에이전트(및 협업자)가 **나만의 작은 가게부(my-budget)** 프로젝트를 읽고 수정할 때 지키는 기준 문서입니다.  
새 기능이나 화면을 추가할 때 임의로 구조를 바꾸지 말고 아래 규칙을 따릅니다.

---

## 1. 프로젝트 구조

```text
my-budget/
├── AGENT_GUIDE.md                 # 에이전트/협업용 기준 문서 (이 파일)
├── README.md                      # 설치·실행·접속 안내
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
├── data/
│   └── my-budget.db               # SQLite 파일 (휴대용 기본 DB)
├── server/
│   ├── db.ts                      # node:sqlite (DatabaseSync) 연결 및 테이블 초기화
│   ├── auth.ts                    # 비밀번호 해싱, 토큰 서명/검증, 미들웨어, /api/auth/*
│   └── index.ts                   # Express 진입점, /api/health, /api/users, dist 서빙
└── src/
    ├── main.tsx
    ├── index.css                  # Tailwind v4 + .dark 클래스 기반 다크모드
    ├── App.tsx                    # 레이아웃 셸, 인증 분기, MENU_ITEMS 전환만 담당
    ├── types/
    │   └── auth/
    │       └── auth.types.ts      # UserRole, AuthMode, AuthUser 등 인증 타입
    └── components/
        ├── auth/
        │   └── LoginModal.tsx     # 로그인 / 회원가입 모달
        ├── dashboard/
        │   └── Dashboard.tsx      # 대시보드 화면
        └── users/
            └── UsersPage.tsx      # 사용자 관리 화면 (admin 전용)
```

---

## 2. 새 메뉴·화면 추가 규칙 (핵심 원칙)

새로운 메뉴나 화면이 추가될 때는 **역할을 분리**해 작업합니다.

1. **화면 컴포넌트 (`src/components/<domain>/<PageName>.tsx`)**
   - 실제 UI, 폼 상태, API 호출(`credentials: 'include'`)은 해당 컴포넌트 내부에 둡니다.
   - 컴포넌트에서 사용하는 `interface`, `type`, `const` 상수는 컴포넌트 내부에 두지 않고 `src/types/` 하위에 분리합니다.
   - `src/types/` 하위 경로와 depth는 컴포넌트 경로를 따릅니다. (예: `src/App.tsx` → `src/types/app.types.ts`, `src/components/<domain>/<PageName>.tsx` → `src/types/<domain>/<domain>.types.ts`)
2. **인증·권한 (`server/auth.ts`, `src/types/auth/auth.types.ts`)**
   - 로그인 여부가 필요하면 `requireAuth`, 관리자 전용이면 `requireRole('admin')` 미들웨어를 사용합니다.
   - 역할 체계는 `admin` / `user`를 유지합니다.
3. **`src/App.tsx`에는 메뉴 코드만 추가**
   - `App.tsx`에 화면 마크업이나 비즈니스 로직을 직접 넣지 않습니다.
   - `MenuKey` 유니온 타입과 `MENU_ITEMS` 배열에 항목을 추가하고, `<main>`의 조건부 렌더링에서 해당 컴포넌트만 연결합니다.

```ts
// src/App.tsx 예시
const MENU_ITEMS: MenuItem[] = [
  { key: 'dashboard', label: '대시보드', section: '메인' },
  { key: 'users', label: '사용자 관리', section: '관리', adminOnly: true },
  // 새 메뉴 추가 시 여기에 항목만 추가
];
```

---

## 3. 추가로 필요한 운영·품질 규칙

### 3.1 서버/API 규약
- **`server/index.ts`**: Express 앱 생성, 미들웨어 부착, `/api/health`, `/api/users`, `/api/calendar` 라우트 등록, `NODE_ENV=production` 시 `dist/` 정적 서빙을 담당합니다.
- **`server/auth.ts`**: `scryptSync` + `timingSafeEqual` 해싱, HMAC-SHA256 세션 토큰, `HttpOnly` 쿠키, `attachUser` / `requireAuth` / `requireRole`을 담당합니다.
- 비밀번호 해시(`password`)는 절대 API 응답에 포함하지 않습니다.

### 3.2 헬스체크 & 실시간 상태
- 사이드바 하단 연결 배지는 `/api/health`를 **60,000ms(1분) 주기**로 폴링합니다.
- 탭 복귀(`visibilitychange`/`focus`), 로그인 직후, 배지 클릭 시 즉시 재확인할 수 있도록 유지합니다.
- React 훅(`useEffect`, `useCallback`, `useRef`)은 반드시 컴포넌트 최상위에서만 호출합니다.

### 3.3 스타일 & 빌드 (Windows / PowerShell 기준)
- Tailwind v4는 `@import "tailwindcss";`와 `@custom-variant dark (&:where(.dark, .dark *));`를 기준으로 유지합니다.
- 단일 포트(`http://my-budget:8083`) 확인 시 `npm run build` 후 서버를 재시작하고, 브라우저에서는 강력 새로고침(`Ctrl + Shift + R`)을 안내합니다.
- PowerShell 환경변수 지정은 `$env:NODE_ENV="production"` 또는 `cross-env`를 사용합니다.

### 3.4 DB 스키마 & 초기화 원칙
- `users`: `id`, `user_id` (UNIQUE), `password`, `name`, `role` (`'admin' | 'user'`), `created_at`
- DB 초기화 전에는 서버를 종료하고, WAL/SHM/Journal 파일까지 함께 정리합니다.


### 3.5 주석 작성
- 모든 파일을 만들고 나면, 각 파일에 대해서 주석을 통해 기능을 설명합니다.