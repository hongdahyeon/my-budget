import express from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { db } from './db.js';
import {
  attachUser,
  authRouter,
  requireAuth,
  requireRole,
  type SessionUser,
} from './auth.js';

const app = express();
const PORT = Number(process.env.PORT || 8083);

app.use(express.json({ limit: '15mb' }));
app.use(attachUser);

const uploadDir = path.resolve(process.cwd(), 'upload-images');
fs.mkdirSync(uploadDir, { recursive: true });
app.use('/upload-images', express.static(uploadDir));

app.get('/api/health', (_req, res) => {
  let dbOk = false;
  try {
    db.prepare('SELECT 1').get();
    dbOk = true;
  } catch {
    dbOk = false;
  }
  res.json({ ok: true, service: 'my-budget', db: dbOk });
});

// 인증 라우트 연결 (/api/auth/register, login, me, logout)
app.use('/api/auth', authRouter);

// 관리자 전용: 등록된 사용자 목록 조회 (비밀번호 해시는 제외)
app.get('/api/users', requireRole('admin'), (_req, res) => {
  try {
    const users = db
      .prepare(
        'SELECT id, user_id, name, role, created_at FROM users ORDER BY id DESC'
      )
      .all();
    res.json({ users });
  } catch {
    res.status(500).json({ error: '사용자 목록 조회 중 오류가 발생했습니다.' });
  }
});

// 관리자 전용: data/my-budget.db 파일을 data/backup/my-budget-YYYYMMDD.md로 백업
app.post('/api/admin/backup', requireRole('admin'), (_req, res) => {
  try {
    const dbPath = path.resolve(process.cwd(), 'data', 'my-budget.db');
    if (!fs.existsSync(dbPath)) {
      res.status(404).json({ error: '원본 DB 파일을 찾을 수 없습니다.' });
      return;
    }

    const backupDir = path.resolve(process.cwd(), 'data', 'backup');
    fs.mkdirSync(backupDir, { recursive: true });

    const now = new Date();
    const yyyy = String(now.getFullYear());
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const filename = `my-budget-${yyyy}${mm}${dd}.md`;
    const destPath = path.join(backupDir, filename);

    // WAL 내용을 메인 DB 파일에 반영한 뒤 복사
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      // WAL 모드가 아니어도 무시하고 복사 진행
    }

    fs.copyFileSync(dbPath, destPath);
    res.json({ ok: true, filename, path: `data/backup/${filename}` });
  } catch {
    res.status(500).json({ error: 'DB 백업 중 오류가 발생했습니다.' });
  }
});

// 달력 카테고리(가게부/일정표 분리) CRUD API
app.get(
  '/api/calendar/categories',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const type = req.query.type as string | undefined;
    try {
      const rows =
        type === 'budget' || type === 'schedule'
          ? db
              .prepare(
                `SELECT c.id, c.type, c.name, COUNT(m.item_id) AS usage_count
                 FROM calendar_categories c
                 LEFT JOIN calendar_item_categories m ON m.category_id = c.id
                 WHERE c.user_id = ? AND c.type = ?
                 GROUP BY c.id
                 ORDER BY c.name ASC`
              )
              .all(req.user!.user_id, type)
          : db
              .prepare(
                `SELECT c.id, c.type, c.name, COUNT(m.item_id) AS usage_count
                 FROM calendar_categories c
                 LEFT JOIN calendar_item_categories m ON m.category_id = c.id
                 WHERE c.user_id = ?
                 GROUP BY c.id
                 ORDER BY c.type ASC, c.name ASC`
              )
              .all(req.user!.user_id);
      res.json({ categories: rows });
    } catch {
      res.status(500).json({ error: '카테고리 조회 중 오류가 발생했습니다.' });
    }
  }
);

