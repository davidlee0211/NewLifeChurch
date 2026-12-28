// 역할마다 따로 두는 서명된 httpOnly 쿠키.
// 쿠키에는 코드나 비밀번호의 지문(v)이 들어 있어서, 코드를 새로 발급하거나 비밀번호를 바꾸면 이전 로그인은 바로 풀린다.
import "server-only";
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { db, Fail } from "./db";

export type Role = "kid" | "parent" | "teacher" | "super";
const HOURS: Record<Role, number> = { kid: 24 * 30, parent: 1, teacher: 24 * 7, super: 2 };
type Token = { role: Role; id: string; v: string; exp: number };

const hmac = (s: string) => {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET 환경변수가 없거나 너무 짧습니다 (32자 이상).");
  return createHmac("sha256", secret).update(s).digest("base64url");
};
export const fingerprint = (s: string) => hmac("fp:" + s).slice(0, 22);
export const same = (a: string, b: string) => { const x = Buffer.from(hmac("eq:" + a)), y = Buffer.from(hmac("eq:" + b)); return timingSafeEqual(x, y); };

export function signIn(role: Role, id: string, secret: string) {
  const body = Buffer.from(JSON.stringify({ role, id, v: fingerprint(secret), exp: Date.now() + HOURS[role] * 36e5 } satisfies Token)).toString("base64url");
  cookies().set("lk_" + role, `${body}.${hmac(body)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: HOURS[role] * 3600 });
}
export const signOut = (role: Role) => { cookies().delete("lk_" + role); };

function token(role: Role): Token | null {
  const [body, sig] = (cookies().get("lk_" + role)?.value || "").split(".");
  if (!body || !sig || !same(sig, hmac(body))) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString()) as Token;
    return t.role === role && t.exp > Date.now() ? t : null;
  } catch { return null; }
}

const TABLE = { kid: ["lk_kids", "code"], parent: ["lk_guardians", "code"], teacher: ["lk_teachers", "password_hash"] } as const;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
/** 로그인한 사람의 DB 행과 교회. 없으면 null. 지워졌거나 코드가 바뀐 계정도 null. */
export async function who(role: Exclude<Role, "super">): Promise<{ me: Row; church: Row } | null> {
  const t = token(role);
  if (!t) return null;
  const [table, secret] = TABLE[role];
  const { data, error } = await db().from(table).select("*, church:lk_churches(*)").eq("id", t.id).maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as Row | null;
  if (!row || !same(t.v, fingerprint(row[secret]))) return null;
  const { church, ...me } = row;
  return { me, church };
}
export const superSecret = () => {
  const a = process.env.SUPER_ADMIN_CHURCH_CODE, b = process.env.SUPER_ADMIN_LOGIN_CODE;
  return a && b ? `${a.toLowerCase()}\n${b.toLowerCase()}` : null;
};
export const isSuper = () => { const t = token("super"), s = superSecret(); return !!t && !!s && same(t.v, fingerprint(s)); };
export const needLogin = () => new Fail("다시 로그인해 주세요.", 401);

/* ---------- 비밀번호와 코드 ---------- */
const kdf = (pw: string, salt: string) => new Promise<string>((ok, no) => scrypt(pw.normalize("NFC"), salt, 32, (e, k) => (e ? no(e) : ok(k.toString("base64url")))));
export async function hashPassword(pw: string) { const salt = randomBytes(16).toString("base64url"); return `${salt}.${await kdf(pw, salt)}`; }
export async function checkPassword(pw: string, stored?: string) {
  const [salt, hash] = (stored || "none.none").split("."); // 계정이 없어도 같은 시간을 쓴다
  return same(await kdf(pw, salt), hash);
}
export const newCode = (digits: 4 | 6) => String(randomInt(10 ** (digits - 1), 10 ** digits));

/** 횟수 제한. 넘으면 429 */
export async function limit(key: string, max: number, minutes: number) {
  const { data, error } = await db().rpc("lk_try", { p_key: hmac("try:" + key), p_max: max, p_minutes: minutes });
  if (error) throw new Error(error.message);
  if (!data) throw new Fail(`너무 많이 시도했어요. ${minutes}분 뒤에 다시 해 주세요.`, 429);
}
export const clearLimit = async (key: string) => { await db().from("lk_attempts").delete().eq("key", hmac("try:" + key)); };
