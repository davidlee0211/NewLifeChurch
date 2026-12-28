// 모든 API의 입구: POST /api/{auth|kid|parent|teacher|super}/{동작}
// 역할별 쿠키를 확인한 뒤 동작을 실행하고, 바뀐 뒤의 최신 상태를 함께 돌려준다.
import { NextResponse } from "next/server";
import * as auth from "@/server/auth";
import * as kid from "@/server/kid";
import * as parent from "@/server/parent";
import * as teacher from "@/server/teacher";
import * as sup from "@/server/super";
import { Fail } from "@/server/db";
import { isSuper, needLogin, who } from "@/server/session";
import type { Input } from "@/server/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUTH: Record<string, (i: Input, ip: string) => Promise<unknown>> = {
  login: auth.login, teacher: auth.loginTeacher, register: auth.register, super: auth.loginSuper, logout: auth.logout, sessions: auth.sessions,
};
const ROLES = { kid, parent, teacher };
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

async function run(req: Request, role: string, action: string) {
  // JSON만 받으면 다른 사이트의 폼으로는 요청을 보낼 수 없다
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Fail("잘못된 요청이에요.", 415);
  const body = await req.json().catch(() => null);
  const input: Input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  if (role === "auth" && has(AUTH, action)) return AUTH[action](input, req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
  if (role === "super" && has(sup.actions, action)) {
    if (!isSuper()) throw needLogin();
    await sup.actions[action](input);
    return { state: await sup.state() };
  }
  if (has(ROLES, role)) {
    const r = role as keyof typeof ROLES, mod = ROLES[r];
    if (!has(mod.actions, action)) throw new Fail("없는 동작이에요.", 404);
    const ctx = await who(r);
    if (!ctx) throw needLogin();
    const result = await mod.actions[action](ctx, input);
    if (action === "battleSave" || action === "codes") return { result };
    return { result, state: await mod.state(ctx) };
  }
  throw new Fail("없는 주소예요.", 404);
}

export async function POST(req: Request, { params }: { params: { role: string; action: string } }) {
  try {
    return NextResponse.json(await run(req, params.role, params.action));
  } catch (e) {
    if (e instanceof Fail) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(`[api/${params.role}/${params.action}]`, e);
    return NextResponse.json({ error: "잠시 문제가 생겼어요. 다시 해 주세요." }, { status: 500 });
  }
}