app.post(
  '/api/calendar/categories',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const { type, name } = req.body as {
      type?: 'budget' | 'schedule';
      name?: string;
    };
    const trimmedName = (name ?? '').trim();
    if ((type !== 'budget' && type !== 'schedule') || !trimmedName) {
      res.status(400).json({ error: '구분과 카테고리 이름을 입력하세요.' });
      return;
    }

    try {
      const existing = db
        .prepare(
          'SELECT id, type, name FROM calendar_categories WHERE user_id = ? AND type = ? AND name = ?'
        )
        .get(req.user!.user_id, type, trimmedName);
      if (existing) {
        res.json({ category: existing });
        return;
      }

      const info = db
        .prepare(
          'INSERT INTO calendar_categories (user_id, type, name) VALUES (?, ?, ?)'
        )
        .run(req.user!.user_id, type, trimmedName);
      res.status(201).json({
        category: { id: Number(info.lastInsertRowid), type, name: trimmedName },
      });
    } catch {
      res.status(500).json({ error: '카테고리 생성 중 오류가 발생했습니다.' });
    }
  }
);

app.delete(
  '/api/calendar/categories/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    try {
      const used = db
        .prepare(
          'SELECT 1 FROM calendar_item_categories WHERE category_id = ? LIMIT 1'
        )
        .get(id);
      if (used) {
        res
          .status(409)
          .json({ error: '이미 항목에 연결된 카테고리는 삭제할 수 없습니다.' });
        return;
      }

      const info = db
        .prepare('DELETE FROM calendar_categories WHERE id = ? AND user_id = ?')
        .run(id, req.user!.user_id);
      res.json({ deleted: info.changes > 0 });
    } catch {
      res.status(500).json({ error: '카테고리 삭제 중 오류가 발생했습니다.' });
    }
  }
);

// 달력 항목(calendar_items) CRUD API
interface CalendarItemRow {
  id: number;
  user_id: string;
  category: 'budget' | 'schedule' | 'diary';
  start_date: string;
  end_date: string;
  title: string;
  amount: number;
  memo: string;
  content: string;
  mood: string;
  checked: number;
}

function syncItemCategories(
  itemId: number,
  userId: string,
  itemType: 'budget' | 'schedule' | 'diary',
  categoryIds: number[]
) {
  db.prepare('DELETE FROM calendar_item_categories WHERE item_id = ?').run(
    itemId
  );
  if (categoryIds.length === 0) return;

  const checkStmt = db.prepare(
    'SELECT id FROM calendar_categories WHERE id = ? AND user_id = ? AND type = ?'
  );
  const insertStmt = db.prepare(
    'INSERT OR IGNORE INTO calendar_item_categories (item_id, category_id) VALUES (?, ?)'
  );
  for (const catId of categoryIds) {
    if (checkStmt.get(catId, userId, itemType)) {
      insertStmt.run(itemId, catId);
    }
  }
}

function getItemCategories(itemId: number) {
  return db
    .prepare(
      `SELECT c.id, c.type, c.name
       FROM calendar_categories c
       INNER JOIN calendar_item_categories m ON m.category_id = c.id
       WHERE m.item_id = ?
       ORDER BY c.name ASC`
    )
    .all(itemId);
}

app.get(
  '/api/calendar/items',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const start = req.query.start as string | undefined;
    const end = req.query.end as string | undefined;
    const category = req.query.category as string | undefined;

    try {
      const conditions = ['user_id = ?'];
      const params: (string | number)[] = [req.user!.user_id];

      if (start && end) {
        conditions.push('start_date <= ? AND end_date >= ?');
        params.push(end, start);
      }
      if (category === 'budget' || category === 'schedule') {
        conditions.push('category = ?');
        params.push(category);
      }

      const rows = db
        .prepare(
          `SELECT id, user_id, category, start_date, end_date, title, amount, memo, content, mood, checked
           FROM calendar_items
           WHERE ${conditions.join(' AND ')}
           ORDER BY start_date ASC, id DESC`
        )
        .all(...params) as unknown as CalendarItemRow[];

      const items = rows.map((row) => ({
        ...row,
        categories: getItemCategories(row.id),
      }));
      res.json({ items });
    } catch {
      res.status(500).json({ error: '달력 항목 조회 중 오류가 발생했습니다.' });
    }
  }
);

