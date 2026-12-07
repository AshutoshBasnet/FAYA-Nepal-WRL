export type UserRole = 'SUPER_ADMIN' | 'PROGRAM_EDITOR' | 'HR_STAFF';

export interface JwtUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  sub?: string;
  iat?: number;
  exp?: number;
}

export interface JwtRefreshPayload extends JwtUserPayload {
  tokenType?: string;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T | null;
  error: ApiErrorDetail | null;
  meta?: ApiPaginationMeta;
}
