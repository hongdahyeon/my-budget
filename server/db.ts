import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DB_PATH || path.join(dataDir, 'my-budget.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  -- 사용자 계정 정보
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  -- 가게부, 일정표, 다이어리 항목 통합
  CREATE TABLE IF NOT EXISTS calendar_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('budget', 'schedule', 'diary')),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    memo TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    mood TEXT NOT NULL DEFAULT '',
    checked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_calendar_user_range
    ON calendar_items (user_id, start_date, end_date);

  -- 가게부와 일정표 카테고리
  CREATE TABLE IF NOT EXISTS calendar_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('budget', 'schedule')),
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (user_id, type, name)
  );

  -- 달력 항목과 카테고리 다대다 매핑
  CREATE TABLE IF NOT EXISTS calendar_item_categories (
    item_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    PRIMARY KEY (item_id, category_id),
    FOREIGN KEY (item_id) REFERENCES calendar_items (id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES calendar_categories (id) ON DELETE CASCADE
  );

  -- 월별 반복 지출/일정 자동 등록 테이블
  CREATE TABLE IF NOT EXISTS recurring_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('budget', 'schedule')),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    memo TEXT NOT NULL DEFAULT '',
    categories TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1,
    last_generated_month TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_recurring_user
    ON recurring_items (user_id, is_active);

  -- 사용자별 주별/월별/연도별 지출 한도 및 알림 기준(%) 설정 테이블
  CREATE TABLE IF NOT EXISTS user_budget_limits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,                                            -- 사용자 ID (users.user_id)
    period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'monthly', 'yearly')), -- 기간 코드 (주별/월별/연도별)
    limit_amount INTEGER NOT NULL DEFAULT 0,                          -- 설정된 한도 금액 (원)
    alert_percent INTEGER NOT NULL DEFAULT 80,                        -- 알림 기준 퍼센트 (예: 80 -> 80% 도달 시 알림)
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),  -- 생성 일시
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),  -- 수정 일시
    UNIQUE (user_id, period_type)
  );
`);

// 기존 calendar_items 테이블에 checked 컬럼이 없는 경우 추가
const calendarCols = db
  .prepare("PRAGMA table_info('calendar_items')")
  .all() as Array<{ name: string }>;
if (!calendarCols.some((c) => c.name === 'checked')) {
  db.exec('ALTER TABLE calendar_items ADD COLUMN checked INTEGER NOT NULL DEFAULT 0;');
}

// 기존 DB에서 사용하지 않는 테이블 제거
db.exec('DROP TABLE IF EXISTS my_diary;');
db.exec('DROP TABLE IF EXISTS entries;');