app.post(
  '/api/calendar/items',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const {
      category,
      start_date,
      end_date,
      title,
      amount = 0,
      memo = '',
      content = '',
      categoryIds = [],
    } = req.body as {
      category?: 'budget' | 'schedule' | 'diary';
      start_date?: string;
      end_date?: string;
      title?: string;
      amount?: number;
      memo?: string;
      content?: string;
      categoryIds?: number[];
    };

    const trimmedTitle = (title ?? '').trim();
    if (
      (category !== 'budget' && category !== 'schedule' && category !== 'diary') ||
      !start_date ||
      !end_date ||
      !trimmedTitle
    ) {
      res.status(400).json({ error: '구분, 시작일, 종료일, 내용은 필수입니다.' });
      return;
    }

    const numericAmount = Number(amount);
    if (category === 'budget' && (!Number.isFinite(numericAmount) || numericAmount <= 0)) {
      res.status(400).json({ error: '가게부 항목은 0보다 큰 금액이 필수입니다.' });
      return;
    }

    const [sDate, eDate] =
      category === 'diary'
        ? [start_date, start_date]
        : start_date <= end_date
          ? [start_date, end_date]
          : [end_date, start_date];

    try {
      const mood = String((req.body as { mood?: string }).mood ?? '').trim();
      if (category === 'diary') {
        const existingDiary = db
          .prepare(
            `SELECT id FROM calendar_items WHERE user_id = ? AND category = 'diary' AND start_date = ?`
          )
          .get(req.user!.user_id, sDate);
        if (existingDiary) {
          res.status(409).json({ error: '다이어리는 하루에 한 건만 등록할 수 있습니다.' });
          return;
        }
      }

      const info = db
        .prepare(
          `INSERT INTO calendar_items (user_id, category, start_date, end_date, title, amount, memo, content, mood)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.user_id,
          category,
          sDate,
          eDate,
          trimmedTitle,
          category === 'budget' ? Math.trunc(numericAmount) : 0,
          category === 'diary' ? (memo ?? '').trim() : (memo ?? '').trim(),
          category === 'diary' ? content : '',
          category === 'diary' ? mood : ''
        );

      const itemId = Number(info.lastInsertRowid);
      syncItemCategories(
        itemId,
        req.user!.user_id,
        category,
        Array.isArray(categoryIds) ? categoryIds.map(Number) : []
      );

      res.status(201).json({
        item: {
          id: itemId,
          category,
          start_date: sDate,
          end_date: eDate,
          title: trimmedTitle,
          amount: category === 'budget' ? Math.trunc(numericAmount) : 0,
          memo: (memo ?? '').trim(),
          content: category === 'diary' ? content : '',
          mood: category === 'diary' ? mood : '',
          categories: getItemCategories(itemId),
        },
      });
    } catch {
      res.status(500).json({ error: '달력 항목 저장 중 오류가 발생했습니다.' });
    }
  }
);

app.put(
  '/api/calendar/items/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const {
      category,
      start_date,
      end_date,
      title,
      amount = 0,
      memo = '',
      content = '',
      categoryIds = [],
    } = req.body as {
      category?: 'budget' | 'schedule' | 'diary';
      start_date?: string;
      end_date?: string;
      title?: string;
      amount?: number;
      memo?: string;
      content?: string;
      categoryIds?: number[];
    };

    const trimmedTitle = (title ?? '').trim();
    if (
      (category !== 'budget' && category !== 'schedule' && category !== 'diary') ||
      !start_date ||
      !end_date ||
      !trimmedTitle
    ) {
      res.status(400).json({ error: '구분, 시작일, 종료일, 내용은 필수입니다.' });
      return;
    }

    const numericAmount = Number(amount);
    if (category === 'budget' && (!Number.isFinite(numericAmount) || numericAmount <= 0)) {
      res.status(400).json({ error: '가게부 항목은 0보다 큰 금액이 필수입니다.' });
      return;
    }

    const [sDate, eDate] =
      category === 'diary'
        ? [start_date, start_date]
        : start_date <= end_date
          ? [start_date, end_date]
          : [end_date, start_date];

    try {
      const mood = String((req.body as { mood?: string }).mood ?? '').trim();
      const info = db
        .prepare(
          `UPDATE calendar_items
           SET category = ?, start_date = ?, end_date = ?, title = ?, amount = ?, memo = ?, mood = ?,
               content = ?,
               updated_at = datetime('now', 'localtime')
           WHERE id = ? AND user_id = ?`
        )
        .run(
          category,
          sDate,
          eDate,
          trimmedTitle,
          category === 'budget' ? Math.trunc(numericAmount) : 0,
          (memo ?? '').trim(),
          category === 'diary' ? mood : '',
          category === 'diary' ? content : '',
          id,
          req.user!.user_id
        );

      if (info.changes === 0) {
        res.status(404).json({ error: '항목을 찾을 수 없습니다.' });
        return;
      }

      syncItemCategories(
        id,
        req.user!.user_id,
        category,
        Array.isArray(categoryIds) ? categoryIds.map(Number) : []
      );

      res.json({
        item: {
          id,
          category,
          start_date: sDate,
          end_date: eDate,
          title: trimmedTitle,
          amount: category === 'budget' ? Math.trunc(numericAmount) : 0,
          memo: (memo ?? '').trim(),
          content: category === 'diary' ? content : '',
          mood: category === 'diary' ? mood : '',
          categories: getItemCategories(id),
        },
      });
    } catch {
      res.status(500).json({ error: '달력 항목 수정 중 오류가 발생했습니다.' });
    }
  }
);

app.delete(
  '/api/calendar/items/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const info = db
      .prepare('DELETE FROM calendar_items WHERE id = ? AND user_id = ?')
      .run(id, req.user!.user_id);
    res.json({ deleted: info.changes > 0 });
  }
);

// ===================== 나의 다이어리 (my_diary) API =====================

function saveBase64Image(imageBase64: string, imageName?: string): string {
  const match = imageBase64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return '';
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1].replace(/[^a-zA-Z0-9]/g, '');
  const safeBase = (imageName || 'diary')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 30);
  const fileName = `${Date.now()}-${safeBase || 'img'}.${ext || 'png'}`;
  const filePath = path.join(uploadDir, fileName);
  fs.writeFileSync(filePath, Buffer.from(match[2], 'base64'));
  return `/upload-images/${fileName}`;
}

app.get(
  '/api/diary',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const start = String(req.query.start ?? '0000-01-01');
    const end = String(req.query.end ?? '9999-12-31');
    const rows = db
      .prepare(
        `SELECT id, diary_date, title, content, category, image_path, created_at, updated_at
         FROM my_diary
         WHERE user_id = ? AND diary_date >= ? AND diary_date <= ?
         ORDER BY diary_date ASC`
      )
      .all(req.user!.user_id, start, end);
    res.json({ items: rows });
  }
);

app.post(
  '/api/diary',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const {
      diary_date,
      title,
      content = '',
      category = '',
      imageBase64,
      imageName,
      image_path = '',
    } = req.body as {
      diary_date?: string;
      title?: string;
      content?: string;
      category?: string;
      imageBase64?: string;
      imageName?: string;
      image_path?: string;
    };

    const trimmedTitle = (title ?? '').trim();
    if (!diary_date || !trimmedTitle) {
      res.status(400).json({ error: '날짜와 제목을 입력하세요.' });
      return;
    }

    let resolvedImagePath = image_path;
    if (imageBase64) {
      const saved = saveBase64Image(imageBase64, imageName);
      if (saved) resolvedImagePath = saved;
    }

    try {
      db.prepare(
        `INSERT INTO my_diary (user_id, diary_date, title, content, category, image_path)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, diary_date) DO UPDATE SET
           title = excluded.title,
           content = excluded.content,
           category = excluded.category,
           image_path = excluded.image_path,
           updated_at = datetime('now', 'localtime')`
      ).run(
        req.user!.user_id,
        diary_date,
        trimmedTitle,
        content,
        category.trim(),
        resolvedImagePath
      );

      const saved = db
        .prepare(
          `SELECT id, diary_date, title, content, category, image_path, created_at, updated_at
           FROM my_diary WHERE user_id = ? AND diary_date = ?`
        )
        .get(req.user!.user_id, diary_date);
      res.status(201).json({ item: saved });
    } catch {
      res.status(500).json({ error: '다이어리 저장 중 오류가 발생했습니다.' });
    }
  }
);

app.delete(
  '/api/diary/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const info = db
      .prepare('DELETE FROM my_diary WHERE id = ? AND user_id = ?')
      .run(id, req.user!.user_id);
    res.json({ deleted: info.changes > 0 });
  }
);

app.patch(
  '/api/calendar/items/:id/checked',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const { checked } = req.body as { checked?: boolean | number };
    const nextChecked = checked ? 1 : 0;
    try {
      const info = db
        .prepare(
          `UPDATE calendar_items
           SET checked = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ? AND user_id = ? AND category = 'schedule'`
        )
        .run(nextChecked, id, req.user!.user_id);
      if (info.changes === 0) {
        res.status(404).json({ error: '일정 항목을 찾을 수 없습니다.' });
        return;
      }
      res.json({ id, checked: nextChecked });
    } catch {
      res.status(500).json({ error: '일정 체크 상태 변경 중 오류가 발생했습니다.' });
    }
  }
);

interface RecurringItemRow {
  id: number;
  user_id: string;
  category: 'budget' | 'schedule';
  start_date: string;
  end_date: string;
  title: string;
  amount: number;
  memo: string;
  categories: string;
  is_active: number;
  last_generated_month: string;
}

function getLocalYearMonth(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function buildTargetDate(yearMonth: string, sourceDate: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const maxDay = new Date(year, month, 0).getDate();
  const parts = sourceDate.split('-');
  const rawDay = Number(parts[2] ?? parts[0]) || 1;
  const clampedDay = Math.min(Math.max(1, rawDay), maxDay);
  return `${yearMonth}-${String(clampedDay).padStart(2, '0')}`;
}

function processMonthlyRecurringItems() {
  const currentMonth = getLocalYearMonth();
  const rows = db
    .prepare(
      `SELECT id, user_id, category, start_date, end_date, title, amount, memo, categories, is_active, last_generated_month
       FROM recurring_items
       WHERE is_active = 1 AND last_generated_month < ?`
    )
    .all(currentMonth) as unknown as RecurringItemRow[];

  if (rows.length === 0) return;

  const insertItem = db.prepare(
    `INSERT INTO calendar_items (user_id, category, start_date, end_date, title, amount, memo)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const ensureCategory = db.prepare(
    `INSERT OR IGNORE INTO calendar_categories (user_id, type, name) VALUES (?, ?, ?)`
  );
  const getCategoryId = db.prepare(
    `SELECT id FROM calendar_categories WHERE user_id = ? AND type = ? AND name = ?`
  );
  const linkCategory = db.prepare(
    `INSERT OR IGNORE INTO calendar_item_categories (item_id, category_id) VALUES (?, ?)`
  );
  const markGenerated = db.prepare(
    `UPDATE recurring_items SET last_generated_month = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
  );

  for (const row of rows) {
    const sDate = buildTargetDate(currentMonth, row.start_date);
    const eDateRaw = buildTargetDate(currentMonth, row.end_date);
    const eDate = sDate <= eDateRaw ? eDateRaw : sDate;

    const info = insertItem.run(
      row.user_id,
      row.category,
      sDate,
      eDate,
      row.title,
      row.category === 'budget' ? row.amount : 0,
      row.memo
    );
    const newItemId = Number(info.lastInsertRowid);

    let catNames: string[] = [];
    try {
      const parsed = JSON.parse(row.categories);
      if (Array.isArray(parsed)) {
        catNames = parsed.map((c) => String(c).trim()).filter(Boolean);
      }
    } catch {
      catNames = [];
    }

    for (const catName of catNames) {
      ensureCategory.run(row.user_id, row.category, catName);
      const catRow = getCategoryId.get(row.user_id, row.category, catName) as
        | { id: number }
        | undefined;
      if (catRow) {
        linkCategory.run(newItemId, catRow.id);
      }
    }

    markGenerated.run(currentMonth, row.id);
  }
}

app.get(
  '/api/recurring-items',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT id, user_id, category, start_date, end_date, title, amount, memo, categories, is_active, last_generated_month
           FROM recurring_items
           WHERE user_id = ?
           ORDER BY id DESC`
        )
        .all(req.user!.user_id) as unknown as RecurringItemRow[];

      const items = rows.map((row) => {
        let categories: string[] = [];
        try {
          const parsed = JSON.parse(row.categories);
          if (Array.isArray(parsed)) categories = parsed.map(String);
        } catch {
          categories = [];
        }
        return { ...row, categories };
      });
      res.json({ items });
    } catch {
      res.status(500).json({ error: '반복 항목 조회 중 오류가 발생했습니다.' });
    }
  }
);

