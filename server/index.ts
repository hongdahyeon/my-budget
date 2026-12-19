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

app.use(express.json());
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'my-budget' });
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