/** DB users.role과 일치하는 권한 타입 */
export type UserRole = 'admin' | 'user';

/** 인증 사용자 정보 */
export interface AuthUser {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
}

/** 로그인 요청 페이로드 */
export interface LoginPayload {
  user_id: string;
  password: string;
}

/** 회원가입 요청 페이로드 */
export interface RegisterPayload {
  user_id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

/** 인증 API 응답 */
export interface AuthResponse {
  user?: AuthUser;
  available?: boolean;
  error?: string;
}

/** 로그인 모달 props */
export interface LoginModalProps {
  onAuthenticated: (user: AuthUser) => void;
}

/** 아이디 기억하기 로컬 스토리지 키 */
export const REMEMBER_ID_KEY = 'my_budget_remember_user_id';