app.post(
  '/api/recurring-items',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const {
      category,
      start_date,
      end_date,
      title,
      amount = 0,
      memo = '',
      categories = [],
      is_active = 1,
    } = req.body as {
      category?: 'budget' | 'schedule';
      start_date?: string;
      end_date?: string;
      title?: string;
      amount?: number;
      memo?: string;
      categories?: string[];
      is_active?: number | boolean;
    };

    const trimmedTitle = (title ?? '').trim();
    if (
      (category !== 'budget' && category !== 'schedule') ||
      !start_date ||
      !end_date ||
      !trimmedTitle
    ) {
      res.status(400).json({ error: '구분, 시작일, 종료일, 제목은 필수입니다.' });
      return;
    }

    const numericAmount = Number(amount);
    if (category === 'budget' && (!Number.isFinite(numericAmount) || numericAmount <= 0)) {
      res.status(400).json({ error: '가게부 항목은 0보다 큰 금액이 필수입니다.' });
      return;
    }

    const [sDate, eDate] = start_date <= end_date ? [start_date, end_date] : [end_date, start_date];
    const cleanCats = Array.isArray(categories)
      ? categories.map((c) => String(c).trim()).filter(Boolean)
      : [];

    try {
      const info = db
        .prepare(
          `INSERT INTO recurring_items (user_id, category, start_date, end_date, title, amount, memo, categories, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.user_id,
          category,
          sDate,
          eDate,
          trimmedTitle,
          category === 'budget' ? Math.round(numericAmount) : 0,
          String(memo).trim(),
          JSON.stringify(cleanCats),
          is_active ? 1 : 0
        );
      res.status(201).json({ id: Number(info.lastInsertRowid) });
    } catch {
      res.status(500).json({ error: '반복 항목 등록 중 오류가 발생했습니다.' });
    }
  }
);

app.put(
  '/api/recurring-items/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const {
      category,
      start_date,
      end_date,
      title,
      amount = 0,
      memo = '',
      categories = [],
      is_active = 1,
    } = req.body as {
      category?: 'budget' | 'schedule';
      start_date?: string;
      end_date?: string;
      title?: string;
      amount?: number;
      memo?: string;
      categories?: string[];
      is_active?: number | boolean;
    };

    const trimmedTitle = (title ?? '').trim();
    if (
      (category !== 'budget' && category !== 'schedule') ||
      !start_date ||
      !end_date ||
      !trimmedTitle
    ) {
      res.status(400).json({ error: '구분, 시작일, 종료일, 제목은 필수입니다.' });
      return;
    }

    const numericAmount = Number(amount);
    if (category === 'budget' && (!Number.isFinite(numericAmount) || numericAmount <= 0)) {
      res.status(400).json({ error: '가게부 항목은 0보다 큰 금액이 필수입니다.' });
      return;
    }

    const [sDate, eDate] = start_date <= end_date ? [start_date, end_date] : [end_date, start_date];
    const cleanCats = Array.isArray(categories)
      ? categories.map((c) => String(c).trim()).filter(Boolean)
      : [];

    try {
      const info = db
        .prepare(
          `UPDATE recurring_items
           SET category = ?, start_date = ?, end_date = ?, title = ?, amount = ?, memo = ?, categories = ?, is_active = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ? AND user_id = ?`
        )
        .run(
          category,
          sDate,
          eDate,
          trimmedTitle,
          category === 'budget' ? Math.round(numericAmount) : 0,
          String(memo).trim(),
          JSON.stringify(cleanCats),
          is_active ? 1 : 0,
          id,
          req.user!.user_id
        );
      if (info.changes === 0) {
        res.status(404).json({ error: '반복 항목을 찾을 수 없습니다.' });
        return;
      }
      res.json({ updated: true });
    } catch {
      res.status(500).json({ error: '반복 항목 수정 중 오류가 발생했습니다.' });
    }
  }
);

app.delete(
  '/api/recurring-items/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const info = db
      .prepare('DELETE FROM recurring_items WHERE id = ? AND user_id = ?')
      .run(id, req.user!.user_id);
    res.json({ deleted: info.changes > 0 });
  }
);

type BudgetPeriodType = 'weekly' | 'monthly' | 'yearly';

interface BudgetLimitRow {
  id: number;
  user_id: string;
  period_type: BudgetPeriodType;
  limit_amount: number;
  alert_percent: number;
  created_at: string;
  updated_at: string;
}

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPeriodRange(periodType: BudgetPeriodType, now = new Date()): { start: string; end: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (periodType === 'weekly') {
    const day = now.getDay(); // 0(Sun) ~ 6(Sat)
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(y, m, now.getDate() + diffToMon);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { start: formatLocalYmd(start), end: formatLocalYmd(end) };
  }
  if (periodType === 'monthly') {
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return { start: formatLocalYmd(start), end: formatLocalYmd(end) };
  }
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

app.get(
  '/api/budget-limits',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    try {
      const userId = req.user!.user_id;
      const rows = db
        .prepare(
          `SELECT id, user_id, period_type, limit_amount, alert_percent, created_at, updated_at
           FROM user_budget_limits
           WHERE user_id = ?`
        )
        .all(userId) as unknown as BudgetLimitRow[];

      const limits = rows.map((row) => {
        const { start, end } = getPeriodRange(row.period_type);
        const spentRow = db
          .prepare(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM calendar_items
             WHERE user_id = ? AND category = 'budget' AND start_date >= ? AND start_date <= ?`
          )
          .get(userId, start, end) as { total: number };
        const spent_amount = Number(spentRow?.total ?? 0);
        const usage_percent =
          row.limit_amount > 0 ? Math.round((spent_amount / row.limit_amount) * 100) : 0;
        const is_alert = row.limit_amount > 0 && usage_percent >= row.alert_percent;
        return {
          ...row,
          spent_amount,
          usage_percent,
          is_alert,
          period_start: start,
          period_end: end,
        };
      });

      const alerts = limits.filter((item) => item.is_alert);
      res.json({ limits, alerts });
    } catch {
      res.status(500).json({ error: '한도 설정 조회 중 오류가 발생했습니다.' });
    }
  }
);

