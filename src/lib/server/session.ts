// 서버 전용: 서명된 httpOnly 쿠키 세션
// 브라우저의 localStorage는 화면 표시용일 뿐이고, 권한 판단은 오직 이 쿠키로 한다.
import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export type SessionRole = "admin" | "student" | "super_admin";

export interface Session {
  role: SessionRole;
  id: string; // admin/student의 id, super_admin은 "super"
  church_id: string | null; // super_admin은 null
  exp: number; // 만료 시각 (ms)
}

export const SESSION_COOKIE = "nl_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30일

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET 환경변수가 없거나 너무 짧습니다 (32자 이상).");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function encodeSession(data: Omit<Session, "exp">): string {
  const session: Session = { ...data, exp: Date.now() + MAX_AGE_SEC * 1000 };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined): Session | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (!session.exp || session.exp < Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

export function getSession(): Session | null {
  return decodeSession(cookies().get(SESSION_COOKIE)?.value);
}

export function setSessionCookie(data: Omit<Session, "exp">) {
  cookies().set(SESSION_COOKIE, encodeSession(data), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export function clearSessionCookie() {
  cookies().delete(SESSION_COOKIE);
}
