import * as crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { db } from './db.js';

export type UserRole = 'admin' | 'user';

export interface SessionUser {
  user_id: string;
  name: string;
  role: UserRole;
}

const COOKIE_NAME = 'my_budget_session';
const SECRET = process.env.AUTH_SECRET || 'my-budget-local-secret-change-me';

/** 비밀번호를 솔트 기반 scrypt 해시로 변환 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/** 입력 비밀번호와 저장된 scrypt 해시 비교 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/** 세션 페이로드 HMAC-SHA256 서명 */
export function signToken(payload: SessionUser): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/** 쿠키 토큰 검증 및 세션 정보 반환 */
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
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    acc[k] = v;
    return acc;
  }, {});
}

/** 요청 쿠키에서 로그인 사용자 정보를 req.user에 부착하는 미들웨어 */
export function attachUser(
  req: Request & { user?: SessionUser },
  _res: Response,
  next: NextFunction
) {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[COOKIE_NAME]);
  if (session) req.user = session;
  next();
}

/** 로그인 필수 미들웨어 */
export function requireAuth(
  req: Request & { user?: SessionUser },
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    res.status(401).json({ error: '로그인이 필요합니다.' });
    return;
  }
  next();
}

/** 역할 제한 미들웨어 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request & { user?: SessionUser }, res: Response, next: NextFunction) => {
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

export const authRouter = Router();

/** [POST /api/auth/register] 회원가입 API: users 테이블에 신규 계정(기본 role: 'user') 생성 */
authRouter.post('/register', (req, res) => {
  const { user_id, password, name } = req.body as {
    user_id?: string;
    password?: string;
    name?: string;
  };

  const trimmedId = user_id?.trim() ?? '';
  const trimmedName = name?.trim() ?? '';
  if (!trimmedId || !password || !trimmedName) {
    res.status(400).json({ error: '아이디, 이름, 비밀번호를 모두 입력하세요.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE user_id = ?').get(trimmedId);
  if (existing) {
    res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });
    return;
  }

  const role: UserRole = 'user';
  db.prepare('INSERT INTO users (user_id, password, name, role) VALUES (?, ?, ?, ?)').run(
    trimmedId,
    hashPassword(password),
    trimmedName,
    role
  );

  const sessionUser: SessionUser = { user_id: trimmedId, name: trimmedName, role };
  res.cookie(COOKIE_NAME, signToken(sessionUser), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  res.status(201).json({ user: sessionUser });
});

/** [POST /api/auth/login] 로그인 API: 아이디/비밀번호 검증 후 세션 쿠키 발급 */
authRouter.post('/login', (req, res) => {
  const { user_id, password } = req.body as { user_id?: string; password?: string };
  const row = db
    .prepare('SELECT user_id, password, name, role FROM users WHERE user_id = ?')
    .get(user_id?.trim() ?? '') as
    | { user_id: string; password: string; name: string; role: UserRole }
    | undefined;

  if (!row || !password || !verifyPassword(password, row.password)) {
    res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    return;
  }

  const sessionUser: SessionUser = { user_id: row.user_id, name: row.name, role: row.role };
  res.cookie(COOKIE_NAME, signToken(sessionUser), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  res.json({ user: sessionUser });
});

/** [GET /api/auth/me] 현재 로그인 사용자 조회 API */
authRouter.get('/me', (req: Request & { user?: SessionUser }, res) => {
  res.json({ user: req.user ?? null });
});

/** [POST /api/auth/logout] 로그아웃 API: 세션 쿠키 삭제 */
authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});