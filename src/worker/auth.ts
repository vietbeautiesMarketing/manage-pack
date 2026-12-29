import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_PASSWORD?: string;
}
export type AppContext = Context<{ Bindings: Env }>;

const COOKIE = 'miyako_may';
const SESSION_DAYS = 30;
const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 8;

const enc = new TextEncoder();

// Khóa ký lấy từ mật khẩu: đổi mật khẩu là mọi phiên cũ tự hết hiệu lực.
const signingKey = (password: string) =>
  crypto.subtle.importKey('raw', enc.encode(`miyako-may:${password}`), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map((h) => parseInt(h, 16)));

async function samePassword(a: string, b: string) {
  const [ha, hb] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(ha, hb);
}

async function validSession(token: string, password: string) {
  const [expires, mac] = token.split('.');
  if (!expires || !mac || !(Number(expires) > Date.now())) return false;
  return crypto.subtle.verify('HMAC', await signingKey(password), fromHex(mac), enc.encode(expires));
}

function writeCookie(c: AppContext, value: string, maxAge: number) {
  setCookie(c, COOKIE, value, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/',
    maxAge,
  });
}

export async function login(c: AppContext, attempt: string) {
  if (!c.env.APP_PASSWORD) {
    return c.json({ error: 'Web chưa được đặt mật khẩu. Chạy: npx wrangler secret put APP_PASSWORD' }, 503);
  }
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const since = Date.now() - WINDOW_MS;
  const row = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM login_failures WHERE ip = ? AND at > ?')
    .bind(ip, since)
    .first<{ n: number }>();
  if ((row?.n ?? 0) >= MAX_FAILURES) {
    return c.json({ error: 'Nhập sai quá nhiều lần. Đợi 15 phút rồi thử lại.' }, 429);
  }
  if (!(await samePassword(attempt, c.env.APP_PASSWORD))) {
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM login_failures WHERE at <= ?').bind(since),
      c.env.DB.prepare('INSERT INTO login_failures (ip, at) VALUES (?, ?)').bind(ip, Date.now()),
    ]);
    return c.json({ error: 'Mật khẩu không đúng.' }, 401);
  }
  const maxAge = SESSION_DAYS * 86400;
  const expires = String(Date.now() + maxAge * 1000);
  const mac = await crypto.subtle.sign('HMAC', await signingKey(c.env.APP_PASSWORD), enc.encode(expires));
  writeCookie(c, `${expires}.${toHex(mac)}`, maxAge);
  return c.json({ ok: true });
}

export function logout(c: AppContext) {
  writeCookie(c, '', 0);
  return c.json({ ok: true });
}

export const requireLogin: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!c.env.APP_PASSWORD || !token || !(await validSession(token, c.env.APP_PASSWORD))) {
    return c.json({ error: 'Cần đăng nhập.' }, 401);
  }
  await next();
};
