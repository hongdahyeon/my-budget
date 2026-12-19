# 나만의 작은 가게부 (my-budget)

## 1. 프로젝트 설명
Java나 별도 DB 서버 없이 **Node.js + Vite + React + TypeScript + Tailwind CSS v4**와 파일 기반 내장 SQLite DB(`data/my-budget.db`)로 동작하는 개인 가게부입니다. DB 파일만 복사해 옮기면 다른 환경에서도 내역을 그대로 이어 쓸 수 있습니다.

## 2. 프로젝트 환경
- **Runtime:** Node.js 24.x (내장 `node:sqlite` `DatabaseSync` 사용, Windows에서 `better-sqlite3` 네이티브 빌드 불필요)
- **Frontend:** Vite, React, TypeScript, Tailwind CSS v4
- **Backend:** Express + `tsx` + `cross-env`
- **Database:** `data/my-budget.db` (첫 실행 시 자동 생성)
- **접속 URL:**
  - 단일 포트(권장/운영): `http://my-budget:8083`
  - API 헬스체크: `http://my-budget:8083/api/health`
  - 개발 모드 프론트엔드: `http://localhost:5173` (또는 `http://my-budget:5173`)

## 3. npm install
```bash
npm install
npm install express cross-env
npm install -D tsx @types/express @types/node concurrently
```

## 4. 프로젝트 실행
개발 모드(API `8083` + Vite `5173`):
소스(src/)를 감시한다.
```bash
npm run dev
```

단일 빌드 및 실행 (`http://my-budget:8083`):
typescript 검사 및 번들링을 수행해 정적 파일(dist/)를 만든다.
그 다음 빌드된 dist/를 정적 서빙하고, 실제 사용 환경에 맞게 띄운다.
```bash
npm run build
npm run start
```

## 5. hosts 설정
OS의 `hosts` 파일에 아래 항목을 추가합니다(포트 번호는 적지 않음).

- **Windows:** `C:\Windows\System32\drivers\etc\hosts` (관리자 권한)
- **macOS / Linux:** `/etc/hosts` (`sudo` 필요)

```text
127.0.0.1    my-budget
```

---

## 6. DB 초기화
```bash
Remove-Item data\my-budget.db, data\my-budget.db-wal, data\my-budget.db-shm, data\my-budget.db-journal -ErrorAction SilentlyContinue
```