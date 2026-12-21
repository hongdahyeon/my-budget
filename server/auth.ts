import * as crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { db } from './db.js';

export type UserRole = 'admin' | 'user';

export interface SessionUser {
  user_id: string;
  name: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  user?: SessionUser;
}

const COOKIE_NAME = 'my_budget_session';
const SECRET = process.env.AUTH_SECRET || 'my-budget-local-secret-change-me';

/** 비밀번호를 랜덤 솔트 + scrypt 해시(`salt:hash`)로 변환 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/** 입력 비밀번호와 DB 저장 해시를 타이밍 안전 비교로 검증 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/** 세션 페이로드를 HMAC-SHA256 서명 토큰으로 생성 */
export function signToken(payload: SessionUser): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/** 세션 토큰 서명 검증 */
export function verifyToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;

  const expected = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionUser;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  return header.split(';').reduce<Record<string, string>>((acc, part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return acc;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    acc[key] = val;
    return acc;
  }, {});
}

/** [미들웨어] 세션 쿠키를 검증해 req.user에 부착 */
export function attachUser(req: AuthRequest, _res: Response, next: NextFunction): void {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[COOKIE_NAME]);
  if (session) {
    req.user = session;
  }
  next();
}

/** [미들웨어] 로그인 필수 보호 */
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: '로그인이 필요합니다.' });
    return;
  }
  next();
}

/** [미들웨어] 역할 기반 접근 제어 */
export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: '로그인이 필요합니다.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: '권한이 없습니다.' });
      return;
    }
    next();
  };
}

function setSessionCookie(res: Response, user: SessionUser): void {
  res.cookie(COOKIE_NAME, signToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

export const authRouter = Router();

/**
 * [GET /api/auth/check-id?user_id=...] 아이디 중복확인 API
 * - 회원가입 모달의 '중복확인' 버튼에서 호출합니다.
 */
authRouter.get('/check-id', (req: Request, res: Response) => {
  const userId = String(req.query.user_id ?? '').trim();
  if (!userId) {
    res.status(400).json({ available: false, error: '아이디를 입력하세요.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE user_id = ?').get(userId);
  res.json({ available: !existing });
});

/**
 * [POST /api/auth/register] 회원가입 API
 * - Body: { user_id, name, password, role }
 * - role은 'admin' 또는 'user'만 허용 (기본 'user')
 */
authRouter.post('/register', (req: Request, res: Response) => {
  const { user_id, name, password, role } = req.body as {
    user_id?: string;
    name?: string;
    password?: string;
    role?: UserRole;
  };

  const trimmedId = user_id?.trim() ?? '';
  const trimmedName = name?.trim() ?? '';
  const resolvedRole: UserRole = role === 'admin' ? 'admin' : 'user';

  if (!trimmedId || !trimmedName || !password) {
    res.status(400).json({ error: '아이디, 이름, 비밀번호를 모두 입력하세요.' });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: '비밀번호는 4자 이상 입력하세요.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE user_id = ?').get(trimmedId);
  if (existing) {
    res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });
    return;
  }

  db.prepare(
    'INSERT INTO users (user_id, password, name, role) VALUES (?, ?, ?, ?)'
  ).run(trimmedId, hashPassword(password), trimmedName, resolvedRole);

  const sessionUser: SessionUser = {
    user_id: trimmedId,
    name: trimmedName,
    role: resolvedRole,
  };
  setSessionCookie(res, sessionUser);
  res.status(201).json({ user: sessionUser });
});

/**
 * [POST /api/auth/login] 로그인 API
 * - Body: { user_id, password }
 */
authRouter.post('/login', (req: Request, res: Response) => {
  const { user_id, password } = req.body as { user_id?: string; password?: string };
  const trimmedId = user_id?.trim() ?? '';

  if (!trimmedId || !password) {
    res.status(400).json({ error: '아이디와 비밀번호를 입력하세요.' });
    return;
  }

  const row = db
    .prepare('SELECT user_id, password, name, role FROM users WHERE user_id = ?')
    .get(trimmedId) as
    | { user_id: string; password: string; name: string; role: UserRole }
    | undefined;

  if (!row || !verifyPassword(password, row.password)) {
    res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    return;
  }

  const sessionUser: SessionUser = {
    user_id: row.user_id,
    name: row.name,
    role: row.role,
  };
  setSessionCookie(res, sessionUser);
  res.json({ user: sessionUser });
});

/** [GET /api/auth/me] 현재 로그인 사용자 조회 API */
authRouter.get('/me', (req: AuthRequest, res: Response) => {
  res.json({ user: req.user ?? null });
});

/** [PATCH /api/auth/me] 현재 로그인 사용자 이름 수정 API */
authRouter.patch('/me', requireAuth, (req: AuthRequest, res: Response) => {
  const { name } = req.body as { name?: string };
  const trimmedName = (name ?? '').trim();
  if (!trimmedName) {
    res.status(400).json({ error: '이름을 입력하세요.' });
    return;
  }

  db.prepare('UPDATE users SET name = ? WHERE user_id = ?').run(
    trimmedName,
    req.user!.user_id
  );

  const updatedUser: SessionUser = {
    user_id: req.user!.user_id,
    name: trimmedName,
    role: req.user!.role,
  };
  const token = signToken(updatedUser);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({ user: updatedUser });
});

/** [POST /api/auth/logout] 로그아웃 API */
authRouter.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax', path: '/' });
  res.json({ ok: true });
});