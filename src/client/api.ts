import { API_VERSION } from '../shared/types.ts';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const AUTH_LOST = 'miyako:auth-lost';

export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'x-ban': API_VERSION, ...(body !== undefined && { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Không kết nối được. Kiểm tra mạng rồi thử lại.', 0);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) {
    if (res.status === 401 && path !== '/login') window.dispatchEvent(new Event(AUTH_LOST));
    throw new ApiError(data.error ?? 'Máy chủ gặp lỗi. Thử lại sau ít phút.', res.status, data.code);
  }
  return data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra.');
