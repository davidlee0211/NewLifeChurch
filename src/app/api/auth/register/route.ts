// 교회 신규 등록 (교회 + 최초 교사 + 기본 달란트 설정)
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const churchName = typeof body.churchName === "string" ? body.churchName.trim() : "";
  const churchCode = typeof body.churchCode === "string" ? body.churchCode.trim() : "";
  const adminId = typeof body.adminId === "string" ? body.adminId.trim() : "";

  if (!churchName || churchName.length > 100) return fail("교회 이름을 확인해주세요.");
  if (!/^[a-zA-Z0-9]{3,20}$/.test(churchCode)) return fail("교회 코드는 영문과 숫자로 3~20자여야 합니다.");
  if (!/^[a-zA-Z][a-zA-Z0-9]{2,19}$/.test(adminId)) return fail("교사 아이디는 영문으로 시작하고 3~20자여야 합니다.");

  const db = getSupabaseAdmin();
  const code = churchCode.toLowerCase();

  const { data: existing } = await db.from("churches").select("id").eq("code", code).maybeSingle();
  if (existing) return fail("이미 사용 중인 교회 코드입니다.", 409);

  const { data: church, error: churchError } = await db
    .from("churches")
    .insert({ name: churchName, code, primary_color: "#4285F4" })
    .select("id")
    .single();
  if (churchError || !church) return fail("교회 등록 중 오류가 발생했습니다.", 500);

  const { error: adminError } = await db.from("admins").insert({
    church_id: church.id,
    name: "관리자",
    login_id: adminId.toLowerCase(),
    is_super: true,
  });
  if (adminError) {
    await db.from("churches").delete().eq("id", church.id);
    return fail("교사 등록 중 오류가 발생했습니다.", 500);
  }

  await db.from("talent_settings").insert([
    { church_id: church.id, quest_type: "attendance", amount: 10 },
    { church_id: church.id, quest_type: "recitation", amount: 20 },
    { church_id: church.id, quest_type: "qt", amount: 15 },
  ]);

  return NextResponse.json({ ok: true });
}