app.put(
  '/api/budget-limits',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const { period_type, limit_amount, alert_percent } = req.body as {
      period_type?: string;
      limit_amount?: number;
      alert_percent?: number;
    };

    if (period_type !== 'weekly' && period_type !== 'monthly' && period_type !== 'yearly') {
      res.status(400).json({ error: '유효한 기간 코드(weekly, monthly, yearly)가 아닙니다.' });
      return;
    }

    const amount = Number(limit_amount);
    const percent = Number(alert_percent ?? 80);
    if (!Number.isFinite(amount) || amount < 0) {
      res.status(400).json({ error: '한도 금액은 0 이상의 숫자여야 합니다.' });
      return;
    }
    if (!Number.isFinite(percent) || percent < 1 || percent > 100) {
      res.status(400).json({ error: '알림 설정은 1~100 사이의 퍼센트여야 합니다.' });
      return;
    }

    try {
      db.prepare(
        `INSERT INTO user_budget_limits (user_id, period_type, limit_amount, alert_percent)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (user_id, period_type) DO UPDATE SET
           limit_amount = excluded.limit_amount,
           alert_percent = excluded.alert_percent,
           updated_at = datetime('now', 'localtime')`
      ).run(req.user!.user_id, period_type, Math.round(amount), Math.round(percent));

      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '한도 설정 저장 중 오류가 발생했습니다.' });
    }
  }
);

