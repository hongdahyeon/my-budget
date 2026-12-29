import type { UserRole } from '../auth/auth.types';

/** 사용자 관리 테이블에 표시되는 사용자 행 정보 */
export interface UserRow {
  id: number;
  user_id: string;
  name: string;
  role: UserRole;
  created_at: string;
}
