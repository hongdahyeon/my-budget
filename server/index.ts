import express from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { db } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 8083);

app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'my-budget' });
});

app.get('/api/entries', (_req, res) => {
  const rows = db.prepare('SELECT * FROM entries ORDER BY occurred_at DESC, id DESC').all();
  res.json(rows);
});

app.post('/api/entries', (req, res) => {
  const { type, category, amount, memo = '', occurred_at } = req.body as {
    type?: 'income' | 'expense';
    category?: string;
    amount?: number;
    memo?: string;
    occurred_at?: string;
  };

  if (type !== 'income' && type !== 'expense') {
    res.status(400).json({ error: 'type must be income or expense' });
    return;
  }

  const numericAmount = Number(amount);
  if (!category?.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
    res.status(400).json({ error: 'invalid category or amount' });
    return;
  }

  const dateStr = occurred_at || new Date().toISOString().slice(0, 10);
  const info = db
    .prepare(
      'INSERT INTO entries (type, category, amount, memo, occurred_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(type, category.trim(), Math.round(numericAmount), memo.trim(), dateStr);

  res.status(201).json({ id: info.lastInsertRowid });
});

app.delete('/api/entries/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'invalid id' });
    return;
  }

  const info = db.prepare('DELETE FROM entries WHERE id = ?').run(id);
  res.json({ deleted: info.changes > 0 });
});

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