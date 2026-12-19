export type UserRole = 'admin' | 'user';
export type AuthMode = 'login' | 'register';

export interface AuthUser {
  user_id: string;
  name: string;
  role: UserRole;
}