app.delete(
  '/api/budget-limits/:periodType',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const periodType = req.params.periodType;
    if (periodType !== 'weekly' && periodType !== 'monthly' && periodType !== 'yearly') {
      res.status(400).json({ error: '유효한 기간 코드가 아닙니다.' });
      return;
    }
    try {
      const info = db
        .prepare('DELETE FROM user_budget_limits WHERE user_id = ? AND period_type = ?')
        .run(req.user!.user_id, periodType);
      res.json({ deleted: info.changes > 0 });
    } catch {
      res.status(500).json({ error: '한도 설정 삭제 중 오류가 발생했습니다.' });
    }
  }
);

processMonthlyRecurringItems();
setInterval(() => {
  try {
    type BudgetPeriodType = 'weekly' | 'monthly' | 'yearly';

interface BudgetLimitRow {
  id: number;
  user_id: string;
  period_type: BudgetPeriodType;
  limit_amount: number;
  alert_percent: number;
  created_at: string;
  updated_at: string;
}

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPeriodRange(periodType: BudgetPeriodType, now = new Date()): { start: string; end: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (periodType === 'weekly') {
    const day = now.getDay(); // 0(Sun) ~ 6(Sat)
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(y, m, now.getDate() + diffToMon);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { start: formatLocalYmd(start), end: formatLocalYmd(end) };
  }
  if (periodType === 'monthly') {
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return { start: formatLocalYmd(start), end: formatLocalYmd(end) };
  }
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

app.get(
  '/api/budget-limits',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    try {
      const userId = req.user!.user_id;
      const rows = db
        .prepare(
          `SELECT id, user_id, period_type, limit_amount, alert_percent, created_at, updated_at
           FROM user_budget_limits
           WHERE user_id = ?`
        )
        .all(userId) as unknown as BudgetLimitRow[];

      const limits = rows.map((row) => {
        const { start, end } = getPeriodRange(row.period_type);
        const spentRow = db
          .prepare(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM calendar_items
             WHERE user_id = ? AND category = 'budget' AND start_date >= ? AND start_date <= ?`
          )
          .get(userId, start, end) as { total: number };
        const spent_amount = Number(spentRow?.total ?? 0);
        const usage_percent =
          row.limit_amount > 0 ? Math.round((spent_amount / row.limit_amount) * 100) : 0;
        const is_alert = row.limit_amount > 0 && usage_percent >= row.alert_percent;
        return {
          ...row,
          spent_amount,
          usage_percent,
          is_alert,
          period_start: start,
          period_end: end,
        };
      });

      const alerts = limits.filter((item) => item.is_alert);
      res.json({ limits, alerts });
    } catch {
      res.status(500).json({ error: '한도 설정 조회 중 오류가 발생했습니다.' });
    }
  }
);

app.put(
  '/api/budget-limits',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const { period_type, limit_amount, alert_percent } = req.body as {
      period_type?: string;
      limit_amount?: number;
      alert_percent?: number;
    };

    if (period_type !== 'weekly' && period_type !== 'monthly' && period_type !== 'yearly') {
      res.status(400).json({ error: '유효한 기간 코드(weekly, monthly, yearly)가 아닙니다.' });
      return;
    }

    const amount = Number(limit_amount);
    const percent = Number(alert_percent ?? 80);
    if (!Number.isFinite(amount) || amount < 0) {
      res.status(400).json({ error: '한도 금액은 0 이상의 숫자여야 합니다.' });
      return;
    }
    if (!Number.isFinite(percent) || percent < 1 || percent > 100) {
      res.status(400).json({ error: '알림 설정은 1~100 사이의 퍼센트여야 합니다.' });
      return;
    }

    try {
      db.prepare(
        `INSERT INTO user_budget_limits (user_id, period_type, limit_amount, alert_percent)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (user_id, period_type) DO UPDATE SET
           limit_amount = excluded.limit_amount,
           alert_percent = excluded.alert_percent,
           updated_at = datetime('now', 'localtime')`
      ).run(req.user!.user_id, period_type, Math.round(amount), Math.round(percent));

      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: '한도 설정 저장 중 오류가 발생했습니다.' });
    }
  }
);

app.delete(
  '/api/budget-limits/:periodType',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const periodType = req.params.periodType;
    if (periodType !== 'weekly' && periodType !== 'monthly' && periodType !== 'yearly') {
      res.status(400).json({ error: '유효한 기간 코드가 아닙니다.' });
      return;
    }
    try {
      const info = db
        .prepare('DELETE FROM user_budget_limits WHERE user_id = ? AND period_type = ?')
        .run(req.user!.user_id, periodType);
      res.json({ deleted: info.changes > 0 });
    } catch {
      res.status(500).json({ error: '한도 설정 삭제 중 오류가 발생했습니다.' });
    }
  }
);

processMonthlyRecurringItems();
  } catch (err) {
    console.error('Monthly recurring items error:', err);
  }
}, 60 * 60 * 1000);

const distDir = path.resolve(process.cwd(), 'dist');
const distIndex = path.join(distDir, 'index.html');

if (process.env.NODE_ENV === 'production' && fs.existsSync(distIndex)) {
  app.use(express.static(distDir));
  app.use((_req, res) => {
    res.sendFile(distIndex);
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`my-budget server listening on http://my-budget:${PORT}`);
});