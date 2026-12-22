import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { setSessionCookie } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { churchCode?: unknown; loginCode?: unknown };
  const churchCode = typeof body.churchCode === "string" ? body.churchCode.trim().toLowerCase() : "";
  const loginCode = typeof body.loginCode === "string" ? body.loginCode.trim() : "";
  if (!churchCode || !loginCode) return fail("교회 코드와 로그인 코드를 입력해주세요.");

  // 슈퍼 관리자 (환경변수로만 설정, 코드에 하드코딩하지 않음)
  const superChurch = process.env.SUPER_ADMIN_CHURCH_CODE;
  const superLogin = process.env.SUPER_ADMIN_LOGIN_CODE;
  if (
    superChurch &&
    superLogin &&
    safeEqual(churchCode, superChurch.toLowerCase()) &&
    safeEqual(loginCode.toLowerCase(), superLogin.toLowerCase())
  ) {
    setSessionCookie({ role: "super_admin", id: "super", church_id: null });
    return NextResponse.json({ user: { role: "super_admin", name: "슈퍼 관리자" } });
  }

  const db = getSupabaseAdmin();

  const { data: church } = await db.from("churches").select("*").eq("code", churchCode).maybeSingle();
  if (!church) return fail("존재하지 않는 교회 코드입니다.", 401);

  // 관리자 우선
  const { data: admin } = await db
    .from("admins")
    .select("id, church_id, name, login_id, is_super, created_at")
    .eq("church_id", church.id)
    .eq("login_id", loginCode.toLowerCase())
    .maybeSingle();

  if (admin) {
    setSessionCookie({ role: "admin", id: admin.id, church_id: church.id });
    return NextResponse.json({ user: { ...admin, role: "admin", church } });
  }

  if (/^\d+$/.test(loginCode)) {
    const { data: student } = await db
      .from("students")
      .select("*")
      .eq("church_id", church.id)
      .eq("login_code", loginCode)
      .maybeSingle();

    if (student) {
      setSessionCookie({ role: "student", id: student.id, church_id: church.id });
      return NextResponse.json({ user: { ...student, role: "student", church } });
    }
    return fail("존재하지 않는 학생 코드입니다.", 401);
  }

  return fail("존재하지 않는 교사 아이디입니다.", 401);
}
