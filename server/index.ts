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

// 내역 API는 로그인 필수
app.get(
  '/api/entries',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const rows = db
      .prepare(
        'SELECT * FROM entries WHERE user_id = ? OR user_id IS NULL ORDER BY occurred_at DESC, id DESC'
      )
      .all(req.user!.user_id);
    res.json(rows);
  }
);

app.post(
  '/api/entries',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const { type, category, amount, memo = '', occurred_at } = req.body as {
      type?: 'income' | 'expense';
      category?: string;
      amount?: number;
      memo?: string;
      occurred_at?: string;
    };
    const dateStr = occurred_at || new Date().toISOString().slice(0, 10);
    const info = db
      .prepare(
        'INSERT INTO entries (user_id, type, category, amount, memo, occurred_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(req.user!.user_id, type, category, Number(amount), memo, dateStr);
    res.status(201).json({ id: info.lastInsertRowid });
  }
);

app.delete(
  '/api/entries/:id',
  requireAuth,
  (req: express.Request & { user?: SessionUser }, res) => {
    const id = Number(req.params.id);
    const info = db
      .prepare(
        'DELETE FROM entries WHERE id = ? AND (user_id = ? OR user_id IS NULL)'
      )
      .run(id, req.user!.user_id);
    res.json({ deleted: info.changes > 0 });
  }
);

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
                'SELECT id, type, name FROM calendar_categories WHERE user_id = ? AND type = ? ORDER BY name ASC'
              )
              .all(req.user!.user_id, type)
          : db
              .prepare(
                'SELECT id, type, name FROM calendar_categories WHERE user_id = ? ORDER BY type ASC, name ASC'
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
    const info = db
      .prepare('DELETE FROM calendar_categories WHERE id = ? AND user_id = ?')
      .run(id, req.user!.user_id);
    res.json({ deleted: info.changes > 0 });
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
          `SELECT id, user_id, category, start_date, end_date, title, amount, memo, content, mood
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