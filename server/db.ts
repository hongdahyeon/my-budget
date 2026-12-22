import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DB_PATH || path.join(dataDir, 'my-budget.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  -- 사용자 계정 정보를 저장하는 테이블
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  -- 달력에 표시되는 가게부, 일정표, 다이어리 항목을 통합 저장하는 테이블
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
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_calendar_user_range
    ON calendar_items (user_id, start_date, end_date);

  -- 가게부와 일정표에서 각각 분리해 사용하는 다중 선택용 카테고리(태그) 테이블
  CREATE TABLE IF NOT EXISTS calendar_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('budget', 'schedule')),
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (user_id, type, name)
  );

  -- calendar_items와 calendar_categories 간의 다대다(N:M) 매핑 테이블
  CREATE TABLE IF NOT EXISTS calendar_item_categories (
    item_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    PRIMARY KEY (item_id, category_id),
    FOREIGN KEY (item_id) REFERENCES calendar_items (id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES calendar_categories (id) ON DELETE CASCADE
  );

  -- 나의 다이어리(일기) 항목을 저장하는 테이블
  CREATE TABLE IF NOT EXISTS my_diary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    diary_date TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    image_path TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (user_id, diary_date)
  );
`);

// 기존 users 테이블에 email 컬럼이 없으면 추가하고 {user_id}@my-budget.com 으로 마이그레이션
const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userColumns.some((col) => col.name === 'email')) {
  db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';");
}
db.exec(
  "UPDATE users SET email = user_id || '@my-budget.com' WHERE email = '' OR email IS NULL;"
);
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email);');

// 기존 calendar_items 테이블에 'diary' CHECK 제약조건 또는 mood 컬럼이 없으면 마이그레이션
const calTableSql = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'calendar_items'")
  .get() as { sql?: string } | undefined;
if (calTableSql?.sql && !calTableSql.sql.includes("'diary'")) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(`
    CREATE TABLE calendar_items_new (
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
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    INSERT INTO calendar_items_new (id, user_id, category, start_date, end_date, title, amount, memo, content, created_at, updated_at)
    SELECT id, user_id, category, start_date, end_date, title, amount, memo, '', created_at, updated_at FROM calendar_items;
    DROP TABLE calendar_items;
    ALTER TABLE calendar_items_new RENAME TO calendar_items;
    CREATE INDEX IF NOT EXISTS idx_calendar_user_range ON calendar_items (user_id, start_date, end_date);
  `);
  db.exec('PRAGMA foreign_keys = ON;');
}

// 다이어리 본문과 메모를 별도 저장하기 위해 기존 테이블에 content 컬럼을 추가
const calendarColumns = db.prepare('PRAGMA table_info(calendar_items)').all() as Array<{ name: string }>;
if (!calendarColumns.some((col) => col.name === 'content')) {
  db.exec("ALTER TABLE calendar_items ADD COLUMN content TEXT NOT NULL DEFAULT '';");
}